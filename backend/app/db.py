import os
from pathlib import Path

from sqlalchemy import text
from sqlmodel import Session, SQLModel, create_engine

# PERSONA_DB permite apontar para outro arquivo (ex.: em produção)
DB_PATH = Path(os.environ.get("PERSONA_DB", Path(__file__).resolve().parent.parent / "persona.db"))
engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})


def init_db() -> None:
    from app import models  # noqa: F401  (registra as tabelas)

    SQLModel.metadata.create_all(engine)
    _migrar()


def _migrar() -> None:
    """Ajustes em bancos criados por versões anteriores (create_all não altera tabelas que já existem)."""
    with engine.begin() as con:
        colunas = {linha[1] for linha in con.execute(text("PRAGMA table_info(compromisso)"))}
        if "anual" not in colunas:
            con.execute(text("ALTER TABLE compromisso ADD COLUMN anual BOOLEAN NOT NULL DEFAULT 0"))
        # o checklist mensal virou semanal
        con.execute(text("UPDATE item_checklist SET frequencia = 'semanal' WHERE frequencia = 'mensal'"))

        # notas ganharam blocos (texto, imagem, desenho): o texto antigo vira o primeiro bloco
        colunas = {linha[1] for linha in con.execute(text("PRAGMA table_info(nota)"))}
        if "blocos" not in colunas:
            con.execute(text("ALTER TABLE nota ADD COLUMN blocos JSON NOT NULL DEFAULT '[]'"))
            con.execute(
                text(
                    "UPDATE nota SET blocos = json_array(json_object('tipo', 'texto', 'texto', conteudo)) "
                    "WHERE conteudo != ''"
                )
            )

        # o dia de academia ganhou título, descrição e foto; os dias já marcados ficam sem eles
        colunas = {linha[1] for linha in con.execute(text("PRAGMA table_info(academia)"))}
        for coluna in ("titulo", "descricao", "foto"):
            if coluna not in colunas:
                con.execute(text(f"ALTER TABLE academia ADD COLUMN {coluna} VARCHAR NOT NULL DEFAULT ''"))

        # a foto do dia (uma só) virou um carrossel de fotos: passa para a tabela nova
        if con.execute(text("SELECT 1 FROM sqlite_master WHERE type='table' AND name='foto_do_dia'")).first():
            con.execute(text("INSERT INTO foto_dia (data, foto) SELECT data, foto FROM foto_do_dia ORDER BY data"))
            con.execute(text("DROP TABLE foto_do_dia"))

        # livros deixaram de ter páginas e status: cada livro é um registro com a data em que terminou
        colunas = {linha[1] for linha in con.execute(text("PRAGMA table_info(livro)"))}
        if "status" not in colunas:
            return
        con.execute(text("ALTER TABLE livro RENAME TO livro_antigo"))
        SQLModel.metadata.tables["livro"].create(con)
        tem_leituras = con.execute(text("SELECT 1 FROM sqlite_master WHERE type='table' AND name='leitura'")).first()
        data = (
            "COALESCE((SELECT MAX(data) FROM leitura WHERE livro_id = l.id AND terminou),"
            " (SELECT MAX(data) FROM leitura WHERE livro_id = l.id), DATE('now', 'localtime'))"
            if tem_leituras
            else "DATE('now', 'localtime')"
        )
        con.execute(
            text(
                "INSERT INTO livro (id, data, titulo, autor, estrelas, comentario, capa) "
                f"SELECT id, {data}, titulo, autor, estrelas, comentario, capa FROM livro_antigo l"
            )
        )
        con.execute(text("DROP TABLE livro_antigo"))
        con.execute(text("DROP TABLE IF EXISTS leitura"))


def get_session():
    with Session(engine) as session:
        yield session
