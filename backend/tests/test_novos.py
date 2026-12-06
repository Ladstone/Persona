import json
import os
import time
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


def test_lembrete_anual_e_checklist_semanal(client):
    c = client.post("/api/compromissos", json={"data": "2026-03-15", "titulo": "Aniversário da Ana", "anual": True}).json()
    assert c["anual"] is True
    assert client.patch(f"/api/compromissos/{c['id']}", json={"anual": False}).json()["anual"] is False
    assert client.post("/api/checklist", json={"titulo": "Faxina", "frequencia": "semanal"}).status_code == 201
    assert client.post("/api/checklist", json={"titulo": "Pagar contas", "frequencia": "mensal"}).status_code == 422


def test_migracao_de_banco_antigo(tmp_path, monkeypatch):
    from sqlalchemy import create_engine, text

    from app import db

    antigo = create_engine(f"sqlite:///{tmp_path / 'antigo.db'}")
    with antigo.begin() as con:
        con.execute(text("CREATE TABLE compromisso (id INTEGER PRIMARY KEY, data DATE, hora VARCHAR, titulo VARCHAR, local VARCHAR)"))
        con.execute(text("CREATE TABLE item_checklist (id INTEGER PRIMARY KEY, titulo VARCHAR, frequencia VARCHAR, ativo BOOLEAN)"))
        con.execute(text("INSERT INTO compromisso VALUES (1, '2026-12-10', '', 'Entrega', '')"))
        con.execute(text("INSERT INTO item_checklist VALUES (1, 'Pagar contas', 'mensal', 1)"))
    monkeypatch.setattr(db, "engine", antigo)
    db.init_db()
    with antigo.begin() as con:
        assert con.execute(text("SELECT anual FROM compromisso")).scalar() == 0
        assert con.execute(text("SELECT frequencia FROM item_checklist")).scalar() == "semanal"


def test_migracao_de_livros_antigos(tmp_path, monkeypatch):
    from sqlalchemy import create_engine, text

    from app import db

    antigo = create_engine(f"sqlite:///{tmp_path / 'antigo.db'}")
    with antigo.begin() as con:
        con.execute(text("CREATE TABLE livro (id INTEGER PRIMARY KEY, titulo VARCHAR, autor VARCHAR, status VARCHAR, pagina INTEGER, paginas INTEGER, estrelas INTEGER, comentario VARCHAR, capa VARCHAR)"))
        con.execute(text("CREATE TABLE leitura (id INTEGER PRIMARY KEY, data DATE, livro_id INTEGER, paginas INTEGER, terminou BOOLEAN)"))
        con.execute(text("INSERT INTO livro VALUES (1, 'Duna', 'Herbert', 'lido', 100, 100, 5, 'Ótimo', '')"))
        con.execute(text("INSERT INTO leitura VALUES (1, '2026-11-01', 1, 40, 0), (2, '2026-11-20', 1, 60, 1)"))
    monkeypatch.setattr(db, "engine", antigo)
    db.init_db()
    with antigo.begin() as con:
        assert con.execute(text("SELECT data, titulo, estrelas, comentario FROM livro")).one() == ("2026-11-20", "Duna", 5, "Ótimo")
        assert not con.execute(text("SELECT 1 FROM sqlite_master WHERE name='leitura'")).first()


PNG_1PX = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
)


