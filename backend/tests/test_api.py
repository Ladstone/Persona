import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from app import models  # noqa: F401
from app.db import get_session
from app.main import app


@pytest.fixture
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(engine)

    def sessao():
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = sessao
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def test_estado_vazio(client):
    r = client.get("/api/estado")
    assert r.status_code == 200
    assert r.json()["livros"] == [] and r.json()["academia"] == []


def test_academia_marca_e_desmarca(client):
    assert client.put("/api/academia/2026-12-01").status_code == 204
    client.put("/api/academia/2026-12-01")  # repetir não duplica
    assert client.get("/api/estado").json()["academia"] == ["2026-12-01"]
    assert client.delete("/api/academia/2026-12-01").status_code == 204
    assert client.get("/api/estado").json()["academia"] == []


def test_leitura_atualiza_livro_e_termina(client):
    livro = client.post("/api/livros", json={"titulo": "Duna", "paginas": 100}).json()
    assert livro["status"] == "quero ler"

    r = client.post("/api/leituras", json={"data": "2026-12-01", "livro_id": livro["id"], "paginas": 30}).json()
    assert r["livro"]["status"] == "lendo" and r["livro"]["pagina"] == 30

    r = client.post(
        "/api/leituras",
        json={"data": "2026-12-02", "livro_id": livro["id"], "paginas": 90, "terminou": True, "estrelas": 5, "comentario": "Ótimo"},
    ).json()
    assert r["livro"] == {**r["livro"], "status": "lido", "pagina": 100, "estrelas": 5, "comentario": "Ótimo"}
    assert len(client.get("/api/estado").json()["leituras"]) == 2


def test_leitura_de_livro_inexistente(client):
    assert client.post("/api/leituras", json={"data": "2026-12-01", "livro_id": 99}).status_code == 404


def test_filme_criar_e_avaliar(client):
    f = client.post("/api/filmes", json={"data": "2026-12-03", "titulo": "Matrix", "estrelas": 4}).json()
    f = client.patch(f"/api/filmes/{f['id']}", json={"estrelas": 5}).json()
    assert f["estrelas"] == 5 and f["titulo"] == "Matrix"
    assert client.post("/api/filmes", json={"data": "2026-12-03", "titulo": "X", "estrelas": 9}).status_code == 422


def test_checklist_marcacoes(client):
    item = client.post("/api/checklist", json={"titulo": "Beber água"}).json()
    assert item["feitos"] == []
    client.put(f"/api/checklist/{item['id']}/marcacoes/2026-12-04")
    assert client.get("/api/estado").json()["itens"][0]["feitos"] == ["2026-12-04"]
    client.delete(f"/api/checklist/{item['id']}/marcacoes/2026-12-04")
    assert client.get("/api/estado").json()["itens"][0]["feitos"] == []


def test_estudo_compromisso_meta(client):
    s = client.post("/api/sessoes", json={"data": "2026-12-04", "materia": "Cálculo", "minutos": 50})
    assert s.status_code == 201
    assert client.post("/api/sessoes", json={"data": "2026-12-04", "materia": "Cálculo", "minutos": 0}).status_code == 422
    c = client.post("/api/compromissos", json={"data": "2026-12-10", "hora": "07:00", "titulo": "Viagem"})
    assert c.status_code == 201
    m = client.post("/api/metas", json={"titulo": "Ler", "atual": 1, "alvo": 20}).json()
    assert client.patch(f"/api/metas/{m['id']}", json={"atual": 2}).json()["atual"] == 2
    estado = client.get("/api/estado").json()
    assert len(estado["sessoes"]) == 1 and estado["compromissos"][0]["titulo"] == "Viagem"
    assert client.delete(f"/api/compromissos/{c.json()['id']}").status_code == 204
