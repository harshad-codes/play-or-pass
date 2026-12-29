# Architecture

## Stack
- Frontend: React + Tailwind CSS, mobile-first
- Backend: Node.js + Express REST API
- Database: MongoDB Atlas with geospatial index for nearby grounds
- Authentication: JWT with player/admin roles
- Images: cloud image storage
- Weather: external weather API with caching
- Deployment: Vercel frontend, Render backend, MongoDB Atlas database

## Core Data Entities
- Users
- Grounds
- BoundaryPresets
- GroundRules
- StatusReports
- Confirmations
- HeadingIntents
- ModerationActions

## Design Principles
- Never present stale reports as live; always show verified age and confidence.
- Every ground must show access type to avoid encouraging use of restricted land.
- Demo/sample data must be clearly labelled.
- No secrets, passwords or API keys are committed to GitHub.
