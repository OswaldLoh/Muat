# Desktop app and privacy design (branch `app-ver1.0`)

Status: proposal. No application code implements this yet.

## Goals

1. Fix editor lag when a project holds many generated items.
2. Ship as a desktop app (Tauri 2 with a Node sidecar).
3. Keep user data on the device by default, with real per-user accounts and private share links.

## What the code does today (verified by reading)

| Concern | Today | Source |
|---|---|---|
| Accounts | One hard-coded demo account. Session cookie value is a constant (`demo-aina`), so it can be forged. All users share all projects. | `src/infrastructure/auth/demo-account.ts`, `src/proxy.ts` |
| Project storage | Supabase Postgres, or `.data/` JSON files when unconfigured. Ports have no owner parameter. | `src/application/ports/project-repository.ts` |
| File storage | Supabase buckets `uploads` and `models` are **public**; anyone with a URL can read a photo or model. | `supabase/migrations/0001_init.sql` |
| Share links | `shareProject(project, ids.next(), now)` stores a random UUID in `shareToken`. It never expires and cannot be revoked. | `src/application/use-cases/projects.ts` |
| Third parties | Furniture photos go to Hi3D (generation) and Anthropic (listing extraction). No consent step. | `src/infrastructure/hi3d/`, `src/infrastructure/llm/` |

## Phase 2: desktop shell

- Tauri 2 window hosting the existing Next.js UI.
- Next.js runs as a **standalone build** inside a Node sidecar bound to `127.0.0.1` on a random port, with a per-launch secret header so other local processes cannot call the API. Static export is not possible: the API routes need a server, and `cacheComponents` is enabled.
- Open question: sidecar size (bundled Node runtime, roughly 40 to 80 MB) against a later rewrite of the API in Rust.
- Prerequisites on the build machine: Rust toolchain, Visual Studio C++ Build Tools, WebView2.

## Phase 3: privacy

### 3a. Local storage adapters (no port changes)

New adapters behind the existing ports, selected in `container.ts`:

- `SqliteProjectRepository` and `SqliteGenerationJobRepository`, one database file in the OS app-data directory.
- `AppDataFileStorage` writing `uploads/` and `models/` under the same directory. `read(url)` keeps the current rule: reject any URL it did not issue.
- Supabase adapters stay available as an opt-in "sync" mode.

### 3b. Per-user accounts

- Add `ownerId` to `Project`, and an owner argument to every `ProjectRepository` method. This is a port change and touches the use cases and their tests.
- Local accounts: password hashed with Argon2id, random session token stored hashed, `HttpOnly` cookie. The sidecar secret from Phase 2 stays separate from the user session.
- Remove `demo-account.ts` and the demo credentials from source.
- Open question: purely local accounts, or a hosted identity provider (needed if projects sync across devices).

### 3c. Share links

- Add `shareExpiresAt` and a revoke action. Store only a **hash** of the token.
- Default expiry 7 days, owner can extend or revoke.
- A desktop app has no public URL. Sharing therefore needs either a small hosted relay that holds an encrypted snapshot, or export to a file. Open question for the owner; the relay is the only option that keeps "send a link to a seller".

### 3d. Third-party disclosure

- Before the first Hi3D or Anthropic call, show which photo leaves the device and to whom. Remember the choice per service.
- `GET /api/status` already reports configured backends; add a `consent` field the UI can read.
- Strip EXIF (including GPS) from every photo before upload.
- Optional later: on-device size reading to avoid sending listing screenshots to Anthropic.

## Phase 1: lag fixes

| Step | Change | State |
|---|---|---|
| 1a | Triangle cap 120k to 30k, textures resized to 1024px | Done, test added |
| 1b | Memoize `FurnitureItem`, per-item selectors, `frameloop="demand"`, send only changed items on save | Not started |

Existing models already stored keep their old size. Re-normalizing them is a separate decision.

## Decisions needed

1. Accounts: local only, or hosted identity?
2. Share links: hosted relay, or file export?
3. Sidecar bundle size acceptable?
4. Cap tuning: 30k triangles and 1024px are starting values, to be confirmed against real Hi3D output.
