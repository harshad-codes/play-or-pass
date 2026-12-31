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
- Current UI: Ground listing page displaying approved grounds from `/api/grounds` with live status summaries, heading-there counts, search, and access-type filter chips; clicking a ground opens its detail view (in-app state, no routing library) showing ground info, separate condition/crowd live status with age/expiry/confidence, **Rain & drying** + **Usual busy pattern** insights, **Heading there**, **Nearby alternatives** ranking, **Boundary presets**, **Gully rules**, a status report form, and recent reports. Includes a Login/Register modal, an **Add ground** modal (`POST /api/grounds`, saved as `pending`), and an **Admin** moderation panel visible only when logged in as an admin (rule/report deletion is API-only this release).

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
- `GET /api/grounds` — Public. Returns approved grounds only by default, each including `liveSummary` and `headingSummary` (`{ count, nextArrivalAt, latestExpiresAt }`). Strips internal moderation fields (`submittedBy`, `reviewedBy`, `reviewedAt`, `rejectionReason`, `__v`). Sets `Cache-Control: no-store`.
  - Optional filters: `search`, `area`, `accessType` (`public`, `college`, `permission-needed`, `restricted`)
  - Optional nearby geospatial search: `lat`, `lng`, `radiusKm` (default radius: `5` km, max: `200` km)
- `GET /api/grounds/:id` — Public. Returns a single approved ground document by ID with `liveSummary`, `headingSummary`, `myHeadingIntent` (populated if a valid Bearer token is provided; `null` for guests or invalid/expired optional tokens so guest detail never breaks), `boundaries` (latest/last-used first, max 10, creator display name only), `lastUsedBoundary` (newest `lastUsedAt` or `null`), `rules` (newest first, max 20, creator display name only, `confirmations`/`disputes`), and `recentReports` (latest 10 reports, newest first, reporter display name only, expiry flags, and confirmation/dispute counts), or `404` if not found or not approved (`400` for invalid ID format). Sets `Cache-Control: no-store`.
- `POST /api/grounds` — **Requires `Authorization: Bearer <token>`.** Validates required fields (`name`, `area`, `accessType`, GeoJSON `location` with `[longitude, latitude]`) and creates a new ground with `status: "pending"` and `isDemo: false`.

### Heading-There Intent API
- `POST /api/grounds/:id/heading-intents` — **Requires `Authorization: Bearer <token>`.** Body `{ arrivalInMinutes }` where `arrivalInMinutes` must be one of `5`, `15`, `30`, `45`, `60`, `90`, `120`. Only approved grounds accept intents (`404` for missing, `pending`, or `rejected`). Upserts one active intent per user per ground (updating arrival/expiry instead of creating duplicates) and returns `201` (new) or `200` (updated active intent) with `{ intent, headingSummary }`.
- `DELETE /api/grounds/:id/heading-intents/me` — **Requires `Authorization: Bearer <token>`.** Cancels the authenticated user's active non-expired intent for the approved ground and returns `200 { cancelled: true, headingSummary }`, or `404` if no active intent exists.

#### Heading-There Rules & Privacy
- `expectedArrivalAt = now + arrivalInMinutes`
- `expiresAt = expectedArrivalAt + 30 minutes` (grace period)
- Active state is computed (`cancelledAt === null` and `expiresAt > now`) rather than stored as a stale `"expired"` enum. Expired and cancelled intents are never counted in `headingSummary`.
- Public `headingSummary` exposes only `{ count, nextArrivalAt, latestExpiresAt }` — no emails, user lists, or tokens.

### Live Status Reports & Confirmations API
- `POST /api/grounds/:id/reports` — **Requires `Authorization: Bearer <token>`.** Only approved grounds can accept reports (missing, `pending`, or `rejected` grounds return `404`). Validates:
  - `condition`: `playable`, `wet`, `waterlogged`, `lights-off`, `unsafe` (required)
  - `crowd`: `empty`, `few`, `busy`, `full` (required)
  - `note`: optional string, max `160` characters
  - Server sets `reportedBy` from the auth token, `conditionExpiresAt = now + 3 hours`, and `crowdExpiresAt = now + 45 minutes`.
  - Returns `201` with `{ report, liveSummary }`.
- `POST /api/reports/:id/confirmations` — **Requires `Authorization: Bearer <token>`.** Body `{ type: "confirm" | "dispute" }`. Validates the report exists and belongs to an approved ground (`404` otherwise). Blocks voting on your own report with `400` (`"You cannot confirm or dispute your own report."`). Upserts one vote per user per report (changing vote updates the existing record) and returns `{ reportId, type, confirmations, disputes, liveSummary }`.

