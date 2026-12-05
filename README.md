# Muat

Furniture fit-planning app: build or scan your room, turn furniture photos into true-size 3D
models with Hi3D, and check that everything fits before you buy.

## Getting started

```bash
npm install
cp .env.example .env.local   # optional: Supabase, Hi3D and LLM keys
npm run dev
```

Without Supabase keys the app stores projects, files and your furniture library under `.data/`
(development only). Otherwise create the database tables and storage buckets by running every file in
`supabase/migrations/`, in order, in the Supabase SQL editor (or `supabase db push`). CI applies new ones
on each push to `main`. Give each new migration the next unused number: the CLI tracks migrations by number only.

Tables: `projects` (rooms and houses, `kind` tells them apart; walls, openings and room outlines in `plan`),
`furniture_items` (the furniture library: true size, 3D model, photo, seller), `project_furniture` (an item
placed in a project, with that project's own name, size and price) and `generation_jobs` (Hi3D jobs).
Saves go through the `save_project()` function in one transaction.

| Script | What it does |
|---|---|
| `npm run dev` | Dev server on http://localhost:3000 |
| `npm test` | Domain and use-case tests (Vitest) |
| `npm run lint` | ESLint, including the layer-boundary rules |
| `npm run typecheck` | Generates Next route types, then TypeScript |
| `npm run build` | Production build |
| `npm run electron:start` | Build, then open the desktop app |
| `npm run electron:dev` | Desktop window on a running `npm run dev` (set `MUAT_DEV_URL=http://localhost:3000`) |
| `npm run electron:build` | Windows or macOS installer in `release/` |

## Desktop app (Electron)

The desktop shell (`electron/`) starts the bundled Next.js server on a random loopback port and shows
it in a locked-down window (no Node access, permissions denied, CSP headers). Projects and files live in
your per-user app-data folder (`MUAT_DATA_DIR`), not in the installer.

**Settings page:** enter your Hi3D access and secret keys (and an optional Anthropic key) there. They are
encrypted with the operating system (Windows DPAPI via Electron `safeStorage`), stored in
`%APPDATA%\muat\secrets.bin`, and never travel through Muat's own API. The same page sets
**3D model quality** (Cheapest ≈ 15, Balanced ≈ 20, Best ≈ 25 Hi3D credits per model). Saving restarts the
bundled server so the change applies. See `docs/desktop-privacy-design.md` for the privacy plan.

## Sharing between the desktop app and the web version

A desktop room lives only on your computer, so **Share** in the desktop app publishes a read-only copy
(the room, its photos and 3D models) to the web version, `https://muat3d.vercel.app` by default, and
shows a link and QR code that open in any browser or in the desktop app. Nothing leaves your computer
until you press the publish button. A room keeps one link: publishing again updates the same shared room, and the link and QR code keep working.

- **Web host setup:** run migration `0008_accounts.sql`, set `AUTH_SECRET` (see Accounts below) and redeploy.
- **Desktop setup:** create an account on the web version (`/signup`), then under Settings, "Web account", sign in with it.
  The session token is stored encrypted on the computer; the password is not kept. Without it, Share asks you to sign in.
- **Opening a link in the desktop app:** Settings, "Open a shared room", paste the link.
- Published rooms belong to the account that published them (only that account can update the same link), and also
  show in that account's room list on the web version. Anyone with the link can view, without an account.

## Accounts

Sign up at `/signup`, sign in at `/login`. Each account sees only its own rooms, furniture library and generations;
someone else's room answers 404. Shared links (`/shared/<token>`) stay public and read-only.

- Passwords are hashed with scrypt (salted). Sessions are signed cookies (HMAC-SHA256, 30 days) carrying only the user id.
- **`AUTH_SECRET`** (server environment, at least 16 characters, required in production): signs sessions. Changing it signs everyone out.
  `npm run dev` falls back to a development secret. The desktop app creates its own, encrypted on the computer.
- **`ADMIN_EMAILS`** (comma-separated): these accounts get the furniture catalogue tools.
- Accounts live in `public.app_users` (Supabase, migration `0008`) or `.data/users/` (local mode, per-computer; the desktop app has its own accounts).
- Rooms made before accounts existed have no owner and are visible to nobody. Hand them over in the SQL editor:
  `update public.projects set owner_id = '<user id>' where owner_id is null;`

## Furniture: ground and wall items

Every item is placed **on the ground** (sofa, chair, table) or **on the wall** (clock, picture or graffiti,
mirror, shelf or bookshelf, TV, wall lamp). A wall item snaps flush to the nearest wall, faces into the room
and hangs at the usual height for its kind (editable with Z). It cannot be rotated; drag it to another
wall instead. The fit check flags a wall item hung over a door or window.

**My furniture** is the shared furniture library: every item you generate, upload or type in is saved automatically
(main's `furniture_items` tables), so you can reuse it in any room. Wall mounting is stored with each room.

Hi3D models are reduced after download to at most 30,000 triangles and 1024 px textures, which keeps rooms
with many items smooth.

## Architecture (clean architecture)

Dependencies point inwards only; `npm run lint` fails if a layer imports the wrong way.

```
src/
├─ domain/          Pure TypeScript rules. Imports nothing from other layers.
│  ├─ shared/       Vec2, Dimensions (cm), domain errors
│  ├─ geometry/     Polygon maths, walk-mode collision
│  ├─ plan/         Wall, Opening, Furniture, Plan, wall mounting + pure plan operations
│  ├─ fit-check/    Overlap, wall, door-swing, doorway, walkway and wall-mount rules
│  ├─ generation/   Hi3D generation job lifecycle
│  └─ project/      Project entity
├─ application/     Use cases + ports (interfaces for everything external)
├─ infrastructure/  Adapters: Supabase, local JSON files, Hi3D, vision LLM, glTF-Transform; container.ts wires them
├─ presentation/    UI and HTTP helpers (request schemas, error → status mapping)
└─ app/             Next.js routing only; API route handlers call use cases from the container
```

Conventions:
- Units are **centimetres** everywhere in the domain. Convert to three.js metres only in the scene.
- Plan operations are pure and return a new `Plan` (needed for undo/redo in the editor).
- Live editor actions (drag, rotate, fit check, walk collision) call domain functions directly
  from the client store. Anything that talks to an external service goes through a use case.
- Errors fail fast: the domain throws `ValidationError`, `NotFoundError` or `InvalidStateError`,
  which API routes map to 400, 404 and 409.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/projects` | Create a project `{ name }` |
| GET | `/api/projects/:id` | Load a project |
| PUT | `/api/projects/:id` | Save `{ name, plan }` (validated by the domain) |
| POST | `/api/projects/:id/share` | Get a read-only share token |
| GET | `/api/shared/:token` | Read-only shared room (the desktop app also finds rooms shared from the web version) |
| POST | `/api/publish/uploads`, `/api/publish` | Desktop publishing: signed upload targets, then the room. Needs a signed-in account (`Authorization: Bearer <token>` from `POST /api/auth/login`) |
| POST | `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout` · GET `/api/auth/me` | Create an account, sign in (sets the session cookie, returns a token), sign out, who am I |
| POST | `/api/uploads` | Upload an image (multipart `file`) → `{ url }` |
| POST | `/api/listings/extract` | Read name, price, W × D × H from an image `{ imageUrl }` |
| POST | `/api/generations` | Start Hi3D generation `{ projectId, imageUrls }` |
| GET | `/api/generations/:id` | Poll a job until `ready` (with `modelUrl`, `nativeSize`) or `failed` |
| GET | `/api/furniture` | List the furniture library (My furniture) |

## Status

- Hi3D generation works end to end (keys in the desktop Settings page or `.env.local`; without keys, upload a GLB).
- Photo size reading needs `LLM_API_KEY`; without it, type the size in.
- Planned: per-user accounts, expiring share links and an on-device database (see `IMPLEMENTATION_PLAN.md`).
