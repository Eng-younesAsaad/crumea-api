# Production Deployment Guide — `crumea-api` & `crumea_shop`

Step-by-step runbook for promoting **CRUMÉA • Luxury Artisan Bakery** (`crumea-api` + `crumea_shop`) to production.

---

## 1. Pre-Launch Security: Rotate Neon Database Password

> [!CAUTION]
> Before going live, rotate the development Neon PostgreSQL password in the Neon Console (**Settings → Reset Password**) so credentials used during development or testing are invalidated.

After resetting the password, copy both updated connection strings from Neon:

- **Pooled connection (`DATABASE_URL`)** — hostname contains `-pooler`; used at runtime by `@prisma/adapter-pg`.
- **Direct connection (`DATABASE_URL_UNPOOLED`)** — hostname has **no** `-pooler`; used by Prisma Migrate (`prisma.config.ts`).

---

## 2. Deploy `crumea-api` (Render / Railway)

### Build & Start Configuration

| Setting             | Command                                 |
| ------------------- | --------------------------------------- |
| **Install Command** | `npm ci && npx prisma generate`         |
| **Build Command**   | `npm run build`                         |
| **Release Command** | `npx prisma migrate deploy`             |
| **Start Command**   | `npm run start` (`node dist/server.js`) |
| **Health Check**    | `GET /api/health`                       |

### Required Production Environment Variables

Generate a fresh 64-byte hex JWT secret locally:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Configure the following environment variables in Render / Railway:

| Variable                   | Production Value                                                                   |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `NODE_ENV`                 | `production`                                                                       |
| `PORT`                     | `4000` (or platform-injected `PORT`)                                               |
| `DATABASE_URL`             | `postgresql://...ep-xxxx-pooler.../neondb?sslmode=require&channel_binding=require` |
| `DATABASE_URL_UNPOOLED`    | `postgresql://...ep-xxxx.../neondb?sslmode=require&channel_binding=require`        |
| `CORS_ORIGIN`              | `https://crumea.vercel.app`                                                        |
| `COOKIE_SAME_SITE`         | `none` (required for cross-origin `HttpOnly` refresh cookies over HTTPS)           |
| `JWT_ACCESS_SECRET`        | `<fresh-64-byte-random-hex-secret>`                                                |
| `JWT_ACCESS_EXPIRES_IN`    | `15m`                                                                              |
| `JWT_REFRESH_EXPIRES_DAYS` | `7`                                                                                |
| `REDIS_URL` _(optional)_   | `rediss://default:<token>@<upstash-endpoint>:6379` (omit for no-op cache)          |

---

## 3. Smoke-Test Production `crumea-api` Before Touching Frontend

Once deployed, verify both health and catalog endpoints return `200 OK`:

```bash
curl -i https://<your-crumea-api-domain>/api/health
curl -i https://<your-crumea-api-domain>/api/products
```

Expected `/api/health` response:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "database": "connected",
    "uptime": 12.34,
    "timestamp": "2026-11-30T10:00:00.000Z"
  }
}
```

---

## 4. Cut Over `crumea_shop` on Vercel

1. In the **Vercel Dashboard → `crumea_shop` → Settings → Environment Variables**, set:
   - `API_URL=https://<your-crumea-api-domain>`
   - `NEXT_PUBLIC_API_URL=https://<your-crumea-api-domain>`
2. Verify the Vercel preview deployment for branch `feat/backend-integration` against the live backend (catalog browse, cart checkout, order confirmation, newsletter subscription).
3. Merge `feat/backend-integration` into `main` **only after** production `/api/health` and `/api/products` are verified green.
