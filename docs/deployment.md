# CampusOS Deployment & Environment Guide

## Environments

Maintain strictly separate `.env` configurations and PostgreSQL databases for **local development**, **staging**, and **production**. Never run development seed scripts (`server/prisma/seed.js`) or destructive resets against production.

## Architecture Components

- **Frontend (`client/`)**: Build static assets with `npm run build --prefix client` (`client/dist/`) and host on Vercel, Netlify, or equivalent static CDN with HTTPS. Configure `VITE_API_BASE_URL` (for both REST requests and Socket.IO origin derivation) and optional `VITE_GOOGLE_CLIENT_ID`.
- **Backend (`server/`)**: Deploy `node src/server.js` (`npm start --prefix server`) to Render, Fly.io, or a managed Node 20+ host with WebSocket support for Socket.IO.
- **Database**: Managed PostgreSQL 16–18 with least-privilege database credentials, TLS enabled, and automated daily snapshots.
- **File Storage**: Current implementation provides the local disk storage adapter (`STORAGE_DRIVER=local`, stored under `UPLOAD_DIR`, magic-byte validated). Mount persistent encrypted storage on `UPLOAD_DIR` in single-node deployments, or implement a remote upload backend (Cloudinary / S3-compatible object storage) before deploying across stateless ephemeral containers.

## Production Environment Variables (`server/.env`)

- `NODE_ENV=production` (enforces non-placeholder `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` of at least 32 characters, plus `Secure` cookies).
- `CLIENT_ORIGIN=https://<your-frontend-domain>` (strictly allowlisted by CORS and Origin CSRF checks).
- `TRUST_PROXY=1` when deployed behind a reverse proxy/load balancer so `express-rate-limit` and request IP logging read forwarded client IPs safely.
- `COOKIE_SAME_SITE=none` only if frontend and API are hosted on different site domains over HTTPS; otherwise keep `COOKIE_SAME_SITE=lax` (default).
- `DATABASE_URL` pointing to the managed PostgreSQL database.
- `GOOGLE_CLIENT_ID` matching `VITE_GOOGLE_CLIENT_ID` when Google Institutional SSO is enabled.

## Production Release Checklist

1. Configure strong `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (`>= 32` random characters) outside source control.
2. Configure `CLIENT_ORIGIN`, `TRUST_PROXY`, `COOKIE_SAME_SITE`, and `VITE_API_BASE_URL` for the exact production HTTPS domains.
3. Configure Google Cloud OAuth Authorized Origins and Redirect URIs if Google Sign-In is enabled.
4. Take a pre-migration `pg_dump` backup (see `docs/recovery.md`), then run `npm run prisma:migrate:deploy --prefix server` inside a controlled release step.
5. On a brand-new production database, run `npm run prisma:bootstrap-rbac --prefix server` to initialize built-in roles and permissions without sample departments or demo users.
6. Verify `/api/v1/health` and `/api/v1/health/db` return HTTP `200`, inspect server logs, and run post-deploy smoke checks (login/onboarding gate, targeted announcement read, event registration).
