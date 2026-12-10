# CampusOS — Smart College Campus Management Platform

CampusOS is a centralized, role-aware digital campus ecosystem connecting students, faculty members, club coordinators, department administrators, and college administrators through one web application.

## Technology Stack

- **Frontend**: React, Vite, Tailwind CSS
- **Backend**: Node.js, Express.js, Socket.IO (to be wired in Phase 13), Zod
- **Database**: PostgreSQL + Prisma ORM (Phase 3)
- **Testing**: Vitest, Supertest, Testing Library

## Repository Structure

```text
collegeOS/
├── client/          # React + Vite frontend
├── server/          # Express modular monolith backend
├── docs/            # Architecture, ERD, API, security & ops documentation
└── package.json     # Root convenience scripts
```

## Local Development Setup

### Prerequisites

- Node.js v20+ (verified on v24.21.0)
- npm 10+
- PostgreSQL 18 (used starting Phase 3)

### 1. Install dependencies

```bash
npm install
npm install --prefix server
npm install --prefix client
```

### 2. Configure environment variables

Copy the example environment files and adjust values for your local machine:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

### 3. Run in development mode

Run both backend and frontend concurrently:

```bash
npm run dev
```

Or individually:

```bash
npm run dev:server   # Starts Express API on http://localhost:5000
npm run dev:client   # Starts Vite dev server on http://localhost:5173
```

### 4. Verify health check, lint, tests, and build

```bash
npm run lint
npm test
npm run build
```

## Current Phase Status

- **Phase 1**: Requirements, architecture, ER diagram, role-permission matrix, and API contract — **Completed**
- **Phase 2**: Repository & project initialization (Express server + React/Vite shell + health check + tooling) — **In Progress**
