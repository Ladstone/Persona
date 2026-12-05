from pathlib import Path

from dotenv import load_dotenv

# backend/.env: TMDB_TOKEN, THESPORTSDB_KEY, PERSONA_DB...
load_dotenv(Path(__file__).resolve().parent.parent / ".env")
