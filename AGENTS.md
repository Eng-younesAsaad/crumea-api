# AGENTS.md — `crumea-api` Project Memory

Backend API for **CRUMÉA • Luxury Artisan Bakery** (frontend repo: `crumea_shop`).
Every agent working in this repository MUST read and follow this file before changing code.

**Stack:** Node.js · Express 5 · strict TypeScript (ESM + NodeNext) · Zod 4 · Prisma 7 (`@prisma/adapter-pg`)
· PostgreSQL (Neon) · argon2.

---

## 1. Non-Negotiable Invariants

These apply to **all** hand-written TypeScript (`src/**`, `prisma/seed.ts`, `prisma.config.ts`). They are
enforced by `tsconfig.json` + `eslint.config.mjs`; never weaken either file to make code pass.

| Rule                             | Detail                                                                                                                                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Zero `any`**                   | No explicit `any`, and don't smuggle it in via untyped APIs. Use `unknown` + narrowing / Zod.                                                                                            |
| **Zero `as` assertions**         | No `x as T`, no `<T>x`. Narrow with type guards, `instanceof`, `in`, or Zod. (Avoid `as const` too — use explicit literal types.)                                                        |
| **Zero `!` non-null**            | No `x!`. Handle `undefined`/`null` explicitly.                                                                                                                                           |
| **Zod `safeParse` only**         | All external data (`process.env`, `req.body`, `req.query`, `req.params`, third-party responses) is validated with `schema.safeParse(...)`; use `result.data` only — never the raw input. |
| **ESM NodeNext imports**         | Relative imports MUST end in `.js` (e.g. `import { env } from '../config/env.config.js';`). Type-only imports use `import type`.                                                         |
| **`exactOptionalPropertyTypes`** | An optional prop `foo?: T` may be _absent_ but never `undefined`. Build objects conditionally instead of assigning `undefined`.                                                          |
| **Strict tsconfig**              | `strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax` stay ON.                                                                 |
| **Generated code is exempt**     | `src/generated/**` (Prisma client) is ignored by ESLint/Prettier. Never hand-edit it; regenerate with `npm run db:generate`.                                                             |

## 2. Architecture & Naming Protocol

- **Layered flow:** `routes -> controllers -> services`.
  - `*.routes.ts` — Express `Router`, wires middlewares (`validate(...)`) to controllers. No logic.
  - `*.controller.ts` — HTTP adapter: reads validated input from `res.locals`, calls the service, responds
    with `sendSuccess`. No Prisma calls.
  - `*.service.ts` — business logic + data access via the shared `prisma` from `src/lib/prisma.ts`. No `req`/`res`.
  - `*.types.ts` / `*.schemas.ts` — domain types and Zod schemas.
- **Feature folders:** `src/features/<domain>/<domain>.<role>.ts` (kebab-case files, e.g.
  `src/features/products/products.service.ts`).
- **Shared code:** `src/lib/` (api-error, api-response, prisma), `src/middlewares/` (`*.middleware.ts`),
  `src/config/` (`*.config.ts`).
- **Unified responses — always:**
  - Success → `sendSuccess(res, data, { statusCode?, meta? })` ⇒ `{ "success": true, "data": T, "meta"?: {...} }`
  - Errors → `throw` / `next(ApiError.badRequest | unauthorized | forbidden | notFound | conflict | internal | serviceUnavailable(...))`
    ⇒ `{ "success": false, "error": { "code", "message", "details"?: [{ "field", "message" }] } }`
  - Never call `res.json(...)` directly from features. Express 5 forwards rejected async handlers to the error
    middleware automatically — no try/catch wrappers needed.
- **Money** is stored and computed as integer **cents** (`priceCents`, `totalCents`, ...). Convert at the edges only.
- **Frontend contracts** (`crumea_shop` shapes) are documented in [`docs/frontend-contracts.md`](docs/frontend-contracts.md).

## 3. Quality Gates (required before finishing ANY task)

All must pass with **0 errors and 0 warnings**:

```bash
npm run typecheck
npm run lint
npm run format:check
npm run build
```

Schema changes additionally require `npm run db:migrate` (creates a migration) and `npm run db:generate`.

## 4. Phase Protocol

At the end of **EVERY** phase, append any new non-obvious error or pitfall encountered — and its fix — to
`## Lessons Learned & Pitfalls` below, so it is never repeated.

---

## Lessons Learned & Pitfalls

### Phase 1 — Foundation

- **Express 5 `req.query` is read-only** (getter). Never mutate or reassign it. Use
  `validate('body' | 'query' | 'params', schema)` from `src/middlewares/validate.middleware.ts`; it stores parsed
  data at `res.locals[source]`, and handlers type it via `Response<unknown, ValidatedLocals<'query', typeof schema>>`.
- **TypeScript 6 no longer auto-includes `@types/*`** — `tsconfig.json` must declare `"types": ["node"]`, otherwise
  `process`, `NodeJS.Signals`, etc. are unresolved.
- **Writing to `res.locals[source]` with a generic key fails** against `ValidatedLocals<S, T> & Locals` (TS2322).
  Fix: widen to the mapped type first (`const locals: ValidatedLocals<S, T> = res.locals; locals[source] = data;`).
- **Neon + Prisma need two URLs:** `DATABASE_URL` (pooled host containing `-pooler`) for the runtime
  `@prisma/adapter-pg` client, and `DATABASE_URL_UNPOOLED` (direct host, no `-pooler`) for Prisma Migrate via
  `prisma.config.ts`. Migrations through the PgBouncer pooler fail/hang (advisory locks, prepared statements).
- npm 11 blocks dependency install scripts not covered by `allowScripts` (e.g. esbuild). `tsx` still works; approve
  with `npm install-scripts approve <pkg>` if a package truly needs its postinstall.

