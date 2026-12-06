"""Tabelas do Persona. Tudo que acontece num dia é um registro com data."""

from datetime import date, datetime
from typing import Literal

from sqlalchemy import JSON, Column
from sqlmodel import Field, SQLModel

Frequencia = Literal["diario", "semanal"]


# ---------- academia: um treino por dia, com título, descrição e foto (tudo opcional) ----------
class Treino(SQLModel):
    titulo: str = Field(default="", max_length=200)
    descricao: str = Field(default="", max_length=5000)
    foto: str = ""  # /api/imagens/<nome>


class Academia(Treino, table=True):
    data: date = Field(primary_key=True)


# ---------- fotos do dia: um carrossel por dia; a foto à vista aparece no quadradinho do calendário ----------
class FotoEnviar(SQLModel):
    data: date = Field(index=True)
    foto: str = Field(min_length=1)  # /api/imagens/<nome>


class FotoDia(FotoEnviar, table=True):
    __tablename__ = "foto_dia"
    id: int | None = Field(default=None, primary_key=True)


# ---------- livros: um registro por livro lido, como os filmes ----------
class LivroBase(SQLModel):
    data: date = Field(index=True)  # dia em que terminou (ou registrou) o livro
    titulo: str
    autor: str = ""
    ano: int | None = None
    estrelas: int = Field(default=0, ge=0, le=5)
    comentario: str = ""
    capa: str = ""


class Livro(LivroBase, table=True):
    id: int | None = Field(default=None, primary_key=True)


class LivroAtualizar(SQLModel):
    data: date | None = None
    titulo: str | None = None
    autor: str | None = None
    ano: int | None = None
    estrelas: int | None = Field(default=None, ge=0, le=5)
    comentario: str | None = None
    capa: str | None = None


# ---------- filmes ----------
class FilmeBase(SQLModel):
    data: date = Field(index=True)
    titulo: str
    ano: int | None = None
    poster: str = ""
    tmdb_id: int | None = None
    estrelas: int = Field(default=0, ge=0, le=5)
    comentario: str = ""


class Filme(FilmeBase, table=True):
    id: int | None = Field(default=None, primary_key=True)


class FilmeAtualizar(SQLModel):
    data: date | None = None
    titulo: str | None = None
    ano: int | None = None
    estrelas: int | None = Field(default=None, ge=0, le=5)
    comentario: str | None = None


# ---------- álbuns escutados ----------
class Faixa(SQLModel):
    nome: str = Field(max_length=500)
    segundos: int = 0
    obs: str = Field(default="", max_length=5000)  # observação escrita embaixo da música


class AlbumBase(SQLModel):
    data: date = Field(index=True)  # dia em que escutou
    titulo: str = Field(min_length=1)
    artista: str = ""
    capa: str = ""
    deezer_id: int | None = None
    estrelas: int = Field(default=0, ge=0, le=5)
    comentario: str = ""


class Album(AlbumBase, table=True):
    id: int | None = Field(default=None, primary_key=True)
    faixas: list[dict] = Field(default_factory=list, sa_column=Column(JSON, nullable=False, server_default="[]"))


class AlbumAtualizar(SQLModel):
    data: date | None = None
    estrelas: int | None = Field(default=None, ge=0, le=5)
    comentario: str | None = None


class ObsFaixa(SQLModel):
    obs: str = Field(default="", max_length=5000)


