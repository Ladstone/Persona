"""Tabelas do Persona. Tudo que acontece num dia é um registro com data."""

from datetime import date, datetime
from typing import Literal

from sqlalchemy import JSON, Column
from sqlmodel import Field, SQLModel

StatusLivro = Literal["quero ler", "lendo", "lido"]
Frequencia = Literal["diario", "mensal"]


# ---------- academia: só "fui" ----------
class Academia(SQLModel, table=True):
    data: date = Field(primary_key=True)


# ---------- livros e leituras ----------
class LivroBase(SQLModel):
    titulo: str
    autor: str = ""
    status: str = Field(default="quero ler")  # StatusLivro
    pagina: int = 0
    paginas: int = 0
    estrelas: int = Field(default=0, ge=0, le=5)
    comentario: str = ""
    capa: str = ""


class Livro(LivroBase, table=True):
    id: int | None = Field(default=None, primary_key=True)


class LivroCriar(LivroBase):
    status: StatusLivro = "quero ler"


class LivroAtualizar(SQLModel):
    titulo: str | None = None
    autor: str | None = None
    status: StatusLivro | None = None
    pagina: int | None = Field(default=None, ge=0)
    paginas: int | None = Field(default=None, ge=0)
    estrelas: int | None = Field(default=None, ge=0, le=5)
    comentario: str | None = None
    capa: str | None = None


class Leitura(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    data: date = Field(index=True)
    livro_id: int = Field(foreign_key="livro.id")
    paginas: int = 0
    terminou: bool = False


class LeituraAtualizar(SQLModel):
    data: date | None = None
    paginas: int | None = Field(default=None, ge=0)


class LeituraCriar(SQLModel):
    data: date
    livro_id: int
    paginas: int = Field(default=0, ge=0)
    terminou: bool = False
    # usados só quando terminou=True: avaliação do livro
    estrelas: int = Field(default=0, ge=0, le=5)
    comentario: str = ""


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


class Compromisso(CompromissoBase, table=True):
    id: int | None = Field(default=None, primary_key=True)


class CompromissoAtualizar(SQLModel):
    data: date | None = None
    hora: str | None = None
    titulo: str | None = None
    local: str | None = None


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
class NotaBase(SQLModel):
    titulo: str
    conteudo: str = ""
    tags: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    data: date


class Nota(NotaBase, table=True):
    id: int | None = Field(default=None, primary_key=True)


class NotaCriar(SQLModel):
    titulo: str
    conteudo: str = ""
    tags: list[str] = []
    data: date


class NotaAtualizar(SQLModel):
    titulo: str | None = None
    conteudo: str | None = None
    tags: list[str] | None = None
    data: date | None = None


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
    academia: list[date]
    livros: list[Livro]
    leituras: list[Leitura]
    filmes: list[Filme]
    materias: list[str]
    sessoes: list[Sessao]
    tarefas: list[Tarefa]
    compromissos: list[Compromisso]
    itens: list[ItemChecklistLer]
    notas: list[Nota]
    metas: list[Meta]
