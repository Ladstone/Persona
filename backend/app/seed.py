"""Preenche o banco com dados de exemplo, para ver o app funcionando.

Uso:  python -m app.seed          (só roda se o banco estiver vazio)
      python -m app.seed --forcar (apaga tudo e recria)
"""

import random
import sys
from datetime import date, timedelta

from sqlmodel import Session, SQLModel, select

from app.db import engine, init_db
from app.models import (
    Academia,
    Compromisso,
    Filme,
    ItemChecklist,
    Leitura,
    Livro,
    Marcacao,
    Materia,
    Meta,
    Nota,
    Sessao,
    Tarefa,
)

hoje = date.today()


def atras(n: int) -> date:
    return hoje - timedelta(days=n)


def semear(db: Session) -> None:
    r = random.Random(42)

    db.add_all(Academia(data=atras(i)) for i in range(1, 120) if i <= 4 or (i > 5 and r.random() < 0.5))

    livros = [
        Livro(titulo="Torto Arado", autor="Itamar Vieira Junior", status="lendo", pagina=182, paginas=264, capa="https://covers.openlibrary.org/b/isbn/9786580309313-M.jpg"),
        Livro(titulo="Hábitos Atômicos", autor="James Clear", status="lido", pagina=320, paginas=320, estrelas=4, comentario="Bom para montar o checklist.", capa="https://covers.openlibrary.org/b/isbn/9788550807560-M.jpg"),
        Livro(titulo="O Hobbit", autor="J. R. R. Tolkien", status="lido", pagina=336, paginas=336, estrelas=5, capa="https://covers.openlibrary.org/b/isbn/9788595084742-M.jpg"),
        Livro(titulo="Duna", autor="Frank Herbert", status="quero ler", paginas=680, capa="https://covers.openlibrary.org/b/isbn/9788576573135-M.jpg"),
    ]
    db.add_all(livros)
    db.flush()
    for i in range(40, 0, -1):
        if i <= 6 or r.random() < 0.6:
            db.add(Leitura(data=atras(i), livro_id=livros[1 if i > 25 else 0].id, paginas=r.randint(10, 40)))
    db.add(Leitura(data=atras(26), livro_id=livros[1].id, paginas=18, terminou=True))

    db.add_all([
        Filme(data=atras(3), titulo="Ainda Estou Aqui", ano=2024, estrelas=5, comentario="Fernanda Torres enorme."),
        Filme(data=atras(12), titulo="Duna: Parte Dois", ano=2024, estrelas=4, comentario="Som absurdo no cinema."),
        Filme(data=atras(30), titulo="Central do Brasil", ano=1998, estrelas=5),
        Filme(data=atras(41), titulo="Divertida Mente 2", ano=2024, estrelas=3, comentario="Gostei, mas o primeiro é melhor."),
    ])

    materias = ["Inglês", "Cálculo", "Programação"]
    db.add_all(Materia(nome=m) for m in materias)
    for i in range(60, 0, -1):
        if i <= 3 or r.random() < 0.55:
            db.add(Sessao(data=atras(i), materia=r.choice(materias), minutos=r.randint(2, 8) * 10, nota="Integrais por partes" if i == 1 else ""))
    db.add_all([
        Tarefa(materia="Cálculo", titulo="Lista 5: integrais"),
        Tarefa(materia="Programação", titulo="Terminar rotas do Persona"),
        Tarefa(materia="Inglês", titulo="Ouvir episódio do podcast", feito=True),
    ])

    db.add_all([
        Compromisso(data=hoje, hora="09:30", titulo="Dentista", local="Clínica Sorriso"),
        Compromisso(data=hoje, hora="14:00", titulo="Reunião do TCC", local="Online"),
        Compromisso(data=atras(-2), hora="19:00", titulo="Aniversário da Ana", local="Casa dela"),
        Compromisso(data=atras(-5), hora="08:00", titulo="Prova de cálculo", local="Sala 204"),
        Compromisso(data=atras(9), hora="10:00", titulo="Médico", local="Posto"),
    ])

    itens = [
        ItemChecklist(titulo="Beber 2 litros de água"),
        ItemChecklist(titulo="Dormir antes da meia-noite"),
        ItemChecklist(titulo="Tomar vitamina"),
        ItemChecklist(titulo="Pagar contas", frequencia="mensal"),
        ItemChecklist(titulo="Revisar metas do mês", frequencia="mensal"),
        ItemChecklist(titulo="Ligar para a vó", frequencia="mensal"),
    ]
    db.add_all(itens)
    db.flush()
    for item, chance in zip(itens[:3], (0.7, 0.5, 0.8)):
        db.add_all(Marcacao(item_id=item.id, data=atras(i)) for i in range(1, 120) if i <= 1 or r.random() < chance)
    db.add(Marcacao(item_id=itens[5].id, data=atras(2)))

    db.add_all([
        Nota(data=atras(1), titulo="Ideias para o Persona", conteudo="Exportar dados em CSV. Lembrete à noite para registrar o dia.", tags=["persona", "ideias"]),
        Nota(data=atras(6), titulo="Treino A", conteudo="Supino 4x10, remada 4x10, desenvolvimento 3x12, rosca 3x12.", tags=["academia"]),
        Nota(data=atras(9), titulo="Livros para pegar emprestado", conteudo="Duna, Fahrenheit 451, A Hora da Estrela.", tags=["livros"]),
    ])

    db.add_all([
        Meta(titulo=f"Ler 20 livros em {hoje.year}", atual=14, alvo=20),
        Meta(titulo="Juntar R$ 5.000", atual=3200, alvo=5000),
        Meta(titulo="Correr 100 km no semestre", atual=37, alvo=100),
    ])
    db.commit()


if __name__ == "__main__":
    if "--forcar" in sys.argv:
        SQLModel.metadata.drop_all(engine)
    init_db()
    with Session(engine) as db:
        if db.exec(select(Livro)).first() is not None:
            print("O banco já tem dados. Use --forcar para apagar e recriar.")
            sys.exit(0)
        semear(db)
    print("Dados de exemplo criados.")