def test_nota_com_blocos_e_imagem(client):  # noqa: F811
    from app.api import pasta_imagens

    url = client.post("/api/imagens", json={"dados": PNG_1PX}).json()["url"]
    nome = url.rsplit("/", 1)[-1]
    r = client.get(url)
    assert r.status_code == 200 and r.content.startswith(b"\x89PNG")

    blocos = [
        {"tipo": "texto", "texto": "Circulei o que cai na prova."},
        {"tipo": "imagem", "imagem": url, "proporcao": 0.75, "legenda": "quadro",
         "tracos": [{"pts": [[10, 10], [200, 120]], "cor": "vermelho", "larg": 4}]},
        {"tipo": "desenho", "tracos": [{"pts": [[1, 2]], "cor": "rosa", "larg": 22, "op": 0.55}]},
    ]
    nota = client.post("/api/notas", json={"titulo": "Aula", "conteudo": "Circulei", "tags": [], "data": "2026-12-05", "blocos": blocos}).json()
    assert [b["tipo"] for b in nota["blocos"]] == ["texto", "imagem", "desenho"]
    assert nota["blocos"][1]["tracos"][0]["cor"] == "vermelho"
    assert any(n["id"] == nota["id"] for n in client.get("/api/estado").json()["notas"])

    # tirar a imagem da nota apaga o arquivo
    client.patch(f"/api/notas/{nota['id']}", json={"blocos": [blocos[0]]})
    assert not (pasta_imagens() / nome).exists()
    assert client.get(url).status_code == 404

    # apagar a nota apaga as imagens dela
    url2 = client.post("/api/imagens", json={"dados": PNG_1PX}).json()["url"]
    client.patch(f"/api/notas/{nota['id']}", json={"blocos": [{"tipo": "imagem", "imagem": url2}]})
    client.delete(f"/api/notas/{nota['id']}")
    assert not (pasta_imagens() / url2.rsplit("/", 1)[-1]).exists()


def test_imagem_invalida_e_nome_estranho(client):  # noqa: F811
    assert client.post("/api/imagens", json={"dados": "data:text/html;base64,PGI+"}).status_code == 422
    assert client.post("/api/imagens", json={"dados": "data:image/png;base64,###"}).status_code == 422
    assert client.get("/api/imagens/..%2Fpersona.db").status_code == 404
    assert client.get("/api/imagens/abc.png").status_code == 404
    assert client.post("/api/notas", json={"titulo": "x", "data": "2026-12-05", "blocos": [{"tipo": "video"}]}).status_code == 422
    traco_ruim = {"tipo": "desenho", "tracos": [{"pts": [[0, 0]], "cor": "verde"}]}
    assert client.post("/api/notas", json={"titulo": "x", "data": "2026-12-05", "blocos": [traco_ruim]}).status_code == 422


def test_migracao_de_notas_antigas(tmp_path, monkeypatch):
    from sqlalchemy import create_engine, text

    from app import db

    antigo = create_engine(f"sqlite:///{tmp_path / 'antigo.db'}")
    with antigo.begin() as con:
        con.execute(text("CREATE TABLE nota (id INTEGER PRIMARY KEY, titulo VARCHAR, conteudo VARCHAR, tags JSON, data DATE)"))
        con.execute(text("""INSERT INTO nota VALUES (1, 'Treino', 'Supino 4x10', '["academia"]', '2026-11-01'), (2, 'Vazia', '', '[]', '2026-11-02')"""))
    monkeypatch.setattr(db, "engine", antigo)
    db.init_db()
    with antigo.begin() as con:
        linhas = dict(con.execute(text("SELECT id, blocos FROM nota")).all())
    assert json.loads(linhas[1]) == [{"tipo": "texto", "texto": "Supino 4x10"}]
    assert json.loads(linhas[2]) == []


def test_malha_do_desenho(client):  # noqa: F811
    blocos = [{"tipo": "desenho", "malha": "partitura", "tracos": []}, {"tipo": "desenho", "tracos": []}]
    nota = client.post("/api/notas", json={"titulo": "Música", "tags": [], "data": "2026-12-05", "blocos": blocos}).json()
    assert [b["malha"] for b in nota["blocos"]] == ["partitura", "pontos"]  # sem malha: pontinhos, como antes
    nota = client.patch(f"/api/notas/{nota['id']}", json={"blocos": [{"tipo": "desenho", "malha": "chines", "tracos": []}]}).json()
    assert nota["blocos"][0]["malha"] == "chines"
    r = client.patch(f"/api/notas/{nota['id']}", json={"blocos": [{"tipo": "desenho", "malha": "xadrez", "tracos": []}]})
    assert r.status_code == 422


