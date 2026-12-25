# omni-app Core Rules (SvelteKit 3 BFF)

Do NOT read `PRD.md` automatically. Only open a specific section when the prompt explicitly asks for it.

## 1. Stack & Baseline

- Bun (runtime & package manager), SvelteKit 3 (`>= 3.4.1`, target `3.5.3`), Vite 8, TypeScript 6 (`strict: true`), Tailwind CSS 4 (`@tailwindcss/vite`).
- Framework config lives solely in `vite.config.ts` and `src/app.css` (no `svelte.config.js`, no `tailwind.config.ts`).
- Before Docker deploy: replace `@sveltejs/adapter-auto` with `@sveltejs/adapter-node` or `@sveltejs/adapter-bun`.
- Zero `experimental` flags in `vite.config.ts`, zero `*.remote.ts` (Remote Functions).
- Zero `any` and zero `eslint-disable` across all `.ts` and `.svelte` files.
- UI: `shadcn-svelte` (`sidebar-07`, `bits-ui`), `@lucide/svelte` only (never `lucide-svelte`), `mode-watcher`, Svelte 5 Runes (`$state`, `$derived`, `$props`).

## 2. MANDATORY BFF Architecture (Browser -> SvelteKit Server -> `b-app`)

`b-app` (Hono/Bun + Prisma + PostgreSQL) runs on an internal Docker network with NO public IP/port.
**Browser code (`.svelte`, `+page.svelte`, `+page.ts`, `src/lib/api/*`) MUST NEVER call `fetch('/api/v1/...')`, read `B_APP_URL`/`BACKEND_URL`, or hit `b-app` directly.**

Always pick the exact mechanism below:
| UI Need | Required SvelteKit Mechanism |
| :--- | :--- |
| Initial SSR render, URL filter/sort/pagination, layout master data | `+layout.server.ts` / `+page.server.ts` (`load`) -> service |
| CRUD forms, row actions, switch toggles, `Accept`/`Reject`, `Save Permissions`, `Reset Password`, `/pos/setting`, `/cashier` checkout, `/ecommerce/integration` (`authorize`/`sync`/`disconnect`), webhook test ping | `+page.server.ts` (`export const actions`) + validator in `src/lib/server/validation/*-form.ts` |
| Dynamic/debounced JSON fetch, file upload, logout, streams/exports | `src/routes/api/**/+server.ts` (`Response.json` / `Response`) + thin wrapper in `src/lib/api/*` |

## 3. Server-Side BFF Rules

- **Single service gateway:** every `load`, `actions`, and `routes/api/**/+server.ts` MUST call `#lib/server/services/<domain>.service.ts`.
- **Per-request factory (no singletons):** services MUST use `bAppRequest<T>(event, path, init)` from `src/lib/server/hono-client.ts` (throws `BAppError`). NEVER store auth tokens in module-level globals.
- **Raw `Set-Cookie` exception ONLY:** `hooks.server.ts` and `auth.service.ts` (`/auth/login`, `/auth/logout`, `/auth/refresh`) call `event.fetch` directly against `b-app` so they can extract/rotate `refresh_token` from the raw `Set-Cookie` header.
- **Single env source (no `env.ts`):** read `B_APP_URL` from `$app/env/private` (`BACKEND_URL` in `hooks.server.ts` unifies to `B_APP_URL`).
- **Centralized validation:** NEVER define `isRecord`, `parseJson`, `toTrimmedString`, `toFiniteNumber`, `isUuid`, `toPositiveInteger`, `parseBoolean`, or `readNonEmptyFormString` inline in `+page.server.ts`. Import from `src/lib/server/validation/helpers.ts` and domain `*-form.ts`.
- **Error handling:**
  - Form Actions: return `fail(status, { action, message })`.
  - `+server.ts`: return `Response.json({ success: false, message, errors }, { status })` (never deprecated `json()`).
  - `401` after refresh fails: call `redirect(303, '/sign-in')` **OUTSIDE** generic `try/catch`.
  - `App.Error` in `src/app.d.ts` MUST include `status`.

## 4. Auth, Cookies & Webhook Boundaries

