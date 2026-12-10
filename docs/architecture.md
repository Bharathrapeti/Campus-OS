# CampusOS System Architecture

## Overview

CampusOS follows a **modular monolith** architecture:

- **Frontend (`client/`)**: React + Vite + Tailwind CSS SPA providing role-aware interfaces, forms, dashboards, QR check-in scanner, and real-time updates.
- **Backend (`server/`)**: Node.js + Express.js modular REST API (`/api/v1`) and Socket.IO gateway organized by domain modules (`auth`, `users`, `departments`, `announcements`, `events`, `clubs`, `lost-found`, `complaints`, `opportunities`, `notifications`, `achievements`, `analytics`).
- **Database (`PostgreSQL 18 + Prisma`)**: Relational store with explicit foreign keys, unique constraints, transactions, and append-only audit/status history tables (initialized in Phase 3).
- **Storage**: File storage abstraction supporting local disk in development and Cloudinary/object storage in production.

## Request Lifecycle

1. Browser sends HTTPS request to `/api/v1/...`
2. Security headers (`helmet`), CORS allowlist, JSON body limits, and rate limits execute.
3. Authentication middleware verifies session/JWT (Phase 4+).
4. Authorization middleware + service-layer scope checks enforce role + department/club/resource ownership.
5. Zod schemas validate body, query, and route parameters.
6. Domain services perform transactional PostgreSQL operations via Prisma.
7. Standardized JSON envelope (`{ success, data, meta }` or `{ success: false, error }`) is returned.
8. Socket.IO emits authorized real-time notifications where applicable (Phase 13).