def test_treino_com_titulo_descricao_e_foto(client, monkeypatch):  # noqa: F811
    from app import api
    from app.api import limpar_imagens_soltas, pasta_imagens
    from app.db import get_session
    from app.main import app

    # a limpeza abre o banco por conta própria: aponta para o banco deste teste
    monkeypatch.setattr(api, "engine", next(app.dependency_overrides[get_session]()).get_bind())

    url = client.post("/api/imagens", json={"dados": PNG_1PX}).json()["url"]
    r = client.put("/api/academia/2026-12-04", json={"titulo": "Treino B", "descricao": "Remada 25 kg", "foto": url})
    assert r.status_code == 200 and r.json()["titulo"] == "Treino B"
    assert client.get("/api/estado").json()["academia"] == [{"data": "2026-12-04", "titulo": "Treino B", "descricao": "Remada 25 kg", "foto": url}]

    # a foto de um treino não é apagada pela limpeza de imagens soltas
    nome = url.rsplit("/", 1)[-1]
    antigo = time.time() - 3 * 24 * 3600
    os.utime(pasta_imagens() / nome, (antigo, antigo))
    limpar_imagens_soltas()
    assert (pasta_imagens() / nome).exists()

    # editar sem a foto apaga o arquivo; apagar o treino apaga a foto nova
    client.put("/api/academia/2026-12-04", json={"titulo": "Treino B", "descricao": ""})
    assert not (pasta_imagens() / nome).exists()
    url2 = client.post("/api/imagens", json={"dados": PNG_1PX}).json()["url"]
    client.put("/api/academia/2026-12-04", json={"foto": url2})
    client.delete("/api/academia/2026-12-04")
    assert not (pasta_imagens() / url2.rsplit("/", 1)[-1]).exists()
    assert client.get("/api/estado").json()["academia"] == []


def test_migracao_da_academia_antiga(tmp_path, monkeypatch):
    from sqlalchemy import create_engine, text

    from app import db

    antigo = create_engine(f"sqlite:///{tmp_path / 'antigo.db'}")
    with antigo.begin() as con:
        con.execute(text("CREATE TABLE academia (data DATE PRIMARY KEY)"))
        con.execute(text("INSERT INTO academia VALUES ('2026-11-30'), ('2026-12-01')"))
    monkeypatch.setattr(db, "engine", antigo)
    db.init_db()
    with antigo.begin() as con:
        linhas = con.execute(text("SELECT data, titulo, descricao, foto FROM academia ORDER BY data")).all()
    assert [tuple(l) for l in linhas] == [("2026-11-30", "", "", ""), ("2026-12-01", "", "", "")]


def test_nota_com_checklist(client):  # noqa: F811
    itens = [{"texto": "Comprar whey", "feito": True}, {"texto": "Trocar a toalha"}]
    nota = client.post("/api/notas", json={"titulo": "Mercado", "tags": [], "data": "2026-12-05", "blocos": [{"tipo": "checklist", "itens": itens}]}).json()
    assert nota["blocos"][0]["itens"] == [{"texto": "Comprar whey", "feito": True}, {"texto": "Trocar a toalha", "feito": False}]
    itens[1]["feito"] = True
    nota = client.patch(f"/api/notas/{nota['id']}", json={"blocos": [{"tipo": "checklist", "itens": itens}]}).json()
    assert all(i["feito"] for i in nota["blocos"][0]["itens"])


def test_fotos_do_dia(client, monkeypatch):  # noqa: F811
    from app import api
    from app.api import limpar_imagens_soltas, pasta_imagens
    from app.db import get_session
    from app.main import app

    monkeypatch.setattr(api, "engine", next(app.dependency_overrides[get_session]()).get_bind())
    urls = [client.post("/api/imagens", json={"dados": PNG_1PX}).json()["url"] for _ in range(2)]
    fotos = [client.post("/api/fotos-do-dia", json={"data": "2026-12-03", "foto": u}).json() for u in urls]
    assert [f["foto"] for f in client.get("/api/estado").json()["fotos"]] == urls  # na ordem em que entraram

    nome = urls[0].rsplit("/", 1)[-1]
    antigo = time.time() - 3 * 24 * 3600
    os.utime(pasta_imagens() / nome, (antigo, antigo))
    limpar_imagens_soltas()
    assert (pasta_imagens() / nome).exists()  # a limpeza não apaga foto do dia

    assert client.delete(f"/api/fotos-do-dia/{fotos[0]['id']}").status_code == 204
    assert not (pasta_imagens() / nome).exists()
    assert [f["foto"] for f in client.get("/api/estado").json()["fotos"]] == urls[1:]
    assert client.post("/api/fotos-do-dia", json={"data": "2026-12-03", "foto": ""}).status_code == 422


