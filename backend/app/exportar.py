"""Leva os dados do computador para o celular: gera um .zip igual ao da "Cópia completa" do app.

Uso:  python -m app.exportar [arquivo.zip]   (sem o nome, salva na Área de Trabalho)
No celular: Mais > Backup > Abrir cópia.
"""

import json
import sys
import time
import zipfile
from datetime import date
from pathlib import Path

from sqlmodel import Session, SQLModel, select

from app.api import _imagens_de, pasta_imagens
from app.db import engine, init_db
from app.models import Academia, Album, Compromisso, Filme, FotoDia, ItemChecklist, Livro, Marcacao, Materia, Meta, Nota, Riscos, Sessao, Tarefa

# tabela no celular (frontend/src/app/local/banco.ts) → tabela daqui
TABELAS: dict[str, type[SQLModel]] = {
    "academia": Academia,
    "fotos": FotoDia,
    "livros": Livro,
    "filmes": Filme,
    "albuns": Album,
    "materias": Materia,
    "sessoes": Sessao,
    "tarefas": Tarefa,
    "compromissos": Compromisso,
    "itens": ItemChecklist,
    "notas": Nota,
    "metas": Meta,
    "riscos": Riscos,
}


def juntar_dados(db: Session) -> dict[str, list[dict]]:
    dados = {nome: [r.model_dump(mode="json") for r in db.exec(select(modelo)).all()] for nome, modelo in TABELAS.items()}
    # no celular, as marcações ficam dentro do item do checklist
    feitos: dict[int, list[str]] = {}
    for m in db.exec(select(Marcacao)):
        feitos.setdefault(m.item_id, []).append(m.data.isoformat())
    for item in dados["itens"]:
        item["feitos"] = sorted(feitos.get(item["id"], []))
    return dados


def exportar(db: Session, destino: Path) -> tuple[int, int]:
    """Grava o arquivo e devolve quantos registros e quantas fotos foram."""
    dados = juntar_dados(db)
    fotos = _imagens_de([{"imagem": r["foto"]} for r in dados["academia"] + dados["fotos"]])
    fotos |= set().union(*(_imagens_de(n["blocos"]) for n in dados["notas"]))
    fotos = {f for f in fotos if (pasta_imagens() / f).is_file()}
    conteudo = {"formato": "persona", "versao": 1, "quando": int(time.time() * 1000), "dados": dados}
    with zipfile.ZipFile(destino, "w") as z:
        z.writestr("persona.json", json.dumps(conteudo, ensure_ascii=False))
        for foto in sorted(fotos):
            z.write(pasta_imagens() / foto, f"fotos/{foto}")
    return sum(len(r) for r in dados.values()), len(fotos)


if __name__ == "__main__":
    arquivo = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / "Desktop" / f"persona-{date.today()}.zip"
    init_db()
    with Session(engine) as db:
        registros, fotos = exportar(db, arquivo)
    print(f"{arquivo}: {registros} registros e {fotos} fotos.")
