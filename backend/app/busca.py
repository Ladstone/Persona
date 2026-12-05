"""Busca de livros (Open Library, sem chave) e filmes (TMDB, precisa de TMDB_TOKEN)."""

import os

import httpx
from fastapi import HTTPException
from pydantic import BaseModel

TMDB_TOKEN = os.environ.get("TMDB_TOKEN", "")


class LivroEncontrado(BaseModel):
    titulo: str
    autor: str
    paginas: int
    ano: int | None
    capa: str


class FilmeEncontrado(BaseModel):
    tmdb_id: int
    titulo: str
    titulo_original: str
    ano: int | None
    poster: str


def livros_da_openlibrary(dados: dict) -> list[LivroEncontrado]:
    return [
        LivroEncontrado(
            titulo=d.get("title", ""),
            autor=", ".join(d.get("author_name", [])[:1]),
            paginas=d.get("number_of_pages_median") or 0,
            ano=d.get("first_publish_year"),
            capa=f"https://covers.openlibrary.org/b/id/{d['cover_i']}-M.jpg" if d.get("cover_i") else "",
        )
        for d in dados.get("docs", [])
    ]


def buscar_livros(q: str) -> list[LivroEncontrado]:
    try:
        r = httpx.get(
            "https://openlibrary.org/search.json",
            params={"q": q, "limit": 12, "fields": "title,author_name,number_of_pages_median,cover_i,first_publish_year"},
            headers={"User-Agent": "persona-app"},
            timeout=15,
        )
        r.raise_for_status()
    except httpx.HTTPError:
        raise HTTPException(502, "A busca de livros (Open Library) não respondeu. Tente de novo.")
    return livros_da_openlibrary(r.json())


def filmes_do_tmdb(dados: dict) -> list[FilmeEncontrado]:
    return [
        FilmeEncontrado(
            tmdb_id=f["id"],
            titulo=f.get("title", ""),
            titulo_original=f.get("original_title", ""),
            ano=int(f["release_date"][:4]) if f.get("release_date") else None,
            poster=f"https://image.tmdb.org/t/p/w185{f['poster_path']}" if f.get("poster_path") else "",
        )
        for f in dados.get("results", [])[:12]
    ]


def buscar_filmes(q: str) -> list[FilmeEncontrado]:
    if not TMDB_TOKEN:
        raise HTTPException(503, "Busca de filmes desativada: falta configurar TMDB_TOKEN no backend.")
    try:
        r = httpx.get(
            "https://api.themoviedb.org/3/search/movie",
            params={"query": q, "language": "pt-BR", "include_adult": "false"},
            headers={"Authorization": f"Bearer {TMDB_TOKEN}", "accept": "application/json"},
            timeout=15,
        )
        r.raise_for_status()
    except httpx.HTTPError:
        raise HTTPException(502, "A busca de filmes (TMDB) não respondeu. Verifique o TMDB_TOKEN e tente de novo.")
    return filmes_do_tmdb(r.json())