# ---------- estudo ----------
class Materia(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    nome: str = Field(unique=True)


class SessaoBase(SQLModel):
    data: date = Field(index=True)
    materia: str
    minutos: int = Field(gt=0)
    nota: str = ""


class Sessao(SessaoBase, table=True):
    id: int | None = Field(default=None, primary_key=True)


class SessaoAtualizar(SQLModel):
    data: date | None = None
    materia: str | None = None
    minutos: int | None = Field(default=None, gt=0)
    nota: str | None = None


class MateriaCriar(SQLModel):
    nome: str = Field(min_length=1)


class TarefaBase(SQLModel):
    materia: str
    titulo: str
    feito: bool = False


class Tarefa(TarefaBase, table=True):
    id: int | None = Field(default=None, primary_key=True)


class TarefaAtualizar(SQLModel):
    titulo: str | None = None
    feito: bool | None = None


# ---------- compromissos ----------
class CompromissoBase(SQLModel):
    data: date = Field(index=True)
    hora: str = ""  # "HH:MM"; vazio = o dia todo (aniversário, entrega)
    titulo: str
    local: str = ""
    anual: bool = False  # repete todo ano na mesma data (aniversários)


class Compromisso(CompromissoBase, table=True):
    id: int | None = Field(default=None, primary_key=True)


class CompromissoAtualizar(SQLModel):
    data: date | None = None
    hora: str | None = None
    titulo: str | None = None
    local: str | None = None
    anual: bool | None = None


# ---------- checklist ----------
class ItemChecklistBase(SQLModel):
    titulo: str
    frequencia: str = "diario"  # Frequencia
    ativo: bool = True


class ItemChecklist(ItemChecklistBase, table=True):
    __tablename__ = "item_checklist"
    id: int | None = Field(default=None, primary_key=True)


class ItemChecklistCriar(SQLModel):
    titulo: str
    frequencia: Frequencia = "diario"


class ItemChecklistAtualizar(SQLModel):
    titulo: str | None = None
    frequencia: Frequencia | None = None


class Marcacao(SQLModel, table=True):
    """Um item do checklist marcado num dia."""

    item_id: int = Field(foreign_key="item_checklist.id", primary_key=True)
    data: date = Field(primary_key=True)


class ItemChecklistLer(ItemChecklistBase):
    id: int
    feitos: list[date]


# ---------- notas ----------
class Traco(SQLModel):
    """Um traço de desenho: pontos na escala da área de desenho, cor (nome da tinta), espessura e opacidade."""

    pts: list[tuple[float, float]] = Field(max_length=5000)
    cor: Literal["tinta", "vermelho", "rosa", "branco"] = "tinta"
    larg: float = Field(default=4, gt=0, le=60)
    op: float = Field(default=1, gt=0, le=1)


class ItemNota(SQLModel):
    """Uma linha de checklist dentro de uma nota."""

    texto: str = Field(default="", max_length=1000)
    feito: bool = False


class Bloco(SQLModel):
    """Pedaço de uma nota: texto, checklist, imagem (com desenho por cima, opcional) ou desenho."""

    tipo: Literal["texto", "checklist", "imagem", "desenho"]
    texto: str = ""
    imagem: str = ""  # /api/imagens/<nome>
    proporcao: float = Field(default=0.75, gt=0, le=10)  # altura / largura da imagem
    altura: float = Field(default=400, ge=50, le=5000)  # altura da área de desenho (a largura é 800)
    legenda: str = ""
    # fundo do bloco de desenho: pontinhos, quadriculado, linhas, partitura, quadrados para caracteres chineses ou branco
    malha: Literal["pontos", "quadriculado", "linhas", "partitura", "chines", "branco"] = "pontos"
    tracos: list[Traco] = Field(default_factory=list, max_length=2000)
    itens: list[ItemNota] = Field(default_factory=list, max_length=500)  # só no checklist


class NotaBase(SQLModel):
    titulo: str
    conteudo: str = ""  # o texto dos blocos, junto (para a busca e para a lista)
    tags: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    data: date
    blocos: list[dict] = Field(default_factory=list, sa_column=Column(JSON, nullable=False, server_default="[]"))


class Nota(NotaBase, table=True):
    id: int | None = Field(default=None, primary_key=True)


class NotaCriar(SQLModel):
    titulo: str
    conteudo: str = ""
    tags: list[str] = []
    data: date
    blocos: list[Bloco] = []


class NotaAtualizar(SQLModel):
    titulo: str | None = None
    conteudo: str | None = None
    tags: list[str] | None = None
    data: date | None = None
    blocos: list[Bloco] | None = None


class ImagemEnviar(SQLModel):
    dados: str  # data URL (data:image/jpeg;base64,...)


# ---------- metas (manuais) ----------
class MetaBase(SQLModel):
    titulo: str
    atual: float = 0
    alvo: float = Field(gt=0)


class Meta(MetaBase, table=True):
    id: int | None = Field(default=None, primary_key=True)


class MetaAtualizar(SQLModel):
    titulo: str | None = None
    atual: float | None = Field(default=None, ge=0)
    alvo: float | None = Field(default=None, gt=0)


# ---------- canetinha: riscos por cima das abas ----------
class Risco(SQLModel):
    pts: list[tuple[float, float]] = Field(min_length=1, max_length=5000)
    cor: Literal["tinta", "vermelho", "azul", "verde", "amarelo", "rosa"] = "tinta"
    larg: float = Field(default=4, gt=0, le=200)
    op: float = Field(default=1, gt=0, le=1)


class RiscosEnviar(SQLModel):
    largura: float = Field(gt=0)  # largura da página quando foi riscada; os pontos estão nessa escala
    tracos: list[Risco]


class Riscos(SQLModel, table=True):
    aba: str = Field(primary_key=True)  # ex.: "largo-calendario-2026-12", "estreito-filmes", "menu"
    largura: float
    tracos: list[dict] = Field(default_factory=list, sa_column=Column(JSON, nullable=False))


# ---------- jogos (importados das APIs esportivas, atualizados 1x por dia) ----------
class Jogo(SQLModel, table=True):
    id: str = Field(primary_key=True)  # "fonte:id"
    time: str = Field(index=True)  # "nets" | "santa-cruz"
    inicio: datetime  # em UTC
    mandante: str
    visitante: str
    competicao: str = ""
    placar_mandante: int | None = None
    placar_visitante: int | None = None
    encerrado: bool = False


class Sincronizacao(SQLModel, table=True):
    """Quando cada importação rodou pela última vez."""

    nome: str = Field(primary_key=True)
    quando: datetime


# ---------- tudo de uma vez ----------
class Estado(SQLModel):
    academia: list[Academia]
    fotos: list[FotoDia]
    livros: list[Livro]
    filmes: list[Filme]
    albuns: list[Album]
    materias: list[str]
    sessoes: list[Sessao]
    tarefas: list[Tarefa]
    compromissos: list[Compromisso]
    itens: list[ItemChecklistLer]
    notas: list[Nota]
    metas: list[Meta]
    riscos: list[Riscos]