def test_migracao_da_foto_unica_do_dia(tmp_path, monkeypatch):
    from sqlalchemy import create_engine, text

    from app import db

    antigo = create_engine(f"sqlite:///{tmp_path / 'antigo.db'}")
    with antigo.begin() as con:
        con.execute(text("CREATE TABLE foto_do_dia (data DATE PRIMARY KEY, foto VARCHAR NOT NULL)"))
        con.execute(text("INSERT INTO foto_do_dia VALUES ('2026-12-01', '/api/imagens/a.jpg')"))
    monkeypatch.setattr(db, "engine", antigo)
    db.init_db()
    with antigo.begin() as con:
        assert [tuple(l) for l in con.execute(text("SELECT data, foto FROM foto_dia"))] == [("2026-12-01", "/api/imagens/a.jpg")]
        assert not con.execute(text("SELECT 1 FROM sqlite_master WHERE name='foto_do_dia'")).first()


CAPA = "https://img/x/500x500-000000-80-0-0.jpg"
DEEZER_BUSCA = {
    "data": [
        {"id": 5, "title": "Da Lama ao Caos", "artist": {"name": "DUDA BEAT"}, "cover_big": "https://img/y.jpg", "record_type": "single"},
        {"id": 7, "title": "Da Lama Ao Caos (Remastered)", "artist": {"name": "Chico Science"}, "cover_big": CAPA, "record_type": "album"},
    ]
}
DEEZER_FAIXAS = {"data": [{"title": "A Cidade", "duration": 288}, {"title": "A Praieira", "duration": 218}]}


def _deezer_falso(caminho, params):
    return DEEZER_BUSCA if caminho == "search/album" else DEEZER_FAIXAS


def test_album_com_capa_musicas_e_observacoes(client, monkeypatch):
    monkeypatch.setattr(busca, "_deezer", _deezer_falso)
    achado = client.get("/api/busca/albuns", params={"q": "da lama"}).json()[1]
    assert achado == {"deezer_id": 7, "titulo": "Da Lama Ao Caos (Remastered)", "artista": "Chico Science", "capa": CAPA, "tipo": ""}

    a = client.post("/api/albuns", json={"data": "2026-12-05", **achado}).json()
    assert [(f["nome"], f["segundos"], f["obs"]) for f in a["faixas"]] == [("A Cidade", 288, ""), ("A Praieira", 218, "")]

    client.put(f"/api/albuns/{a['id']}/faixas/1", json={"obs": " Refrão bom. "})
    client.patch(f"/api/albuns/{a['id']}", json={"estrelas": 5, "comentario": "Gostei", "data": "2026-12-04"})
    salvo = client.get("/api/estado").json()["albuns"][0]
    assert [f["obs"] for f in salvo["faixas"]] == ["", "Refrão bom."]
    assert (salvo["estrelas"], salvo["comentario"], salvo["data"]) == (5, "Gostei", "2026-12-04")

    assert client.put(f"/api/albuns/{a['id']}/faixas/1", json={"obs": ""}).json()["faixas"][1]["obs"] == ""
    assert client.put(f"/api/albuns/{a['id']}/faixas/2", json={"obs": "x"}).status_code == 404
    assert client.patch(f"/api/albuns/{a['id']}", json={"estrelas": 6}).status_code == 422
    assert client.delete(f"/api/albuns/{a['id']}").status_code == 204
    assert client.get("/api/estado").json()["albuns"] == []


