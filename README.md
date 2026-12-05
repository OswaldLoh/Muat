# Muat

Furniture fit-planning app: build or scan your room, turn furniture photos into true-size 3D
models with Hi3D, and check that everything fits before you buy.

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
| POST | `/api/projects` | Create a project `{ name }` |
| GET | `/api/projects/:id` | Load a project |
| PUT | `/api/projects/:id` | Save `{ name, plan }` (validated by the domain) |
| POST | `/api/projects/:id/share` | Get a read-only share token |
| GET | `/api/shared/:token` | Read-only shared room |
| POST | `/api/uploads` | Upload an image (multipart `file`) → `{ url }` |
| POST | `/api/listings/extract` | Read name, price, W × D × H from an image `{ imageUrl }` |
| POST | `/api/generations` | Start Hi3D generation `{ projectId, imageUrls }` |
| GET | `/api/generations/:id` | Poll a job until `ready` (with `modelUrl`, `nativeSize`) or `failed` |

## Not wired yet

- `src/infrastructure/hi3d/hi3d-asset-generator.ts`: waiting on Hi3D API access and docs.
- `src/infrastructure/llm/vision-listing-extractor.ts`: choose the LLM provider.

Both throw a clear error until implemented; nothing else needs to change when they are.
