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
Requirements and architecture frozen. Implementation in progress.

## Documentation
- [Problem Statement](docs/problem-statement.md)
- [Requirements](docs/requirements.md)
- [Architecture](docs/architecture.md)
- [Roadmap](docs/roadmap.md)
