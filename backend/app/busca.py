"""Busca de livros (Open Library, sem chave), filmes (TMDB, precisa de TMDB_TOKEN),
álbuns e suas músicas (Deezer, sem chave) e pôsteres de filmes (TMDB se houver token; senão Wikipédia, sem chave)."""

import json
import logging
import os
import re
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

import httpx
from fastapi import HTTPException
from pydantic import BaseModel

from app.models import Faixa

TMDB_TOKEN = os.environ.get("TMDB_TOKEN", "")
log = logging.getLogger(__name__)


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


# ---------- pôster automático ----------
def poster_da_wikipedia(dados: dict) -> str:
    """Imagem principal da página achada na Wikipédia (normalmente o pôster do filme)."""
    paginas = list(dados.get("query", {}).get("pages", {}).values())
    if not paginas:
        return ""
    return paginas[0].get("thumbnail", {}).get("source", "").split("?")[0]


def buscar_poster(titulo: str, ano: int | None = None) -> str:
    """Acha um pôster para o filme. Devolve "" se não achar ou se a internet falhar."""
    if not titulo.strip() or os.environ.get("PERSONA_POSTERS") == "0":
        return ""
    try:
        if TMDB_TOKEN:
            achados = [f for f in buscar_filmes(titulo) if f.poster and (not ano or f.ano == ano)]
            if achados:
                return achados[0].poster
        params = urllib.parse.urlencode(
            {
                "action": "query",
                "format": "json",
                "generator": "search",
                "gsrsearch": f"{titulo} filme {ano or ''}".strip(),
                "gsrlimit": 1,
                "prop": "pageimages",
                "piprop": "thumbnail",
                "pithumbsize": 400,
            }
        )
        # urllib (e não httpx): a Wikipédia recusa (403) as requisições do httpx
        pedido = urllib.request.Request(f"https://pt.wikipedia.org/w/api.php?{params}", headers={"User-Agent": "persona-app"})
        with urllib.request.urlopen(pedido, timeout=10) as r:
            return poster_da_wikipedia(json.load(r))
    except (httpx.HTTPError, HTTPException, urllib.error.URLError, TimeoutError, ValueError) as erro:
        log.warning("Pôster de %r não encontrado: %s", titulo, erro)
        return ""


def buscar_capa(titulo: str, autor: str = "") -> str:
    """Capa do primeiro resultado da Open Library. Devolve "" se não achar ou se a internet falhar."""
    if not titulo.strip() or os.environ.get("PERSONA_POSTERS") == "0":
        return ""
    try:
        return next((l.capa for l in buscar_livros(f"{titulo} {autor}".strip()) if l.capa), "")
    except HTTPException as erro:
        log.warning("Capa de %r não encontrada: %s", titulo, erro.detail)
        return ""


# ---------- álbuns (Deezer) ----------
# A do iTunes deixa discos conhecidos de fora (The New Abnormal, Blonde). O Deezer não dá o ano original
# dos discos antigos, só o do relançamento, por isso o álbum não guarda o ano.
class AlbumEncontrado(BaseModel):
    deezer_id: int
    titulo: str
    artista: str
    capa: str
    tipo: str  # "Single", "EP" ou "" (álbum)


def albuns_do_deezer(dados: dict) -> list[AlbumEncontrado]:
    return [
        AlbumEncontrado(
            deezer_id=a["id"],
            titulo=a.get("title", ""),
            artista=a.get("artist", {}).get("name", ""),
            capa=a.get("cover_big") or "",
            tipo={"single": "Single", "ep": "EP"}.get(a.get("record_type", ""), ""),
        )
        for a in dados.get("data", [])
    ]


def faixas_do_deezer(dados: dict) -> list[Faixa]:
    return [Faixa(nome=m.get("title", ""), segundos=m.get("duration", 0)) for m in dados.get("data", [])]


def _deezer(caminho: str, params: dict) -> dict:
    try:
        r = httpx.get(f"https://api.deezer.com/{caminho}", params=params, headers={"User-Agent": "persona-app"}, timeout=15)
        r.raise_for_status()
        dados = r.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "A busca de álbuns (Deezer) não respondeu. Tente de novo.")
    if "error" in dados:  # o Deezer responde 200 mesmo quando dá erro
        raise HTTPException(502, "A busca de álbuns (Deezer) não respondeu. Tente de novo.")
    return dados


def buscar_albuns(q: str) -> list[AlbumEncontrado]:
    return albuns_do_deezer(_deezer("search/album", {"q": q, "limit": 20}))


def buscar_faixas(deezer_id: int) -> list[Faixa]:
    """Músicas do álbum, na ordem do disco."""
    return faixas_do_deezer(_deezer(f"album/{deezer_id}/tracks", {"limit": 300}))


def _simples(t: str) -> str:
    """Só letras e números, sem acento e sem o que vem entre parênteses ("(Remastered 2009)")."""
    t = re.sub(r"[(\[].*?[)\]]", "", t) or t
    return "".join(c for c in unicodedata.normalize("NFD", t.lower()) if c.isalnum())


def achar_album(titulo: str, artista: str = "") -> AlbumEncontrado | None:
    """Para um álbum digitado à mão: o resultado com o mesmo título (e artista, se houver).
    None se não achar ou se a internet falhar."""
    if not titulo.strip() or os.environ.get("PERSONA_POSTERS") == "0":
        return None
    try:
        achados = buscar_albuns(f"{titulo} {artista}".strip())
    except HTTPException as erro:
        log.warning("Álbum %r não encontrado: %s", titulo, erro.detail)
        return None
    t, quem = _simples(titulo), _simples(artista)
    for a in achados:
        dele = _simples(a.artista)
        if _simples(a.titulo) == t and (not quem or quem in dele or dele in quem):
            return a
    return None
