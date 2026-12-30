# PlayOrPass

Find a local ground. Check if it is playable and free. Know the boundary and local rules before you travel.

PlayOrPass is a full-stack web application for local cricket players who depend on free public and college grounds in Chennai. It helps players discover informal grounds, check live playable and crowd status, see heading-there intent, and know boundary presets and gully rules before travelling.

## Problem
Local cricket players often waste trips because informal grounds are hard to discover, may be waterlogged or already occupied, and their boundary and local rules are known only to locals. Existing sports applications mainly focus on booking paid venues, finding players, or scoring matches.

## MVP Features
- Discover local grounds by area, search and map
- Add grounds with location, photos, surface/pitch type and access type
- Live playable status and crowd status with expiry and confidence
- One-tap check-in, confirm/dispute and heading-there intent
- Boundary presets, last-used boundary, manual boundary tracing and landmarks
- Ground-specific gully rules confirmed by local players
- Nearby alternatives ranked by playable, free and distance
- Rain/drying intelligence and usual busy pattern
- Admin moderation and duplicate handling

## Tech Stack
- Frontend: React + Tailwind CSS
- Backend: Node.js + Express REST API
- Database: MongoDB Atlas
- Authentication: JWT with player/admin roles
- Deployment: Vercel, Render and MongoDB Atlas

## Project Status
Requirements and architecture frozen. Initial project scaffold in place.

## Local Setup

### Prerequisites
- Node.js (LTS recommended; tested with Node 24+)
- npm

### Environment Variables
Copy `.env.example` to `.env` at the repository root and fill in values when connecting services (never commit `.env`):

```bash
cp .env.example .env
```

Variables defined in `.env.example`:
- `PORT` — Backend API port (default: `5000`)
- `MONGODB_URI` — MongoDB Atlas connection string (required when database features are added)
- `JWT_SECRET` — Secret key for signing JWT tokens (required when auth is added)
- `CLIENT_URL` — Allowed frontend origin for CORS (default: `http://localhost:5173`)
- `WEATHER_API_KEY` — External weather API key (used later for rain/drying features)
- `CLOUD_IMAGE_URL` — Cloud image storage base URL/config (used later for ground photos)

The backend reads `.env` from the repository root first and falls back to `backend/.env` if present.

### Install Dependencies
Install root, frontend, and backend packages:

```bash
npm run install:all
```

Or install each separately:

```bash
# Root tooling (concurrently)
npm install

# Frontend (Vite + React + Tailwind CSS)
cd frontend
npm install

# Backend (Express + ES modules)
cd ../backend
npm install
```

### Run Both Together (from repository root)
```bash
npm run dev
```

You can also run each app from the root with:
- `npm run dev:frontend`
- `npm run dev:backend`

### Frontend Install & Run
```bash
cd frontend
npm install
npm run dev
```
- Dev server: `http://localhost:5173` (proxies `/api` requests to `http://localhost:5000`)
- Production build: `npm run build`
- Current UI: Ground listing page displaying approved grounds from `/api/grounds` with search and access-type filter chips (`Live status: Not reported yet` until live reports are implemented), a Login/Register modal that authenticates via `/api/auth/login` and `/api/auth/register` and validates sessions via `/api/auth/me`, and an **Add ground** modal (requires login; submits to `POST /api/grounds` as `pending` admin review). Start the backend first to load grounds, sign in, or submit grounds.

### Backend Install & Run
```bash
cd backend
npm install
npm run dev
```
- Dev server: `http://localhost:5000` (uses `node --watch src/index.js`)
- Start without watch: `npm start`
- Health check: `GET http://localhost:5000/api/health` → `{ "status": "ok", "service": "PlayOrPass API" }`

### Seed Demo Grounds
With `MONGODB_URI` configured in `.env`, seed 3 clearly labelled Chennai demo grounds (`isDemo: true`, `status: "approved"`, no live status data):

```bash
cd backend
npm run seed:grounds
```

### Auth API Endpoints
- `POST /api/auth/register` — Registers a new user (`name`, `email`, `password` min 8 chars). Forces `role: "player"`, rejects duplicate email with `409`, and returns `201` with `{ token, user }` (never includes `passwordHash`).
- `POST /api/auth/login` — Authenticates with `email` and `password`. Returns generic `401` on invalid credentials, or `200` with `{ token, user }`.
- `GET /api/auth/me` — Requires `Authorization: Bearer <token>`. Returns `200` with the current safe user object.

### Ground API Endpoints
- `GET /api/grounds` — Public. Returns approved grounds only by default.
  - Optional filters: `search`, `area`, `accessType` (`public`, `college`, `permission-needed`, `restricted`)
  - Optional nearby geospatial search: `lat`, `lng`, `radiusKm` (default radius: `5` km, max: `200` km)
- `GET /api/grounds/:id` — Public. Returns a single approved ground document by ID, or `404` if not found or not approved (`400` for invalid ID format).
- `POST /api/grounds` — **Requires `Authorization: Bearer <token>`.** Validates required fields (`name`, `area`, `accessType`, GeoJSON `location` with `[longitude, latitude]`) and creates a new ground with `status: "pending"` and `isDemo: false`.

## Deployment

### Recommended Deployment Order
1. Deploy the **backend** on Render (with MongoDB Atlas configured).
2. Copy the deployed Render backend URL (for example, `https://playorpass-api.onrender.com`).
3. Set `VITE_API_URL` in **Vercel** to that Render backend URL.
4. Deploy the **frontend** on Vercel.
5. Copy the deployed Vercel frontend URL, set `CLIENT_URL` in **Render** to that Vercel URL, and redeploy the backend so CORS allows the production frontend.

### Database: MongoDB Atlas
- Create a MongoDB Atlas cluster and database user with a strong password (never commit any connection URI or password).
- In Atlas **Network Access**, allow connections from Render. For a student deployment on Render free tier (which does not use a fixed outbound IP), this may require allowing `0.0.0.0/0` paired with a strong database password.

### Backend: Render
A root [`render.yaml`](render.yaml) is included for Render Blueprint setup, or configure the Web Service manually:
- **Root Directory:** `backend`
- **Build Command:** `npm install`
- **Start Command:** `npm start` (`node src/index.js`)
- **Health Check Path:** `/api/health`
- **Environment Variables:**
  - `MONGODB_URI` — MongoDB Atlas connection string
  - `JWT_SECRET` — Strong random signing secret for JWTs
  - `CLIENT_URL` — Deployed Vercel frontend URL (supports comma-separated origins; `http://localhost:5173` is allowed automatically for local development)
  - `PORT` is set automatically by Render (local fallback is `5000`)

### Frontend: Vercel
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:**
  - `VITE_API_URL` — Deployed Render backend URL (e.g., `https://<your-render-service>.onrender.com`). Trailing slashes and an optional trailing `/api` are handled automatically. If unset locally, the frontend uses `/api` via the Vite dev proxy.
- See `frontend/.env.example` for the blank `VITE_API_URL=` placeholder.

## Documentation
- [Problem Statement](docs/problem-statement.md)
- [Requirements](docs/requirements.md)
- [Architecture](docs/architecture.md)
- [Roadmap](docs/roadmap.md)
