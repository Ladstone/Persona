# Persona

Calendário pessoal da vida: em cada dia você registra academia, livros, filmes, estudo, lembretes (aniversários, entregas) e o checklist diário e semanal.
Os jogos do Brooklyn Nets e do Santa Cruz entram sozinhos no calendário.
As notas aceitam texto, fotos e desenhos (dá para rabiscar em cima de uma foto).
Instalável no celular e no desktop (PWA).

## Stack
- **Frontend:** Angular 22 (standalone + signals) com PWA (`@angular/pwa`) (`frontend/`)
- **Backend:** Python + FastAPI + SQLModel + SQLite (`backend/`)

## Rodando em desenvolvimento

Backend (porta 8000):
```bash
cd backend
py -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt
.venv\Scripts\python -m app.seed      # opcional: dados de exemplo (--forcar apaga e recria)
.venv\Scripts\uvicorn app.main:app --reload
```
- Banco SQLite em `backend/persona.db` (outro caminho: variável `PERSONA_DB`).
- Fotos das notas em `backend/uploads/` (outro caminho: variável `PERSONA_UPLOADS`). Para um backup completo, copie o banco e essa pasta.
- Documentação da API: http://localhost:8000/docs
- Testes: `.venv\Scripts\python -m pytest`

Frontend (porta 4200, faz proxy de `/api` para o backend via `proxy.conf.json`):
```bash
cd frontend
npm install
npx ng serve
```
Requer Node 24.15+ (ou 22.22+).

## Versão do celular (sem servidor)
O mesmo app, com os dados e as fotos guardados no próprio aparelho (IndexedDB). Em vez de ir para o backend,
os pedidos a `/api` são respondidos por `frontend/src/app/local/`.
```bash
cd frontend
npx ng serve --configuration celular --port 4300
```
- **Cópia automática:** uma por dia, ao abrir o app, só com os dados (cerca de 11 KB). Ficam as 7 últimas e uma por mês do último ano.
- **Fotos:** guardadas uma vez só; uma foto apagada ainda fica 30 dias no aparelho.
- **Cópia completa** (Mais > Backup): um `.zip` com `persona.json` e a pasta `fotos/`, que também abre em outro aparelho.

- **Buscas e jogos:** o próprio app pede às fontes. No Android, pela parte nativa (Capacitor); no navegador, pelo repasse do `ng serve` (`/externo` no `proxy.conf.json`).
  Uma vez por dia ele atualiza os jogos e procura as capas que faltaram.

Começa vazio: não usa os dados do backend.
Mudou uma rota em `backend/app/api.py`? Mude também em `local/servidor-local.ts`.

## Configuração (backend/.env)
Copie `backend/.env.example` para `backend/.env`:
- `TMDB_TOKEN`: ativa a busca de filmes (TMDB). Sem ele, o filme é digitado à mão.
  O pôster entra sozinho mesmo sem token: o backend procura na Wikipédia.
- `THESPORTSDB_KEY`: jogos do Santa Cruz. A chave gratuita (`123`) traz só parte dos jogos.

## Jogos automáticos
- Brooklyn Nets: ESPN (temporada completa, sem chave).
- Santa Cruz: ESPN (Copa do Brasil) + TheSportsDB (Pernambucano, Série C).
- Guardados no banco e atualizados uma vez por dia, em segundo plano (`GET /api/jogos?atualizar=true` força na hora).
