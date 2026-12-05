"""Jogos do Brooklyn Nets e do Santa Cruz, importados das APIs e guardados no banco.

Uma vez por dia o backend consulta as fontes e atualiza os jogos salvos
(jogos remarcados são atualizados; os antigos continuam no histórico).

Fontes:
- ESPN (API pública, sem chave): temporada completa dos Nets; jogos do Santa Cruz
  que a ESPN cobre (Copa do Brasil).
- TheSportsDB: Santa Cruz no Pernambucano / Série C. Com a chave gratuita ("123")
  a cobertura é parcial; com uma chave paga (THESPORTSDB_KEY) vem o calendário completo.
"""

import logging
import os
import threading
from datetime import UTC, datetime, timedelta

import httpx
from sqlmodel import Session, select

from app.models import Jogo, Sincronizacao

log = logging.getLogger(__name__)

ESPN = "https://site.api.espn.com/apis/site/v2/sports"
TSDB_CHAVE = os.environ.get("THESPORTSDB_KEY", "123")
TSDB = f"https://www.thesportsdb.com/api/v1/json/{TSDB_CHAVE}"
SANTA_CRUZ_TSDB = "134735"
SANTA_CRUZ_LIGAS_TSDB = ("5768", "4625", "4725")  # Pernambucano, Série C, Copa do Brasil
SANTA_CRUZ_ESPN = "4929"
INTERVALO = timedelta(days=1)


def _data_espn(texto: str) -> datetime:
    # "2026-10-21T23:30Z"
    return datetime.fromisoformat(texto.replace("Z", "+00:00")).astimezone(UTC)


def _placar(competidor: dict) -> int | None:
    score = competidor.get("score")
    if isinstance(score, dict):
        score = score.get("value", score.get("displayValue"))
    try:
        return int(float(score)) if score not in (None, "") else None
    except (TypeError, ValueError):
        return None


def jogos_da_espn(dados: dict, time: str) -> list[Jogo]:
    jogos = []
    for ev in dados.get("events", []):
        comp = ev["competitions"][0]
        lados = {c["homeAway"]: c for c in comp["competitors"]}
        if "home" not in lados or "away" not in lados:
            continue
        nome = lambda c: c["team"].get("shortDisplayName") or c["team"]["displayName"]  # noqa: E731
        encerrado = bool(comp.get("status", ev.get("status", {})).get("type", {}).get("completed"))
        liga = ev.get("league") if isinstance(ev.get("league"), dict) else {}
        jogos.append(
            Jogo(
                id=f"espn:{ev['id']}",
                time=time,
                inicio=_data_espn(ev["date"]),
                mandante=nome(lados["home"]),
                visitante=nome(lados["away"]),
                competicao=liga.get("name") or ("NBA" if time == "nets" else ""),
                placar_mandante=_placar(lados["home"]) if encerrado else None,
                placar_visitante=_placar(lados["away"]) if encerrado else None,
                encerrado=encerrado,
            )
        )
    return jogos


def jogos_do_tsdb(eventos: list[dict], time: str) -> list[Jogo]:
    jogos = []
    for ev in eventos:
        if not ev.get("idEvent"):
            continue
        if ev.get("strTimestamp"):
            inicio = datetime.fromisoformat(ev["strTimestamp"].replace("Z", "")[:19]).replace(tzinfo=UTC)
        elif ev.get("dateEvent"):
            inicio = datetime.fromisoformat(f"{ev['dateEvent']}T{(ev.get('strTime') or '00:00:00')[:8]}").replace(tzinfo=UTC)
        else:
            continue
        status = (ev.get("strStatus") or "").lower()
        encerrado = status in ("match finished", "ft", "aet", "pen") or ev.get("intHomeScore") not in (None, "")
        num = lambda v: int(v) if v not in (None, "") else None  # noqa: E731
        jogos.append(
            Jogo(
                id=f"tsdb:{ev['idEvent']}",
                time=time,
                inicio=inicio,
                mandante=ev.get("strHomeTeam") or "",
                visitante=ev.get("strAwayTeam") or "",
                competicao=ev.get("strLeague") or "",
                placar_mandante=num(ev.get("intHomeScore")) if encerrado else None,
                placar_visitante=num(ev.get("intAwayScore")) if encerrado else None,
                encerrado=encerrado,
            )
        )
    return jogos


