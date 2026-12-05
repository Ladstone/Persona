# Persona

Checklist pessoal da vida: hábitos diários e mensais, agenda, academia, livros, filmes, estudos e anotações.
Instalável no celular e no desktop (PWA).

## Stack
- **Frontend:** Vue 3 + Vite + Pinia + Vue Router + vite-plugin-pwa (`frontend/`)
- **Backend:** Python + FastAPI + SQLModel + SQLite (`backend/`)

## Rodando em desenvolvimento

Backend (porta 8000):
```bash
cd backend
py -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\uvicorn app.main:app --reload
```

Frontend (porta 5173, faz proxy de `/api` para o backend):
```bash
cd frontend
npm install
npm run dev
```
