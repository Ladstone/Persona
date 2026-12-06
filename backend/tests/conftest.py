import os
import tempfile
from pathlib import Path

# testes nunca buscam jogos na internet
os.environ["PERSONA_JOGOS"] = "0"
os.environ["TMDB_TOKEN"] = ""
os.environ["PERSONA_POSTERS"] = "0"

# testes nunca tocam no banco de verdade (o início do app roda tarefas que abrem o banco)
_pasta = Path(tempfile.mkdtemp(prefix="persona-testes-"))
os.environ["PERSONA_DB"] = str(_pasta / "teste.db")
os.environ["PERSONA_UPLOADS"] = str(_pasta / "uploads")
