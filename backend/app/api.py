"""Rotas da API do Persona (todas sob /api)."""

from collections import defaultdict
from datetime import date
from typing import Annotated, TypeVar

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response
from sqlmodel import Session, SQLModel, select

from app import busca, jogos
from app.db import engine, get_session
from app.models import (
    Academia,
    Compromisso,
    CompromissoAtualizar,
    CompromissoBase,
    Estado,
    Filme,
    FilmeAtualizar,
    FilmeBase,
    ItemChecklist,
    ItemChecklistAtualizar,
    ItemChecklistCriar,
    ItemChecklistLer,
    Jogo,
    Leitura,
    LeituraAtualizar,
    LeituraCriar,
    Livro,
    LivroAtualizar,
    LivroCriar,
    Marcacao,
    Materia,
    MateriaCriar,
    Meta,
    MetaAtualizar,
    MetaBase,
    Nota,
    NotaAtualizar,
    NotaCriar,
    Sessao,
    SessaoAtualizar,
    SessaoBase,
    Tarefa,
    TarefaAtualizar,
    TarefaBase,
)

router = APIRouter(prefix="/api")
SessaoDB = Annotated[Session, Depends(get_session)]
T = TypeVar("T", bound=SQLModel)


def _buscar(db: Session, modelo: type[T], id_: int) -> T:
    obj = db.get(modelo, id_)
    if obj is None:
        raise HTTPException(404, f"{modelo.__name__} {id_} não encontrado")
    return obj


def _salvar(db: Session, obj: T) -> T:
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def _aplicar(obj: SQLModel, mudancas: SQLModel) -> None:
    for campo, valor in mudancas.model_dump(exclude_unset=True).items():
        setattr(obj, campo, valor)


def _apagar(db: Session, modelo: type[SQLModel], id_: int) -> Response:
    db.delete(_buscar(db, modelo, id_))
    db.commit()
    return Response(status_code=204)


@router.get("/health")
def health():
    return {"status": "ok"}


# ---------- estado completo (o app carrega tudo ao abrir) ----------
def _itens_com_feitos(db: Session) -> list[ItemChecklistLer]:
    feitos: dict[int, list[date]] = defaultdict(list)
    for m in db.exec(select(Marcacao)):
        feitos[m.item_id].append(m.data)
    itens = db.exec(select(ItemChecklist).where(ItemChecklist.ativo == True)).all()  # noqa: E712
    return [ItemChecklistLer(**i.model_dump(), feitos=sorted(feitos[i.id])) for i in itens]


@router.get("/estado", response_model=Estado)
def estado(db: SessaoDB):
    return Estado(
        academia=[a.data for a in db.exec(select(Academia))],
        livros=db.exec(select(Livro)).all(),
        leituras=db.exec(select(Leitura)).all(),
        filmes=db.exec(select(Filme)).all(),
        materias=[m.nome for m in db.exec(select(Materia).order_by(Materia.id))],
        sessoes=db.exec(select(Sessao)).all(),
        tarefas=db.exec(select(Tarefa)).all(),
        compromissos=db.exec(select(Compromisso)).all(),
        itens=_itens_com_feitos(db),
        notas=db.exec(select(Nota)).all(),
        metas=db.exec(select(Meta)).all(),
    )


def importar_jogos(forcar: bool = False) -> None:
    with Session(engine) as db:
        jogos.sincronizar(db, forcar=forcar)


@router.get("/jogos", response_model=list[Jogo])
def listar_jogos(db: SessaoDB, tarefas_fundo: BackgroundTasks, atualizar: bool = False):
    """Jogos salvos dos Nets e do Santa Cruz. Uma vez por dia, atualiza em segundo plano.
    Com ?atualizar=true, consulta as APIs agora mesmo."""
    if atualizar:
        jogos.sincronizar(db, forcar=True)
    elif jogos.precisa_atualizar(db):
        tarefas_fundo.add_task(importar_jogos)
    return jogos.jogos_salvos(db)


# ---------- buscas ----------
@router.get("/busca/livros", response_model=list[busca.LivroEncontrado])
def buscar_livros(q: str):
    return busca.buscar_livros(q)


@router.get("/busca/filmes", response_model=list[busca.FilmeEncontrado])
def buscar_filmes(q: str):
    return busca.buscar_filmes(q)


# ---------- academia ----------
@router.put("/academia/{data}", status_code=204)
def marcar_academia(data: date, db: SessaoDB):
    if db.get(Academia, data) is None:
        _salvar(db, Academia(data=data))


@router.delete("/academia/{data}", status_code=204)
def desmarcar_academia(data: date, db: SessaoDB):
    if (a := db.get(Academia, data)) is not None:
        db.delete(a)
        db.commit()


# ---------- livros ----------
@router.post("/livros", response_model=Livro, status_code=201)
def criar_livro(livro: LivroCriar, db: SessaoDB):
    return _salvar(db, Livro.model_validate(livro))


