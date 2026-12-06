# Muat

Furniture fit-planning app: draw your room, turn furniture photos into true-size 3D models with
Hi3D, and check that everything fits before you buy.

Live site: https://muat-nine.vercel.app

## What it does

- **Room and house planner:** draw walls wall by wall, add doors and windows at exact sizes, plan one
  room or a whole house in 2D, 3D or walk-through.
- **Furniture from a photo:** upload a photo or screenshot, AI reads the name, price and W × D × H,
  and Hi3D builds a 3D model scaled to the confirmed size. MuatImagine can also make a model from a
  text description.
- **Fit check:** overlaps, walls, door swings, tight walkways and doorways, explained in plain words.
- **Share:** a read-only link for a room, for family or the shop to look at.
- **Catalogue (administrators):** furniture presets, categories, and suggested rooms and houses.
- **Landing page** in English, Bahasa Melayu and Chinese, with an interactive fit demo, pricing,
  About us and a contact form.

## Pages

| Path | What it is |
|---|---|
| `/` | Landing page (EN / BM / 中文) with the interactive fit demo |
| `/contact` | Contact form (design stage: shows a confirmation, sends nothing yet) |
| `/login` | Sign in (single demo account, see below) |
| `/app` | Home: suggested starters, rooms, houses, your furniture |
| `/planner/:id` | Room and house editor (2D, 3D, walk-through, fit check) |
| `/app/furniture/new`, `/app/furniture/:id` | Furniture editor |
| `/app/imagine` | MuatImagine chat and text to 3D |
| `/app/catalogue`, `/app/categories` | Administrator tools |
| `/shared/:token` | Read-only shared room |

The landing page language comes from the `muat_lang` cookie. Strings live in
`src/presentation/i18n/dictionaries/` (`en.ts` is the source; `ms.ts` and `zh.ts` must have the same keys).
The app screens (home, editor, catalogue) are English only for now.

## Demo account

Sign-in is a mockup: one shared demo account, no user database and no per-user data.

- Email `aina@muat.my`, password `muat2026` (also shown on the login page).
- Replace it with real accounts before real users. Do not put private rooms on a shared deployment.

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in Supabase, Hi3D and LLM keys
npm run dev
```

Create the database tables and storage buckets by running every file in `supabase/migrations/`,
in order, in the Supabase SQL editor (or `supabase db push`). CI applies new ones on each push to
`main`. Give each new migration the next unused number: the CLI tracks migrations by number only.

Tables: `projects` (rooms and houses, `kind` tells them apart; walls, openings and room outlines
in `plan`), `furniture_items` (the furniture library: true size, 3D model, photo, seller),
`project_furniture` (an item placed in a project, with that project's own name, size and price)
and `generation_jobs` (Hi3D jobs). Saves go through the `save_project()` function in one transaction.

| Script | What it does |
|---|---|
| `npm run dev` | Dev server on http://localhost:3000 |
| `npm test` | Domain and use-case tests (Vitest) |
| `npm run lint` | ESLint, including the layer-boundary rules |
| `npm run typecheck` | TypeScript |
| `npm run build` | Production build |

## Architecture (clean architecture)

Dependencies point inwards only; `npm run lint` fails if a layer imports the wrong way.

```
src/
├─ domain/          Pure TypeScript rules. Imports nothing from other layers.
│  ├─ shared/       Vec2, Dimensions (cm), domain errors
│  ├─ geometry/     Polygon maths, walk-mode collision
│  ├─ plan/         Wall, Opening, Furniture, Plan + pure plan operations
│  ├─ fit-check/    Overlap, wall, door-swing, doorway and walkway rules
│  ├─ generation/   Hi3D generation job lifecycle
│  └─ project/      Project entity
├─ application/     Use cases + ports (interfaces for everything external)
├─ infrastructure/  Adapters: Supabase, Hi3D, vision LLM, glTF-Transform; container.ts wires them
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
| POST | `/api/auth/login`, `/api/auth/logout` | Demo sign-in and sign-out; `GET /api/auth/me` says who is signed in |
| GET, POST | `/api/projects` | List or create projects (`kind` is `room` or `house`) |
| GET, PUT, DELETE | `/api/projects/:id` | Load, save `{ name, plan }` (validated by the domain) or delete |
| POST | `/api/projects/:id/share` | Get a read-only share token |
| GET | `/api/shared/:token` | Read-only shared room |
| GET, POST | `/api/furniture` | "My furniture": list items, or save one that is in no room yet |
| GET | `/api/suggested` | Suggested starter rooms and houses; `POST /api/suggested/:id/clone` copies one |
| POST | `/api/uploads` | Upload an image (multipart `file`) → `{ url }` |
| POST | `/api/listings/extract` | Read name, price, W × D × H from an image `{ imageUrl }` |
| POST | `/api/generations` | Start Hi3D generation `{ projectId?, imageUrls }` |
| GET | `/api/generations/:id` | Poll a job until `ready` (with `modelUrl`, `nativeSize`) or `failed` |
| POST | `/api/imagine/chat`, `/api/concepts` | MuatImagine chat and text-to-3D concepts |
| GET | `/api/status` | Which backends are configured (booleans only) |
| * | `/api/admin/...`, `/api/catalogue/...` | Catalogue, categories and preset rooms and houses |

## Status and limits

- **Mock or design-stage:** the demo login, the contact form (sends nothing), the pricing plans
  (Buyer, Plus, Designer: example prices, no payments) and the team bios on the landing page.
- **Optional services:** without Supabase the app stores data under `.data/` on this machine;
  without Hi3D keys users upload a GLB; without an LLM key users type the size in; without
  `GEMINI_API_KEY` and `POLLINATIONS_API_KEY` the text-to-3D option is hidden.
- **Vercel deploys have no Supabase keys by default,** so data there is not saved between visits.
- **No desktop app:** the Electron build was removed from this branch.

## Team

Casper (product lead), Oswald (UI/UX designer), Gyap Xun (developer), Sin Yen (researcher).
GitHub and LinkedIn links are on the About us section of the landing page.