### Phase 2 — Prisma, PostgreSQL (Neon) & Seed

- **Pin `prisma` CLI to match `@prisma/client`:** `npm install -D prisma` without a version constraint can resolve a pre-release (`8.0.0-rc.*`) while `@prisma/client` resolves `7.x`. Always align exact major/minor versions (`prisma@7.x` + `@prisma/client@7.x` + `@prisma/adapter-pg@7.x`).
- **Prisma 7 `prisma-client` generator requires explicit output & ESM extension:** Use `provider = "prisma-client"`, `output = "../src/generated/prisma"`, `moduleFormat = "esm"`, and `importFileExtension = "js"` so NodeNext imports resolve cleanly. Ignore `src/generated/` in `eslint.config.mjs` and `.prettierignore`.
- **Two TypeScript projects for root scripts:** Because `tsconfig.json` sets `"rootDir": "src"`, files outside `src/` (`prisma/seed.ts`, `prisma.config.ts`) are typechecked via `tsconfig.scripts.json` (`"typecheck": "tsc --noEmit && tsc -p tsconfig.scripts.json"`) and referenced in `eslint.config.mjs` `parserOptions.project`.
- **`pg-connection-string` SSL mode warning:** `pg` 8.x logs a deprecation notice when `sslmode=require` is used without `uselibpqcompat=true` or `sslmode=verify-full`. Keep connection URLs intact as provided or append `uselibpqcompat=true` when updating connection strings.

### Phase 3 — Auth, Refresh Token Rotation/Reuse Detection, RBAC & Rate Limiting

- **Augmenting Express `res.locals` without `namespace` or `as`:** Under `typescript-eslint` strict rules, `declare global { namespace Express { ... } }` in a `.ts` file trips `@typescript-eslint/no-namespace`. Instead, augment `declare module 'express-serve-static-core' { interface Locals { auth?: AuthContext; } }`, which merges directly into `Response['locals']` (`LocalsObj & Locals`) with zero `namespace` and zero `as`.
- **Disallowing privilege-escalation fields (`role`) on registration:** Use `.strict()` on `registerSchema` (`z.object({ ... }).strict()`) so any unrecognized field (such as `role: "ADMIN"`) is rejected at the validation boundary with `400 VALIDATION_ERROR`.
- **Clearing invalid/reused refresh cookies on `401`:** When `POST /api/auth/refresh` throws an error (expired, revoked, or reuse detected), call `clearRefreshCookie(res)` before rethrowing so the client does not keep sending a poisoned `HttpOnly` cookie.

### Phase 4 — Catalog (`categories` & `products`) & Admin CRUD

- **Do not apply `.default(...)` inside schemas reused via `.partial()` for `PATCH`:** Calling `.partial()` on a Zod object schema containing `inStock: z.boolean().default(true)` causes omitted `inStock` fields in `PATCH` payloads to resolve to `true`, silently overwriting existing `false` values. Define shared base fields without defaults and attach `.default(true)` only on `createProductSchema` (keep `inStock: z.boolean()` optional on `updateProductSchema`).
- **Generic `meta` type in `sendSuccess<T, M>`:** TypeScript `interface` types (such as `interface PaginationMeta`) do not have an implicit index signature and are not assignable to `Record<string, unknown>`. Keep `SuccessResponse<T, M = ResponseMeta>` and `sendSuccess<T, M = ResponseMeta>` generic over `M` so strongly-typed pagination metadata interfaces pass without `as`.
- **Composing multiple `validate(...)` middlewares on a single route:** Intersect `ValidatedLocals` in the controller response type (`Response<unknown, ValidatedLocals<'params', typeof idParamSchema> & ValidatedLocals<'body', typeof updateSchema>>`), giving full type inference for both `res.locals.params` and `res.locals.body`.

### Phase 5 — Transactional Orders, Server-Authoritative Checkout & Newsletter

- **Static sub-routes (`/me`) MUST be registered before parametric routes (`/:id`):** In `orders.routes.ts`, `GET /me` must precede `GET /:id`; otherwise Express matches `/api/orders/me` against `/:id` and rejects `"me"` with `400 VALIDATION_ERROR` on UUID validation.
- **Exhaustive `switch` enum mappers instead of `as` casts:** Map frontend lowercase literals (`'standard' | 'express'`, `'card' | 'cod'`) to Prisma enums (`DeliveryMethod`, `PaymentMethod`) and back via exhaustive `switch` statements so TypeScript verifies completeness without type assertions.
- **Order item snapshots & duplicate `productId` merging:** Merge duplicate `productId` entries before querying products, enforce the per-product quantity cap (`<= 50`) on the merged total, and snapshot `productName`, `productImage`, and `unitPriceCents` inside `prisma.$transaction` so later catalog edits never alter historical orders.

### Phase 7 — Redis Cache, Automated Tests (Vitest + Supertest), Docker & CI

- **Fail-open optional Redis cache (`src/lib/cache.ts`):** When `REDIS_URL` is unset, export pure no-op cache functions without instantiating `ioredis`. When `REDIS_URL` is set, validate cached JSON with Zod `safeParse` (never `JSON.parse(raw) as T`) and wrap every Redis operation in `try/catch` so cache outages degrade gracefully to PostgreSQL queries.
- **Catalog cache cross-invalidation:** Creating, updating, or deleting a category or product must invalidate both `crumea:categories:` and `crumea:products:` prefixes because product responses embed category names/slugs and category responses embed `_count.products`.
- **Sequential integration tests against shared Neon DB:** Set `fileParallelism: false` in `vitest.config.ts` and skip `express-rate-limit` when `env.NODE_ENV === 'test'` so integration suites do not race on shared tables or trip `429 TOO_MANY_REQUESTS`.