def _get(cliente: httpx.Client, url: str) -> dict:
    try:
        r = cliente.get(url)
        r.raise_for_status()
        return r.json() or {}
    except (httpx.HTTPError, ValueError) as e:
        log.warning("Falha ao buscar %s: %s", url, e)
        return {}


def buscar_jogos(cliente: httpx.Client) -> list[Jogo]:
    jogos: list[Jogo] = []
    # Nets: pré-temporada (1), temporada regular (2), playoffs (3)
    for tipo in (1, 2, 3):
        jogos += jogos_da_espn(_get(cliente, f"{ESPN}/basketball/nba/teams/bkn/schedule?seasontype={tipo}"), "nets")
    # Santa Cruz na ESPN (resultados e próximos jogos)
    for extra in ("", "?fixture=true"):
        jogos += jogos_da_espn(_get(cliente, f"{ESPN}/soccer/all/teams/{SANTA_CRUZ_ESPN}/schedule{extra}"), "santa-cruz")
    # Santa Cruz no TheSportsDB
    eventos: list[dict] = []
    eventos += _get(cliente, f"{TSDB}/eventsnext.php?id={SANTA_CRUZ_TSDB}").get("events") or []
    eventos += _get(cliente, f"{TSDB}/eventslast.php?id={SANTA_CRUZ_TSDB}").get("results") or []
    ano = datetime.now().year
    for liga in SANTA_CRUZ_LIGAS_TSDB:
        for temporada in (ano, ano + 1):
            for ev in _get(cliente, f"{TSDB}/eventsseason.php?id={liga}&s={temporada}").get("events") or []:
                if "Santa Cruz" in (ev.get("strHomeTeam") or "") + (ev.get("strAwayTeam") or ""):
                    eventos.append(ev)
    jogos += jogos_do_tsdb(eventos, "santa-cruz")
    return jogos


def deduplicar(jogos: list[Jogo]) -> list[Jogo]:
    """Um jogo por id; ignora o do TheSportsDB quando a ESPN já tem jogo do mesmo time no mesmo dia."""
    unicos = {j.id: j for j in jogos}
    espn_por_dia = {(j.time, j.inicio.date()) for j in unicos.values() if j.id.startswith("espn:")}
    return sorted(
        (j for j in unicos.values() if not (j.id.startswith("tsdb:") and (j.time, j.inicio.date()) in espn_por_dia)),
        key=lambda j: j.inicio,
    )


_trava = threading.Lock()


def _como_utc(d: datetime) -> datetime:
    return d if d.tzinfo else d.replace(tzinfo=UTC)


def precisa_atualizar(db: Session) -> bool:
    ultima = db.get(Sincronizacao, "jogos")
    return ultima is None or datetime.now(UTC) - _como_utc(ultima.quando) >= INTERVALO


def sincronizar(db: Session, forcar: bool = False) -> bool:
    """Consulta as APIs e grava os jogos, se a última vez foi há mais de um dia. Devolve True se consultou."""
    if os.environ.get("PERSONA_JOGOS") == "0":
        return False
    with _trava:  # evita duas importações ao mesmo tempo
        if not forcar and not precisa_atualizar(db):
            return False
        with httpx.Client(timeout=20, headers={"User-Agent": "persona-app"}) as cliente:
            jogos = deduplicar(buscar_jogos(cliente))
        for j in jogos:
            db.merge(j)
        if jogos:  # se as fontes falharam, tenta de novo na próxima vez
            db.merge(Sincronizacao(nome="jogos", quando=datetime.now(UTC)))
        db.commit()
        log.info("Jogos importados: %d", len(jogos))
        return True


def jogos_salvos(db: Session) -> list[Jogo]:
    return list(db.exec(select(Jogo).order_by(Jogo.inicio)))