- `/startup` (`startup/+page.server.ts` -> `registerSuperAdmin` + auto-login) and `/sign-in` (`sign-in/+page.server.ts` -> `loginAndSetCookies`) MUST persist via PostgreSQL `b-app` and verify in `hooks.server.ts`. NEVER store init flags or credentials in `localStorage`.
- `access_token` (15m) comes from JSON `data.accessToken`; `refresh_token` (7d / 30d with Remember Me) comes from raw `Set-Cookie` and is saved via `src/lib/server/cookies.ts` as `HttpOnly`, `SameSite=Lax`, `Secure` (production).
- Logout runs via `POST /api/auth/logout` (best-effort backend logout + clear both cookies), clear legacy `localStorage` keys, then `refreshAll()` + `goto('/sign-in')`.
- Active user comes from `page.data.user` via `getSessionUserDisplayName()` (`#lib/contracts/auth.ts`).
- Disable/remove **Quick Demo Logins** in production builds.
- Webhook (`/ecommerce/setting`): Callback URL routes directly to `b-app` via exact-match Nginx location (preserving `rawBody` for HMAC-SHA256 `${url}|${rawBody}`). Always mask Secret Key in UI; trigger test ping via Form Action.
- Production CSRF/CSP in `vite.config.ts`: rely on built-in CSRF with `paths.origin` (or trusted `PROTOCOL_HEADER`/`HOST_HEADER` proxy headers) and `csp` with `mode: 'auto'` (no `'unsafe-inline'` in `script-src`, never mix `'unsafe-inline'` with nonce).

## 5. Existing Module Map (Reuse — Do NOT Invent Parallel Layers)

- **Services (`src/lib/server/services/*.service.ts`):** `auth`, `master`, `user`, `rbac`, `catalog`, `inventory`, `stock-opname`, `pos`, `integration`.
- **Validators (`src/lib/server/validation/`):** `helpers.ts`, `auth-form.ts`, `product-form.ts`, `category-form.ts`, `brand-form.ts`, `warehouse-form.ts`, `stock-transfer-form.ts`, `stock-opname-form.ts`, `integration-form.ts`, `pos-setting-form.ts`, `cashier-form.ts`, `user-manage-form.ts`, `user-role-form.ts`, `user-access-form.ts`.
- **Contracts (`src/lib/contracts/`):** `api.ts`, `auth.ts`, `catalog.ts`, `inventory.ts`, `pos.ts`, `rbac.ts`, `user.ts`.
- **Browser API wrappers (`src/lib/api/`):** `http.ts` (`requestJson<T>()`, `ApiClientError`), `inventory.ts`, `pos.ts`, `user.ts`.
- **Allowed BFF endpoints (`src/routes/api/`):** `auth/logout`, `users`, `pos-transactions` (`+server.ts`, `catalog`, `[id]`), `inventory/opnames/candidates`, `inventory/stock/batches`, `inventory/transfers/products`, `upload/image` (+ future CSV/XLSX/PDF exports).
- **Golden reference to copy:** `src/lib/server/services/user.service.ts` -> `src/lib/server/validation/user-manage-form.ts` -> `src/routes/api/users/+server.ts` -> `src/lib/api/user.ts`.

## 6. Forbidden Paths, Mock Boundary & SvelteKit 3 Imports

- **Forbidden / retired:** `src/lib/server/env.ts`, `src/lib/constants/`, `src/lib/stores/` (`auth.svelte.ts`), `src/lib/types/api.ts`, `src/routes/api/[...path]/+server.ts` (catch-all proxy), `src/lib/data/`.
- `src/lib/mocks/` (`ecommerce.ts`, `nested-categories.ts`, `performance-data.ts`): temporary fixtures ONLY — zero business logic, formatters, or search helpers.
- `src/lib/state/`: wrap `$state()` inside a `class` distributed via `setContext`/`getContext` (SSR-safe).
- Use `#lib/*` imports with explicit file extensions; import `ActionResult`/`SubmitFunction` from `$app/forms` (not `@sveltejs/kit`); import hook types from `@sveltejs/kit/hooks`; use `refreshAll` (not `invalidateAll`).

## 7. Verification Before Finishing

- Run `bun run check` (`0 errors`) and `bun run build` after structural/config/route changes.
- Ensure zero `fetch('/api/v1/` in `.svelte` files, zero `any`, zero `eslint-disable`, zero inline validators in `+page.server.ts`, and zero `src/lib/data/` references.
