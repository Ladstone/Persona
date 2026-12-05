import os

# testes nunca buscam jogos na internet
os.environ["PERSONA_JOGOS"] = "0"
os.environ["TMDB_TOKEN"] = ""
