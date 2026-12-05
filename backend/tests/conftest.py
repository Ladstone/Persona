import os
import tempfile
from pathlib import Path

# testes nunca buscam jogos na internet
os.environ["PERSONA_JOGOS"] = "0"
os.environ["TMDB_TOKEN"] = ""
os.environ["PERSONA_POSTERS"] = "0"

# testes nunca tocam no banco de verdade (o início do app roda tarefas que abrem o banco)
os.environ["PERSONA_DB"] = str(Path(tempfile.mkdtemp(prefix="persona-testes-")) / "teste.db")
