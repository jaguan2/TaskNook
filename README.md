# TaskNook

TaskNook is a cozy task tracker and focus timer inspired by Virtual Cottage.
Plan your work, run focus sessions, and decorate your own isometric room.

## Tech stack

- **Frontend:** React, Vite, and Tailwind CSS. Three.js renders 3D furniture, and SVG renders characters.
- **Backend:** Python, Flask, and SQLite, with SQLAlchemy and Alembic for database migrations.
- **Desktop:** pywebview, packaged for Windows with PyInstaller.

## Quick start

Use Python 3.12 and Node.js 20.19 or later in the 20.x series. From the repo root, open two terminals.

**Backend**

```sh
cd backend
python -m pip install -r requirements.txt
python app.py
```

**Frontend**

```sh
cd frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173).

### Run as a desktop app

Download [TaskNook.exe](https://github.com/jaguan2/TaskNook/releases/latest/download/TaskNook.exe) on Windows, or run `TaskNook.command` from the repo on macOS. For local builds and startup self-tests, see the [repository guide](.agents/README.md).

[Project documentation](docs/README.md) · [Screenshots](docs/screenshots/README.md)