@router.patch("/livros/{id_}", response_model=Livro)
def atualizar_livro(id_: int, mudancas: LivroAtualizar, db: SessaoDB):
    livro = _buscar(db, Livro, id_)
    _aplicar(livro, mudancas)
    return _salvar(db, livro)


@router.delete("/livros/{id_}", status_code=204)
def apagar_livro(id_: int, db: SessaoDB):
    for leitura in db.exec(select(Leitura).where(Leitura.livro_id == id_)):
        db.delete(leitura)
    return _apagar(db, Livro, id_)


# ---------- leituras (atualizam o livro) ----------
@router.post("/leituras", status_code=201)
def registrar_leitura(r: LeituraCriar, db: SessaoDB) -> dict:
    livro = _buscar(db, Livro, r.livro_id)
    leitura = Leitura(data=r.data, livro_id=r.livro_id, paginas=r.paginas, terminou=r.terminou)
    livro.pagina = min(livro.paginas, livro.pagina + r.paginas) if livro.paginas else livro.pagina + r.paginas
    if livro.status == "quero ler":
        livro.status = "lendo"
    if r.terminou:
        livro.status = "lido"
        livro.pagina = livro.paginas or livro.pagina
        livro.estrelas = r.estrelas
        livro.comentario = r.comentario
    db.add(leitura)
    db.add(livro)
    db.commit()
    db.refresh(leitura)
    db.refresh(livro)
    return {"leitura": leitura, "livro": livro}


@router.patch("/leituras/{id_}")
def atualizar_leitura(id_: int, mudancas: LeituraAtualizar, db: SessaoDB) -> dict:
    leitura = _buscar(db, Leitura, id_)
    livro = _buscar(db, Livro, leitura.livro_id)
    if mudancas.paginas is not None and not leitura.terminou:
        livro.pagina = max(0, livro.pagina + mudancas.paginas - leitura.paginas)
        if livro.paginas:
            livro.pagina = min(livro.paginas, livro.pagina)
    _aplicar(leitura, mudancas)
    db.add(livro)
    db.add(leitura)
    db.commit()
    db.refresh(leitura)
    db.refresh(livro)
    return {"leitura": leitura, "livro": livro}


@router.delete("/leituras/{id_}")
def apagar_leitura(id_: int, db: SessaoDB) -> dict:
    """Apaga a leitura e desfaz o efeito no livro (páginas e, se era o fim, o status)."""
    leitura = _buscar(db, Leitura, id_)
    livro = _buscar(db, Livro, leitura.livro_id)
    livro.pagina = max(0, livro.pagina - leitura.paginas)
    if leitura.terminou:
        livro.status = "lendo"
    db.delete(leitura)
    db.add(livro)
    db.commit()
    db.refresh(livro)
    return {"livro": livro}


# ---------- filmes ----------
@router.post("/filmes", response_model=Filme, status_code=201)
def registrar_filme(filme: FilmeBase, db: SessaoDB):
    novo = Filme.model_validate(filme)
    if not novo.poster:
        novo.poster = busca.buscar_poster(novo.titulo, novo.ano)
    return _salvar(db, novo)


@router.patch("/filmes/{id_}", response_model=Filme)
def atualizar_filme(id_: int, mudancas: FilmeAtualizar, db: SessaoDB):
    filme = _buscar(db, Filme, id_)
    mudou_titulo = mudancas.titulo is not None and mudancas.titulo != filme.titulo
    _aplicar(filme, mudancas)
    if mudou_titulo:  # outro filme: troca o pôster também
        filme.poster = busca.buscar_poster(filme.titulo, filme.ano)
    return _salvar(db, filme)


def preencher_posters() -> None:
    """Busca pôster para os filmes que ainda estão sem (roda ao iniciar o backend)."""
    with Session(engine) as db:
        for filme in db.exec(select(Filme).where(Filme.poster == "")).all():
            filme.poster = busca.buscar_poster(filme.titulo, filme.ano)
            if filme.poster:
                db.add(filme)
        db.commit()


@router.delete("/filmes/{id_}", status_code=204)
def apagar_filme(id_: int, db: SessaoDB):
    return _apagar(db, Filme, id_)


# ---------- estudo ----------
@router.post("/sessoes", response_model=Sessao, status_code=201)
def registrar_sessao(sessao: SessaoBase, db: SessaoDB):
    return _salvar(db, Sessao.model_validate(sessao))


@router.patch("/sessoes/{id_}", response_model=Sessao)
def atualizar_sessao(id_: int, mudancas: SessaoAtualizar, db: SessaoDB):
    sessao = _buscar(db, Sessao, id_)
    _aplicar(sessao, mudancas)
    return _salvar(db, sessao)