#### Expiry Rules
- Condition status expires after **3 hours** (`180` minutes).
- Crowd status expires after **45 minutes**.
- Expired reports are never returned as live inside `liveSummary`; the latest non-expired condition and latest non-expired crowd values can come from different reports.
- `recentReports` exposes reporter display name only (never email, `passwordHash`, or token) and marks expired reports with `isConditionExpired`, `isCrowdExpired`, and `isExpired` flags.

#### Confidence Formula
Confidence (`"high"`, `"medium"`, or `"low"`) is computed deterministically for each active metric using its own report's age, expiry window (`180` min for condition, `45` min for crowd), and confirmation/dispute counts:
1. `netVotes = confirmations - disputes`. If `netVotes < 0`, confidence is always `"low"`.
2. Freshness points from `ratio = ageMinutes / windowMinutes`:
   - `ratio <= 1/3`: `+2` points
   - `ratio <= 2/3`: `+1` point
   - `ratio > 2/3`: `0` points
3. `score = freshnessPoints + netVotes`:
   - `score >= 3` → `"high"`
   - `score >= 1` → `"medium"`
   - otherwise → `"low"`

### Boundary Presets & Gully Rules API
All write endpoints require `Authorization: Bearer <token>` and only accept approved grounds (`404` for missing, `pending`, or `rejected`). Public responses expose user display names only (never email, `passwordHash`, or token).

- `POST /api/grounds/:id/boundaries` — Creates a boundary preset (`201 { boundary }`):
  - `name` (required string, max `60`)
  - `presetType`: `tennis-ball`, `leather-ball`, `small-sided`, `custom` (required)
  - `description` (optional string, max `300`)
  - `landmarks` (optional array of strings, max `8` items, each max `80` chars)
  - `polygonPoints` (optional array of `{ x, y }` normalized `0`–`100`; must be empty `0` points or `3`–`20` points). These are manually traced coordinates on a simple ground canvas (**not GPS/map coordinates and not to scale**).
- `POST /api/boundaries/:id/use` — Marks a boundary preset as used now (`lastUsedAt = now`, `lastUsedBy = current user`) and returns `200 { boundary }`. The preset with the newest `lastUsedAt` is surfaced as `lastUsedBoundary`.
- `POST /api/grounds/:id/rules` — Creates a local gully rule (`201 { rule }` with `confirmations: 0`, `disputes: 0`):
  - `category`: `boundary`, `dismissal`, `bowling`, `batting`, `fielding`, `equipment`, `other` (required)
  - `tag` (optional): `tree-is-four`, `wall-is-six`, `road-is-out`, `one-bounce-out`, `last-man-stands`, `common-player`, `no-lb`, `wide-rules`, `other`
  - `text` (required string, max `160`)
- `POST /api/rules/:id/votes` — Body `{ type: "confirm" | "dispute" }`. Upserts one vote per user per rule and returns `200 { rule }` with updated `confirmations` and `disputes`. Voting on your own rule returns `400` (`"You cannot confirm or dispute your own rule."`).

### Nearby Alternatives API
- `GET /api/grounds/:id/alternatives` — Public (`Cache-Control: no-store`). Ranks other approved grounds within `radiusKm` of the user's location (if `lat` & `lng` are provided) or the source ground.
  - Query params (all optional): `lat`, `lng` (must be provided together), `radiusKm` (default `10`, max `25`), `limit` (default `5`, max `10`). Invalid values return `400`; missing/`pending`/`rejected` source ground returns `404`.
  - Excludes the source ground and any `accessType: "restricted"` grounds. `permission-needed` grounds remain eligible but are penalized and warned.
  - Reuses batched `liveSummary` and `headingSummary` helpers (no N+1).
  - Returns `{ sourceGroundId, distanceFrom, radiusKm, count, alternatives }` where `distanceFrom` is `"you"` or `"this ground"`, sorted by `score` desc then `distanceKm` asc.

#### Ranking Formula (Base Score: `50`, clamped to `0–100`)
| Factor | Points |
| --- | --- |
| Condition | `playable` `+25`, `wet` `-10`, `waterlogged` `-35`, `lights-off` `-20`, `unsafe` `-45`, unknown `0` (adds warning `"Condition unknown"`) |
| Crowd | `empty` `+20`, `few` `+12`, `busy` `-12`, `full` `-30`, unknown `0` (adds warning `"Crowd unknown"`) |
| Heading intents | `-3` per active player heading there (capped at `-15`) |
| Distance | `-2` per km beyond `1` km (capped at `-20`) |
| Access type | `public` `+5`, `college` `0`, `permission-needed` `-10` (adds warning `"Permission needed"`) |
| Confidence | `high` `+5`, `medium` `0`, `low` `-5` (conservative across active metrics; `0` when both unknown) |

