# CampusOS Deployment & Environment Guide

## Environments

Maintain strictly separate `.env` configurations and PostgreSQL databases for **local development**, **staging**, and **production**. Never run development seed scripts (`server/prisma/seed.js`) or destructive resets against production.

## Architecture Components

- **Frontend (`client/`)**: Build static assets with `npm run build --prefix client` (`client/dist/`) and host on Vercel, Netlify, or equivalent static CDN with HTTPS. Set `VITE_API_BASE_URL` and `VITE_GOOGLE_CLIENT_ID`.
- **Backend (`server/`)**: Deploy `node src/server.js` to Render, Fly.io, or a managed Node 20+ host with WebSocket support for Socket.IO.
- **Database**: Managed PostgreSQL 16–18 with least-privilege database credentials, TLS enabled, and automated daily snapshots.
- **File Storage**: Configure `STORAGE_DRIVER=cloudinary` with `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` (or persistent encrypted object storage) outside source control.

## Production Release Checklist

1. Configure strong `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (>= 32 random characters).
2. Configure `CLIENT_ORIGIN` to the exact HTTPS frontend origin for CORS and Origin CSRF checks.
3. Configure Google Cloud OAuth Authorized Origins and Redirect URIs for the production domain.
4. Run `npx prisma migrate deploy` inside a controlled release step after taking a pre-migration DB backup.
5. Verify `/api/v1/health` and `/api/v1/health/db` after deploy.
