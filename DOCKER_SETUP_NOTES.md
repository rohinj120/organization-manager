# Docker Setup Notes — Job Platform

This documents everything done to (1) containerize the app locally with Docker Desktop and (2) wire up GitHub Actions CI/CD to build and push those images automatically.

## 1. Local Docker setup

Goal: run the whole stack (Postgres + FastAPI backend + React frontend) in containers on one machine with a single command.

### Files created

**`Dockerfile`** (project root) — builds the backend image:
```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 4000
CMD ["uvicorn", "app:combined_app", "--host", "0.0.0.0", "--port", "4000"]
```

**`.dockerignore`** (project root) — excludes venv, `__pycache__`, `.env`, `frontend/node_modules`, `.git`, etc. from the build context.

**`frontend/Dockerfile`** — multi-stage build: compiles the Vite/React app with Node, then serves the static output with nginx:
```dockerfile
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
```

**`frontend/.dockerignore`** — excludes `node_modules`, `dist`.

**`frontend/nginx.conf`** — serves the SPA and reverse-proxies API/socket traffic to the backend container:
```nginx
server {
    listen 80;
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri /index.html;
    }
    location /api/ {
        proxy_pass http://backend:4000/api/;
        proxy_set_header Host $host;
    }
    location /socket.io/ {
        proxy_pass http://backend:4000/socket.io/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }
}
```

**`docker-compose.yml`** (project root) — orchestrates all three containers:
```yaml
services:
  db:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: jobplatform
      POSTGRES_PASSWORD: jobplatform
      POSTGRES_DB: jobplatform
    volumes:
      - db_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  backend:
    build: .
    restart: unless-stopped
    environment:
      DATABASE_URL: postgresql://jobplatform:jobplatform@db:5432/jobplatform
      JWT_SECRET: ${JWT_SECRET:-change-me}
      PORT: 4000
    depends_on:
      - db
    ports:
      - "4000:4000"

  frontend:
    build: ./frontend
    restart: unless-stopped
    depends_on:
      - backend
    ports:
      - "5173:80"

volumes:
  db_data:
```

### Running it

```
docker compose up --build
```
Then open `http://localhost:5173`. Backend is reachable on `http://localhost:4000` directly, or via nginx's `/api/` and `/socket.io/` proxy paths from the frontend container.

### Bugs hit and fixed along the way

| Symptom | Cause | Fix |
|---|---|---|
| `services.backend.build must be a string` | `build:` line in `docker-compose.yml` had no value | Changed to `build: .` |
| `unable to get image ... dockerDesktopLinuxEngine` | Docker Desktop app wasn't running | Started Docker Desktop, waited for "Engine running" |
| `vite: not found` during frontend build | `frontend/Dockerfile` was missing `RUN npm install` and `COPY . .` before `npm run build` | Added both steps |
| `[MISSING_EXPORT] "UseNavigate" is not exported` | Typo in `App.jsx` import (`UseNavigate` alongside correct `useNavigate`) | Removed the bad import |
| `unknown directive "root/usr/share/nginx/html"` | Missing space in `nginx.conf`: `root/usr/share/nginx/html;` | Changed to `root /usr/share/nginx/html;` |

## 2. Linking Docker to GitHub (CI/CD)

Goal: every push to `main` automatically builds the backend and frontend Docker images on GitHub's servers and publishes them, without needing Docker Hub.

### Registry choice

Chose **GitHub Container Registry (GHCR)** over Docker Hub — no separate account/secrets needed, authenticates with GitHub's built-in `secrets.GITHUB_TOKEN`.

### File created

**`.github/workflows/docker-publish.yml`**:
```yaml
name: Build and Push Docker Images

on:
  push:
    branches: [ main ]

jobs:
  build-and-push:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write

    steps:
      - name: Checkout repo
        uses: actions/checkout@v4

      - name: Log in to GHCR
        uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Build and push backend image
        uses: docker/build-push-action@v6
        with:
          context: .
          file: ./Dockerfile
          push: true
          tags: ghcr.io/${{ github.repository_owner }}/job-platform-backend:latest

      - name: Build and push frontend image
        uses: docker/build-push-action@v6
        with:
          context: ./frontend
          file: ./frontend/Dockerfile
          push: true
          tags: ghcr.io/${{ github.repository_owner }}/job-platform-frontend:latest
```

Result: on every push to `main`, GitHub Actions builds both images and pushes them to:
- `ghcr.io/rohinj120/job-platform-backend:latest`
- `ghcr.io/rohinj120/job-platform-frontend:latest`

Visible under the GitHub profile's **Packages** tab.

### Bugs hit and fixed along the way

| Symptom | Cause | Fix |
|---|---|---|
| `Invalid workflow file ... Unrecognized named-value: 'secret'` | Typo: `secret.GITHUB_TOKEN` instead of `secrets.GITHUB_TOKEN` | Corrected to `secrets.GITHUB_TOKEN` |
| `Unable to resolve action actions/check, repository not found` | Typo: `actions/check@v4` instead of `actions/checkout@v4` | Corrected the action name |
| `failed to read dockerfile: open Dockerfile: no such file or directory` | `Dockerfile`, `docker-compose.yml`, and related files were created locally but never committed/pushed to GitHub (`git status` showed them as untracked `??`) | `git add` + commit + push all Docker-related files |
| `"/requirements.txt": not found` | Backend `Dockerfile` references lowercase `requirements.txt`, but the committed file was named `Requirements.txt` — Windows is case-insensitive so this went unnoticed locally, but GitHub's Linux runners are case-sensitive | Renamed file via `git mv` to lowercase `requirements.txt` |
| Frontend image build failed with the same `UseNavigate` missing-export error as before | The local fix to `App.jsx` had been made in the editor but never committed/pushed — GitHub was still building the old broken file | Committed and pushed the corrected `App.jsx` |

## 3. Separate, pre-existing `ci.yml` workflow

Not part of the Docker work originally, but it shares the codebase and hit the same underlying bugs, so it got fixed along the way:

- **Backend (Python) job** failed with `Could not open requirements file: Requirements.txt` — same case-sensitivity issue as above. Fixed by updating `ci.yml` to `pip install -r requirements.txt` (lowercase).
- **Backend (Python) job** then failed with `pytest: command not found` — `pytest` was never listed in `requirements.txt` or installed anywhere in the workflow. Fixed by adding `pip install pytest` as a step before running tests.
- **Frontend (Node) job** was failing on the same `UseNavigate` typo in `App.jsx`; fixed once that file's real fix was actually committed and pushed.

## End state

- `docker compose up --build` runs the full stack locally (Postgres + backend + frontend via nginx).
- Every push to `main` triggers two green GitHub Actions workflows:
  - **`docker-publish.yml`** — builds and pushes both Docker images to GHCR.
  - **`ci.yml`** — runs backend (pytest) and frontend (`npm run build`) checks.
- Root cause behind most of the failures: fixes were repeatedly made **locally** (in the editor) but not **committed and pushed**, so GitHub kept rebuilding against stale/broken code. Worth double-checking `git status` before assuming a fix is live on GitHub.
