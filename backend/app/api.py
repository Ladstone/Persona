"""Rotas da API do Persona (todas sob /api)."""

import base64
import binascii
import os
import re
import time
import uuid
from collections import defaultdict
from datetime import date
from pathlib import Path
from typing import Annotated, TypeVar

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response
from fastapi import Path as Caminho
from fastapi.responses import FileResponse
from sqlmodel import Session, SQLModel, select

from app import busca, jogos
from app.db import engine, get_session
from app.models import (
    Academia,
    Album,
    AlbumAtualizar,
    AlbumBase,
    Compromisso,
    CompromissoAtualizar,
    CompromissoBase,
    Estado,
    FotoDia,
    FotoEnviar,
    ImagemEnviar,
    Treino,
    Filme,
    FilmeAtualizar,
    FilmeBase,
    ItemChecklist,
    ItemChecklistAtualizar,
    ItemChecklistCriar,
    ItemChecklistLer,
    Jogo,
    Livro,
    LivroAtualizar,
    LivroBase,
    Marcacao,
    Materia,
    MateriaCriar,
    Meta,
    MetaAtualizar,
    MetaBase,
    Nota,
    NotaAtualizar,
    NotaCriar,
    ObsFaixa,
    Riscos,
    RiscosEnviar,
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
        academia=db.exec(select(Academia)).all(),
        fotos=db.exec(select(FotoDia).order_by(FotoDia.id)).all(),
        livros=db.exec(select(Livro)).all(),
        filmes=db.exec(select(Filme)).all(),
        albuns=db.exec(select(Album)).all(),
        materias=[m.nome for m in db.exec(select(Materia).order_by(Materia.id))],
        sessoes=db.exec(select(Sessao)).all(),
        tarefas=db.exec(select(Tarefa)).all(),
        compromissos=db.exec(select(Compromisso)).all(),
        itens=_itens_com_feitos(db),
        notas=db.exec(select(Nota)).all(),
        metas=db.exec(select(Meta)).all(),
        riscos=db.exec(select(Riscos)).all(),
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


@router.get("/busca/albuns", response_model=list[busca.AlbumEncontrado])
def buscar_albuns(q: str):
    return busca.buscar_albuns(q)


# ---------- canetinha ----------
@router.put("/riscos/{aba}", status_code=204)
def salvar_riscos(aba: Annotated[str, Caminho(pattern=r"^[a-z0-9-]{1,60}$")], enviados: RiscosEnviar, db: SessaoDB):
    """Troca todos os riscos da aba. Sem nenhum, a aba sai do banco."""
    atual = db.get(Riscos, aba)
    if enviados.tracos:
        atual = atual or Riscos(aba=aba, largura=enviados.largura)
        atual.sqlmodel_update(enviados.model_dump())
        db.add(atual)
    elif atual is not None:
        db.delete(atual)
    db.commit()


# ---------- academia ----------
@router.put("/academia/{data}", response_model=Academia)
def salvar_treino(data: date, db: SessaoDB, treino: Treino | None = None):
    """Registra (ou atualiza) o treino do dia. Sem corpo, só marca que foi."""
    treino = treino or Treino()
    atual = db.get(Academia, data)
    if atual is None:
        atual = Academia(data=data)
    elif atual.foto != treino.foto:
        _apagar_imagens(_imagens_de([{"imagem": atual.foto}]))  # trocou ou tirou a foto: a antiga sai do disco
    atual.sqlmodel_update(treino.model_dump())
    return _salvar(db, atual)


@router.delete("/academia/{data}", status_code=204)
def desmarcar_academia(data: date, db: SessaoDB):
    if (a := db.get(Academia, data)) is not None:
        _apagar_imagens(_imagens_de([{"imagem": a.foto}]))
        db.delete(a)
        db.commit()


# ---------- fotos do dia ----------
@router.post("/fotos-do-dia", response_model=FotoDia, status_code=201)
def adicionar_foto_do_dia(enviada: FotoEnviar, db: SessaoDB):
    return _salvar(db, FotoDia.model_validate(enviada))


@router.delete("/fotos-do-dia/{id_}", status_code=204)
def apagar_foto_do_dia(id_: int, db: SessaoDB):
    foto = _buscar(db, FotoDia, id_)
    _apagar_imagens(_imagens_de([{"imagem": foto.foto}]))
    db.delete(foto)
    db.commit()


# ---------- livros ----------
@router.post("/livros", response_model=Livro, status_code=201)
def criar_livro(livro: LivroBase, db: SessaoDB):
    novo = Livro.model_validate(livro)
    if not novo.capa:
        novo.capa = busca.buscar_capa(novo.titulo, novo.autor)
    return _salvar(db, novo)


@router.patch("/livros/{id_}", response_model=Livro)
def atualizar_livro(id_: int, mudancas: LivroAtualizar, db: SessaoDB):
    livro = _buscar(db, Livro, id_)
    mudou_titulo = mudancas.titulo is not None and mudancas.titulo != livro.titulo
    _aplicar(livro, mudancas)
    if mudou_titulo and not mudancas.capa:  # outro livro: troca a capa também
        livro.capa = busca.buscar_capa(livro.titulo, livro.autor)
    return _salvar(db, livro)


@router.delete("/livros/{id_}", status_code=204)
def apagar_livro(id_: int, db: SessaoDB):
    return _apagar(db, Livro, id_)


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


# ---------- álbuns ----------
def _completar_album(album: Album) -> None:
    """Preenche a capa e as músicas. Se a busca falhar, o álbum fica sem elas (dá para buscar depois)."""
    if album.deezer_id is None and (achado := busca.achar_album(album.titulo, album.artista)):
        album.deezer_id = achado.deezer_id
        album.artista = album.artista or achado.artista
        album.capa = album.capa or achado.capa
    if album.deezer_id is not None and not album.faixas:
        try:
            album.faixas = [f.model_dump() for f in busca.buscar_faixas(album.deezer_id)]
        except HTTPException:
            pass


@router.post("/albuns", response_model=Album, status_code=201)
def registrar_album(album: AlbumBase, db: SessaoDB):
    novo = Album.model_validate(album)
    _completar_album(novo)
    return _salvar(db, novo)


@router.patch("/albuns/{id_}", response_model=Album)
def atualizar_album(id_: int, mudancas: AlbumAtualizar, db: SessaoDB):
    album = _buscar(db, Album, id_)
    _aplicar(album, mudancas)
    return _salvar(db, album)


@router.post("/albuns/{id_}/faixas", response_model=Album)
def buscar_faixas_do_album(id_: int, db: SessaoDB):
    """Tenta de novo achar a capa e as músicas de um álbum que ficou sem."""
    album = _buscar(db, Album, id_)
    _completar_album(album)
    return _salvar(db, album)


@router.put("/albuns/{id_}/faixas/{n}", response_model=Album)
def anotar_faixa(id_: int, n: int, anotacao: ObsFaixa, db: SessaoDB):
    """Observação da música na posição n (a primeira é 0). Texto vazio apaga a observação."""
    album = _buscar(db, Album, id_)
    if not 0 <= n < len(album.faixas):
        raise HTTPException(404, f"O álbum não tem a música {n}")
    # lista nova: o SQLAlchemy só percebe a mudança no JSON se o objeto for outro
    album.faixas = [{**f, "obs": anotacao.obs.strip()} if i == n else f for i, f in enumerate(album.faixas)]
    return _salvar(db, album)


@router.delete("/albuns/{id_}", status_code=204)
def apagar_album(id_: int, db: SessaoDB):
    return _apagar(db, Album, id_)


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
    return _salvar(db, Nota.model_validate(nota.model_dump()))


@router.patch("/notas/{id_}", response_model=Nota)
def atualizar_nota(id_: int, mudancas: NotaAtualizar, db: SessaoDB):
    nota = _buscar(db, Nota, id_)
    antes = _imagens_de(nota.blocos)
    _aplicar(nota, mudancas)
    salva = _salvar(db, nota)
    _apagar_imagens(antes - _imagens_de(salva.blocos))
    return salva


@router.delete("/notas/{id_}", status_code=204)
def apagar_nota(id_: int, db: SessaoDB):
    imagens = _imagens_de(_buscar(db, Nota, id_).blocos)
    resposta = _apagar(db, Nota, id_)
    _apagar_imagens(imagens)
    return resposta


# ---------- imagens das notas (arquivos numa pasta, fora do banco) ----------
TIPOS_IMAGEM = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
NOME_IMAGEM = re.compile(r"^[0-9a-f]{32}\.(jpg|png|webp)$")
LIMITE_IMAGEM = 8 * 1024 * 1024


def pasta_imagens() -> Path:
    pasta = Path(os.environ.get("PERSONA_UPLOADS", Path(__file__).resolve().parent.parent / "uploads"))
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta


def _imagens_de(blocos: list[dict]) -> set[str]:
    nomes = set()
    for b in blocos or []:
        nome = str(b.get("imagem", "")).rsplit("/", 1)[-1]
        if NOME_IMAGEM.match(nome):
            nomes.add(nome)
    return nomes


def _apagar_imagens(nomes: set[str]) -> None:
    for nome in nomes:
        (pasta_imagens() / nome).unlink(missing_ok=True)


@router.post("/imagens", status_code=201)
def enviar_imagem(imagem: ImagemEnviar):
    cabecalho, _, conteudo = imagem.dados.partition(",")
    tipo = cabecalho.removeprefix("data:").removesuffix(";base64")
    if not cabecalho.endswith(";base64") or tipo not in TIPOS_IMAGEM:
        raise HTTPException(422, "Envie uma imagem JPEG, PNG ou WebP.")
    try:
        bytes_ = base64.b64decode(conteudo, validate=True)
    except binascii.Error:
        raise HTTPException(422, "Imagem inválida.") from None
    if not bytes_ or len(bytes_) > LIMITE_IMAGEM:
        raise HTTPException(413, "A imagem passa de 8 MB.")
    nome = f"{uuid.uuid4().hex}.{TIPOS_IMAGEM[tipo]}"
    (pasta_imagens() / nome).write_bytes(bytes_)
    return {"url": f"/api/imagens/{nome}"}


@router.get("/imagens/{nome}")
def ler_imagem(nome: str):
    caminho = pasta_imagens() / nome
    if not NOME_IMAGEM.match(nome) or not caminho.is_file():
        raise HTTPException(404, "Imagem não encontrada")
    # o nome é único e a imagem nunca muda: o navegador pode guardar para sempre
    return FileResponse(caminho, headers={"Cache-Control": "public, max-age=31536000, immutable"})


def limpar_imagens_soltas() -> None:
    """Apaga imagens enviadas há mais de um dia que nenhuma nota, treino ou foto do dia usa (ex.: nota descartada antes de salvar)."""
    with Session(engine) as db:
        usadas = set().union(*(_imagens_de(n.blocos) for n in db.exec(select(Nota)).all()))
        usadas |= _imagens_de([{"imagem": a.foto} for a in db.exec(select(Academia)).all()])
        usadas |= _imagens_de([{"imagem": f.foto} for f in db.exec(select(FotoDia)).all()])
    limite = time.time() - 24 * 3600
    for arquivo in pasta_imagens().iterdir():
        if NOME_IMAGEM.match(arquivo.name) and arquivo.name not in usadas and arquivo.stat().st_mtime < limite:
            arquivo.unlink(missing_ok=True)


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