- **Unknown-status honesty:** Unknown/expired condition or crowd never receives a positive boost and is never presented as playable or free. The UI highlights `#1` as `"Best alternative now"` only when `score >= 60`.
- **Location privacy:** Optional browser geolocation coordinates are sent only on the alternatives query to compute distances and are never stored or sent elsewhere.

### Admin Moderation API
All `/api/admin/*` endpoints require `Authorization: Bearer <token>` AND `role === "admin"`. Guests receive `401`; signed-in players receive `403`.

- `GET /api/admin/summary` — Returns `{ pending, approved, rejected, totalRules, totalReports }`.
- `GET /api/admin/grounds?status=pending|approved|rejected|all` (default `pending`) — Returns grounds newest first with submitter display name only (no email) and a `duplicateWarning` object:
  - `{ possibleDuplicate: true, nearby: [{ id, name, distanceKm, status }] }` if another `pending` or `approved` ground is within `0.5` km or shares the same normalized name; otherwise `{ possibleDuplicate: false, nearby: [] }`.
  - Duplicate warnings help admins spot potential repeats before approving; they do not automatically merge or block grounds.
- `PATCH /api/admin/grounds/:id/review` — Body `{ action: "approve" | "reject", rejectionReason?, accessType? }`:
  - Only `pending` grounds can be reviewed; already reviewed grounds return `409`.
  - `approve` sets `status: "approved"`, records `reviewedBy`/`reviewedAt`, clears `rejectionReason`, and optionally updates `accessType`.
  - `reject` sets `status: "rejected"`, records `reviewedBy`/`reviewedAt`, and stores optional `rejectionReason` (max `200` chars).
- `PATCH /api/admin/grounds/:id/hide` — Hides an approved non-demo ground from the public listing (e.g., to clean up test submissions). Sets `status: "rejected"`, `rejectionReason` (optional, defaults to `"Hidden by admin"`, max `200`), and `reviewedBy`/`reviewedAt`. Pending/rejected grounds return `409`; demo grounds (`isDemo: true`) are protected and return `400`.
- `DELETE /api/admin/rules/:id` — Deletes an abusive rule and its `RuleVote` records (`{ deleted: true }`, API-only in this release).
- `DELETE /api/admin/reports/:id` — Deletes an abusive status report and its `Confirmation` records (`{ deleted: true }`, API-only in this release).

### Promote an Admin Locally
There is no public endpoint to grant admin access. Promote your own account locally using the placeholder command below:

```bash
npm --prefix backend run make:admin -- user@example.com
```

- Requires `MONGODB_URI` in `.env`. Never share or commit admin emails, passwords, tokens, or connection strings.
- The script prints only the promoted user's `name`, `email`, and `role` (never URIs, passwords, or tokens).

### Rain, Drying & Usual Busy Pattern API
- `GET /api/grounds/:id/insights` — Public (`Cache-Control: no-store`). Returns `{ groundId, weather, drying, busyPattern }` for approved grounds (`404` otherwise, `400` on invalid ID).
- **Weather source:** Uses the free **Open-Meteo** forecast API (no API key required) with a 5-second `AbortController` timeout and an in-memory 30-minute cache keyed by rounded coordinates (`lat.toFixed(2),lng.toFixed(2)`). If Open-Meteo is unreachable or fails, the endpoint still returns `200` with `weather: null` plus report-based drying/busy pattern data so the detail page never breaks.
- **Drying estimate rules (estimate only — not a guarantee):**
  - Combines recent rainfall (`rainLast24hMm`, `rainingNow`, `rainNext6hMm`, `maxRainProbabilityNext6h`), ground `surfaceType` (`concrete`/`turf` drain faster; `mud` holds water and dries slower), and the latest active condition report.
  - Active `waterlogged` report overrides to `waterlogged-risk`; active `wet` raises to at least `likely-wet` (or `waterlogged-risk` with heavy rain); active `playable` respects `likely-dry` unless raining or heavy upcoming rain is forecast.
  - If both weather data and active condition report are missing, returns `dryingLevel: "unknown"` with `estimatedDryBy: null`.
- **Usual busy pattern honesty:**
  - Uses `StatusReport` records from the last `28` days bucketed by `Asia/Kolkata` (IST) hour (`empty=0`, `few=1`, `busy=2`, `full=3`).
  - Confidence thresholds by total samples: `<5` = `low` (returns `"Not enough reports yet to show a usual pattern."` with no fabricated busiest/quietest hours), `5–14` = `medium`, `15+` = `high`.
  - `busiestHours` and `quietestHours` only include hours with `sampleCount >= 2`.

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
