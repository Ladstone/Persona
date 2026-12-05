import json
from datetime import UTC, datetime
from pathlib import Path

from app import busca
from app import jogos as jogos_mod
from app.jogos import deduplicar, jogos_da_espn, jogos_do_tsdb
from app.models import Jogo
from tests.test_api import client  # noqa: F401  (fixture)

DADOS = Path(__file__).parent / "dados"


def test_parse_espn_nets():
    jogos = jogos_da_espn(json.loads((DADOS / "espn_nets.json").read_text(encoding="utf-8")), "nets")
    assert len(jogos) == 3
    primeiro = jogos[0]
    assert primeiro.id.startswith("espn:") and primeiro.time == "nets"
    assert primeiro.mandante == "Nets" and primeiro.visitante == "Hornets"
    assert primeiro.inicio == datetime(2026, 10, 21, 23, 30, tzinfo=UTC)
    assert primeiro.encerrado and primeiro.placar_mandante is not None
    assert not jogos[-1].encerrado and jogos[-1].placar_mandante is None


def test_parse_tsdb():
    ev = [
        {"idEvent": "1", "strTimestamp": "2026-10-03T20:00:00", "strHomeTeam": "Santa Cruz", "strAwayTeam": "Maringá",
         "strLeague": "Brazilian Serie C", "intHomeScore": "1", "intAwayScore": "1", "strStatus": "Match Finished"},
        {"idEvent": "2", "dateEvent": "2027-01-18", "strTime": "19:30:00", "strHomeTeam": "Sport", "strAwayTeam": "Santa Cruz",
         "strLeague": "Pernambucano", "intHomeScore": None, "intAwayScore": None, "strStatus": "Not Started"},
    ]
    a, b = jogos_do_tsdb(ev, "santa-cruz")
    assert a.encerrado and (a.placar_mandante, a.placar_visitante) == (1, 1)
    assert not b.encerrado and b.inicio == datetime(2027, 1, 18, 19, 30, tzinfo=UTC)


def test_deduplicar_prefere_espn():
    j = dict(time="santa-cruz", mandante="Santa Cruz", visitante="Sport")
    r = deduplicar([
        Jogo(id="tsdb:9", inicio=datetime(2027, 1, 18, 19, 0, tzinfo=UTC), **j),
        Jogo(id="espn:9", inicio=datetime(2027, 1, 18, 22, 0, tzinfo=UTC), **j),
        Jogo(id="espn:9", inicio=datetime(2027, 1, 18, 22, 0, tzinfo=UTC), **j),
    ])
    assert [x.id for x in r] == ["espn:9"]


def test_jogos_salvos_e_atualizados_uma_vez_por_dia(client, monkeypatch):
    chamadas = []
    jogo = Jogo(id="espn:1", time="nets", inicio=datetime(2026, 12, 8, 1, 0, tzinfo=UTC), mandante="Bulls", visitante="Nets")
    monkeypatch.setenv("PERSONA_JOGOS", "1")
    monkeypatch.setattr(jogos_mod, "buscar_jogos", lambda cliente: chamadas.append(1) or [jogo])

    assert client.get("/api/jogos", params={"atualizar": True}).json()[0]["mandante"] == "Bulls"
    assert len(chamadas) == 1
    client.get("/api/jogos")
    client.get("/api/jogos")
    assert len(chamadas) == 1  # já atualizou hoje: só lê do banco

    # jogo remarcado é atualizado na próxima importação
    remarcado = jogo.model_copy(update={"inicio": datetime(2026, 12, 9, 1, 0, tzinfo=UTC)})
    monkeypatch.setattr(jogos_mod, "buscar_jogos", lambda cliente: [remarcado])
    jogos = client.get("/api/jogos", params={"atualizar": True}).json()
    assert len(jogos) == 1 and jogos[0]["inicio"].startswith("2026-12-09")
    assert "jogos" not in client.get("/api/estado").json()


def test_apagar_leitura_desfaz_no_livro(client):
    livro = client.post("/api/livros", json={"titulo": "Duna", "paginas": 100}).json()
    l1 = client.post("/api/leituras", json={"data": "2026-12-01", "livro_id": livro["id"], "paginas": 40}).json()["leitura"]
    fim = client.post("/api/leituras", json={"data": "2026-12-02", "livro_id": livro["id"], "paginas": 60, "terminou": True}).json()
    assert fim["livro"]["status"] == "lido"
    r = client.delete(f"/api/leituras/{fim['leitura']['id']}").json()
    assert r["livro"]["status"] == "lendo" and r["livro"]["pagina"] == 40
    r = client.patch(f"/api/leituras/{l1['id']}", json={"paginas": 25}).json()
    assert r["livro"]["pagina"] == 25 and r["leitura"]["paginas"] == 25


