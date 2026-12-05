import os
from pathlib import Path

from sqlmodel import Session, SQLModel, create_engine

# PERSONA_DB permite apontar para outro arquivo (ex.: em produção)
DB_PATH = Path(os.environ.get("PERSONA_DB", Path(__file__).resolve().parent.parent / "persona.db"))
engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})


def init_db() -> None:
    from app import models  # noqa: F401  (registra as tabelas)

    SQLModel.metadata.create_all(engine)


def get_session():
    with Session(engine) as session:
        yield session