def test_album_sem_internet_e_busca_depois(client, monkeypatch):
    from fastapi import HTTPException

    def fora_do_ar(caminho, params):
        raise HTTPException(502, "fora do ar")

    monkeypatch.setenv("PERSONA_POSTERS", "1")
    monkeypatch.setattr(busca, "_deezer", fora_do_ar)
    a = client.post("/api/albuns", json={"data": "2026-12-05", "titulo": "da lama ao caos", "artista": "Chico Science & Nação Zumbi"}).json()
    assert a["capa"] == "" and a["faixas"] == []  # o registro não se perde
    assert client.get("/api/busca/albuns", params={"q": "x"}).status_code == 502

    monkeypatch.setattr(busca, "_deezer", _deezer_falso)
    a = client.post(f"/api/albuns/{a['id']}/faixas").json()
    assert a["capa"] == CAPA and len(a["faixas"]) == 2  # o do mesmo artista, e não o single de outro
    # título que não bate com nenhum resultado não pega a capa de outro disco
    assert client.post("/api/albuns", json={"data": "2026-12-05", "titulo": "Demo da banda"}).json()["capa"] == ""


# ---------- levar os dados para o celular ----------
def test_exportar_para_o_celular(client, tmp_path):
    import json
    import zipfile

    from app.db import get_session
    from app.exportar import exportar
    from app.main import app

    url = client.post("/api/imagens", json={"dados": PNG_1PX}).json()["url"]
    client.post("/api/imagens", json={"dados": PNG_1PX})  # sem uso: não vai
    client.post("/api/fotos-do-dia", json={"data": "2026-12-01", "foto": url})
    client.post("/api/materias", json={"nome": "Cálculo"})
    item = client.post("/api/checklist", json={"titulo": "Água"}).json()["id"]
    escondido = client.post("/api/checklist", json={"titulo": "Antigo"}).json()["id"]
    for d in ("2026-12-02", "2026-12-01"):
        client.put(f"/api/checklist/{item}/marcacoes/{d}")
    client.put(f"/api/checklist/{escondido}/marcacoes/2026-11-01")
    client.delete(f"/api/checklist/{escondido}")

    db = next(app.dependency_overrides[get_session]())
    assert exportar(db, tmp_path / "c.zip") == (4, 1)
    with zipfile.ZipFile(tmp_path / "c.zip") as z:
        assert sorted(z.namelist()) == [f"fotos/{url.rsplit('/', 1)[-1]}", "persona.json"]
        conteudo = json.loads(z.read("persona.json"))
    assert (conteudo["formato"], conteudo["versao"]) == ("persona", 1)
    assert conteudo["dados"]["materias"] == [{"id": 1, "nome": "Cálculo"}]
    assert [(i["ativo"], i["feitos"]) for i in conteudo["dados"]["itens"]] == [(True, ["2026-12-01", "2026-12-02"]), (False, ["2026-11-01"])]


# ---------- canetinha ----------
def test_riscos_de_cada_aba(client):
    risco = {"pts": [[1.5, 2], [30, 40.2]], "cor": "azul", "larg": 6, "op": 1}
    url = "/api/riscos/largo-calendario-2026-12"
    assert client.put(url, json={"largura": 1068, "tracos": [risco]}).status_code == 204
    assert client.put("/api/riscos/menu", json={"largura": 220, "tracos": [risco, risco]}).status_code == 204
    riscos = {r["aba"]: r for r in client.get("/api/estado").json()["riscos"]}
    assert riscos["largo-calendario-2026-12"] == {"aba": "largo-calendario-2026-12", "largura": 1068, "tracos": [risco]}
    assert len(riscos["menu"]["tracos"]) == 2

    # trocar, e depois limpar: a aba sai
    client.put(url, json={"largura": 1068, "tracos": [risco, {**risco, "cor": "verde"}]})
    assert [t["cor"] for r in client.get("/api/estado").json()["riscos"] if r["aba"] != "menu" for t in r["tracos"]] == ["azul", "verde"]
    client.put(url, json={"largura": 1068, "tracos": []})
    assert [r["aba"] for r in client.get("/api/estado").json()["riscos"]] == ["menu"]

    assert client.put(url, json={"largura": 1068, "tracos": [{**risco, "cor": "url(x)"}]}).status_code == 422
    assert client.put("/api/riscos/Outra_coisa", json={"largura": 1, "tracos": []}).status_code == 422