def test_editar_registros(client):
    s = client.post("/api/sessoes", json={"data": "2026-12-04", "materia": "Cálculo", "minutos": 50}).json()
    assert client.patch(f"/api/sessoes/{s['id']}", json={"minutos": 70}).json()["minutos"] == 70
    c = client.post("/api/compromissos", json={"data": "2026-12-10", "hora": "07:00", "titulo": "Viagem"}).json()
    assert client.patch(f"/api/compromissos/{c['id']}", json={"hora": "06:30"}).json()["hora"] == "06:30"
    n = client.post("/api/notas", json={"titulo": "A", "data": "2026-12-04", "tags": ["x"]}).json()
    assert client.patch(f"/api/notas/{n['id']}", json={"tags": ["x", "y"]}).json()["tags"] == ["x", "y"]
    i = client.post("/api/checklist", json={"titulo": "Água"}).json()
    client.put(f"/api/checklist/{i['id']}/marcacoes/2026-12-04")
    r = client.patch(f"/api/checklist/{i['id']}", json={"titulo": "Beber água"}).json()
    assert r["titulo"] == "Beber água" and r["feitos"] == ["2026-12-04"]
    assert client.delete(f"/api/checklist/{i['id']}").status_code == 204
    assert client.get("/api/estado").json()["itens"] == []
    assert client.post("/api/materias", json={"nome": "Física"}).json() == "Física"
    client.post("/api/materias", json={"nome": "Física"})
    assert client.get("/api/estado").json()["materias"] == ["Física"]


def test_busca_filmes_sem_token(client, monkeypatch):
    monkeypatch.setattr(busca, "TMDB_TOKEN", "")
    r = client.get("/api/busca/filmes", params={"q": "matrix"})
    assert r.status_code == 503 and "TMDB_TOKEN" in r.json()["detail"]


def test_parse_openlibrary_e_tmdb():
    livros = busca.livros_da_openlibrary({"docs": [{"title": "Torto Arado", "author_name": ["Itamar Vieira Junior"], "cover_i": 1, "number_of_pages_median": 280, "first_publish_year": 2019}]})
    assert livros[0].capa.endswith("/b/id/1-M.jpg") and livros[0].paginas == 280
    filmes = busca.filmes_do_tmdb({"results": [{"id": 603, "title": "Matrix", "original_title": "The Matrix", "release_date": "1999-03-30", "poster_path": "/p.jpg"}]})
    assert filmes[0].ano == 1999 and filmes[0].poster.endswith("/p.jpg")


def test_poster_da_wikipedia():
    dados = {"query": {"pages": {"1": {"title": "Ainda Estou Aqui (filme de 2024)", "thumbnail": {"source": "https://upload.wikimedia.org/x/poster.jpg?utm_source=pt"}}}}}
    assert busca.poster_da_wikipedia(dados) == "https://upload.wikimedia.org/x/poster.jpg"
    assert busca.poster_da_wikipedia({}) == ""


def test_filme_sem_poster_ganha_um_ao_registrar(client, monkeypatch):
    monkeypatch.setattr(busca, "buscar_poster", lambda titulo, ano=None: f"https://img/{titulo}.jpg")
    f = client.post("/api/filmes", json={"data": "2026-12-04", "titulo": "Central do Brasil", "ano": 1998, "estrelas": 5}).json()
    assert f["poster"] == "https://img/Central do Brasil.jpg"
    f = client.patch(f"/api/filmes/{f['id']}", json={"titulo": "Bacurau"}).json()
    assert f["poster"] == "https://img/Bacurau.jpg"
    f = client.patch(f"/api/filmes/{f['id']}", json={"estrelas": 4}).json()
    assert f["poster"] == "https://img/Bacurau.jpg"


def test_lembrete_sem_hora(client):
    r = client.post("/api/compromissos", json={"data": "2026-12-10", "titulo": "Aniversário da Ana"})
    assert r.status_code == 201 and r.json()["hora"] == ""
