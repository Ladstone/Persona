import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api import importar_jogos, limpar_imagens_soltas, preencher_posters, router
from app.db import init_db

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    # atualiza os jogos ao iniciar (se a última vez foi há mais de um dia), sem atrasar a subida
    threading.Thread(target=importar_jogos, daemon=True).start()
    threading.Thread(target=preencher_posters, daemon=True).start()
    threading.Thread(target=limpar_imagens_soltas, daemon=True).start()
    yield


app = FastAPI(title="Persona API", lifespan=lifespan)
app.include_router(router)