@router.post("/materias", status_code=201)
def criar_materia(m: MateriaCriar, db: SessaoDB) -> str:
    nome = m.nome.strip()
    if db.exec(select(Materia).where(Materia.nome == nome)).first() is None:
        _salvar(db, Materia(nome=nome))
    return nome


@router.delete("/sessoes/{id_}", status_code=204)
def apagar_sessao(id_: int, db: SessaoDB):
    return _apagar(db, Sessao, id_)


@router.post("/tarefas", response_model=Tarefa, status_code=201)
def criar_tarefa(tarefa: TarefaBase, db: SessaoDB):
    return _salvar(db, Tarefa.model_validate(tarefa))


@router.patch("/tarefas/{id_}", response_model=Tarefa)
def atualizar_tarefa(id_: int, mudancas: TarefaAtualizar, db: SessaoDB):
    tarefa = _buscar(db, Tarefa, id_)
    _aplicar(tarefa, mudancas)
    return _salvar(db, tarefa)


@router.delete("/tarefas/{id_}", status_code=204)
def apagar_tarefa(id_: int, db: SessaoDB):
    return _apagar(db, Tarefa, id_)


# ---------- compromissos ----------
@router.post("/compromissos", response_model=Compromisso, status_code=201)
def criar_compromisso(c: CompromissoBase, db: SessaoDB):
    return _salvar(db, Compromisso.model_validate(c))


@router.patch("/compromissos/{id_}", response_model=Compromisso)
def atualizar_compromisso(id_: int, mudancas: CompromissoAtualizar, db: SessaoDB):
    c = _buscar(db, Compromisso, id_)
    _aplicar(c, mudancas)
    return _salvar(db, c)


@router.delete("/compromissos/{id_}", status_code=204)
def apagar_compromisso(id_: int, db: SessaoDB):
    return _apagar(db, Compromisso, id_)


# ---------- checklist ----------
@router.post("/checklist", response_model=ItemChecklistLer, status_code=201)
def criar_item(item: ItemChecklistCriar, db: SessaoDB):
    novo = _salvar(db, ItemChecklist.model_validate(item))
    return ItemChecklistLer(**novo.model_dump(), feitos=[])


@router.patch("/checklist/{item_id}", response_model=ItemChecklistLer)
def atualizar_item(item_id: int, mudancas: ItemChecklistAtualizar, db: SessaoDB):
    item = _buscar(db, ItemChecklist, item_id)
    _aplicar(item, mudancas)
    _salvar(db, item)
    feitos = sorted(m.data for m in db.exec(select(Marcacao).where(Marcacao.item_id == item_id)))
    return ItemChecklistLer(**item.model_dump(), feitos=feitos)


@router.put("/checklist/{item_id}/marcacoes/{data}", status_code=204)
def marcar_item(item_id: int, data: date, db: SessaoDB):
    _buscar(db, ItemChecklist, item_id)
    if db.get(Marcacao, (item_id, data)) is None:
        _salvar(db, Marcacao(item_id=item_id, data=data))


@router.delete("/checklist/{item_id}/marcacoes/{data}", status_code=204)
def desmarcar_item(item_id: int, data: date, db: SessaoDB):
    if (m := db.get(Marcacao, (item_id, data))) is not None:
        db.delete(m)
        db.commit()


@router.delete("/checklist/{item_id}", status_code=204)
def desativar_item(item_id: int, db: SessaoDB):
    """Esconde o item, mas mantém o histórico de marcações."""
    item = _buscar(db, ItemChecklist, item_id)
    item.ativo = False
    _salvar(db, item)


# ---------- notas ----------
@router.post("/notas", response_model=Nota, status_code=201)
def criar_nota(nota: NotaCriar, db: SessaoDB):
    return _salvar(db, Nota.model_validate(nota))


@router.patch("/notas/{id_}", response_model=Nota)
def atualizar_nota(id_: int, mudancas: NotaAtualizar, db: SessaoDB):
    nota = _buscar(db, Nota, id_)
    _aplicar(nota, mudancas)
    return _salvar(db, nota)


@router.delete("/notas/{id_}", status_code=204)
def apagar_nota(id_: int, db: SessaoDB):
    return _apagar(db, Nota, id_)


# ---------- metas ----------
@router.post("/metas", response_model=Meta, status_code=201)
def criar_meta(meta: MetaBase, db: SessaoDB):
    return _salvar(db, Meta.model_validate(meta))


@router.patch("/metas/{id_}", response_model=Meta)
def atualizar_meta(id_: int, mudancas: MetaAtualizar, db: SessaoDB):
    meta = _buscar(db, Meta, id_)
    _aplicar(meta, mudancas)
    return _salvar(db, meta)


@router.delete("/metas/{id_}", status_code=204)
def apagar_meta(id_: int, db: SessaoDB):
    return _apagar(db, Meta, id_)
