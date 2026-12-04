# Muat — Implementation Plan

**Event:** ATOX × TAMAPUSC Malaysia AI Hackathon 2026, APU Kuala Lumpur
**Tracks:** Hi3D Special Track (Imagine Beyond 3D) + SMEs & Cross-Border Commerce
**Repo:** https://github.com/OswaldLoh/Muat
**Hard deadline:** Sunday 6 December 2026, **12:00 noon MYT**: Demo Submission **and** Project & PPT Submission (both required), plus the separate Hi3D Workshop Demo Submission.

---

## 1. Product

**Muat** (Malay for "fits", as in *"muat tak?"*, "will it fit?") lets furniture buyers check that furniture fits their room **before** they buy, and helps furniture SMEs cut refunds and exchanges.

1. **Create the room:** scan it (KIRI Engine export / iPhone LiDAR) or draw it in a 2D floor-plan editor with exact dimensions.
2. **Add furniture from a photo:** take a picture in a store or upload a marketplace screenshot. AI reads the name, price and **W × D × H**; the user confirms; **Hi3D** generates the 3D model, which is scaled to those exact centimetres.
3. **Arrange and explore:** move and rotate furniture in **2D, 3D or Split** view, and **walk through** the room in first person.
4. **Fit check:** overlaps, items through walls, blocked door swings, too big for the doorway, walkways under 60 cm.
5. **Confirm with the seller:** share a link or snapshot of the room with the item placed.

**Sellers (stretch goal):** upload products, pre-generate models with Hi3D, and print "Try it in your room" QR tags for the store.

### The key technical insight (say this in the pitch)
Image-to-3D models have **no real-world scale**. Muat's promise depends on exact sizes, so every item carries confirmed dimensions and the model is **stretched to exactly W × D × H**. Rooms are in real centimetres from LiDAR, or after a one-measurement scale calibration for photo scans.

### What is AI and what is not (be honest with judges)
| Part | AI? |
|---|---|
| Photo / screenshot → 3D model | **Yes:** Hi3D |
| Reading name, price, W × D × H from an image | **Yes:** vision LLM |
| Fit check, walk collision, snapping | **No:** deterministic geometry in `src/domain` |

---

## 2. Current status (updated 4 Dec, evening)

The full MVP flow is built and wired end to end. `npm test` (38 tests), `npm run lint`, `npm run typecheck` and `npm run build` pass; the flows below were also checked in a real browser.

| Area | Status | Where |
|---|---|---|
| Domain: plan model + operations, geometry, fit check, walk collision, generation lifecycle | ✅ | `src/domain/` |
| Domain: rectangular room template, wall snapping, wall clearances, free-spot placement | ✅ | `src/domain/plan/room-templates.ts`, `snapping.ts` |
| Use cases incl. list projects, import GLB, storage-backed listing extraction | ✅ | `src/application/use-cases/` |
| **Hi3D adapter** (official Hi3D API, GLB output; default hitem3dv2.1 1536fast + PBR = 25 credits, set via `HI3D_MODEL`/`HI3D_RESOLUTION`/`HI3D_PBR`) | ✅ code, needs `HI3D_ACCESS_KEY` + `HI3D_SECRET_KEY` | `src/infrastructure/hi3d/hi3d-asset-generator.ts` |
| **Vision-LLM adapter** (Claude Opus 5.5, structured output) | ✅ code, needs `LLM_API_KEY` (Anthropic key) | `src/infrastructure/llm/vision-listing-extractor.ts` |
| Manual Hi3D path: upload a GLB from Hi3D Agent (`POST /api/models`) | ✅ | `src/application/use-cases/import-model.ts` |
| Supabase repositories + storage | ✅ code, ⛔ project not created | `src/infrastructure/supabase/` |
| Local fallback when Supabase is not configured (`.data/`, dev only) | ✅ | `src/infrastructure/local/local-store.ts` |
| Missing keys degrade gracefully (503 + UI fallback, "Demo setup" note) | ✅ | `container.ts`, `GET /api/status` |
| Mock login (one hard-coded demo account) + route gate | ✅ | `/login`, `src/proxy.ts`, `src/infrastructure/auth/demo-account.ts` |
| Editor store (Zustand + zundo undo/redo, drag = one undo step) | ✅ | `src/presentation/editor/store.ts` |
| R3F scene: 2D (orthographic) / 3D (orbit, dollhouse cutaway) / Split / Walk | ✅ | `src/presentation/editor/scene/` |
| Room: quick room by inside W × D × H, wall drawing (live length, type-to-set, endpoint + 15° snap), doors/windows/openings, auto dimensions | ✅ | `scene/interaction.tsx`, `scene/labels.tsx` |
| Furniture: GLB stretched to W × D × H, dashed true-size placeholder, drag, 15° rotate, wall snap, distance-to-wall labels | ✅ | `scene/furniture.tsx` |
| Walk mode: pointer lock + WASD at 160 cm, domain collision, minimap, touch joystick (nipplejs) | ✅ | `scene/walk.tsx`, `panels/walk-overlay.tsx` |
| Fit-check panel on `checkFit(plan)` with "Show in room" | ✅ | `panels/fit-panel.tsx` |
| Add furniture: photo → AI size → confirm → placeholder → Hi3D (background polling) → review; enter size; upload GLB; reuse from library | ✅ | `panels/add-furniture-flow.tsx`, `hooks.ts` |
| Autosave, share link + QR + snapshot, read-only shared view | ✅ | `hooks.ts`, `panels/share-dialog.tsx`, `/shared/[token]` |
| Home on live data, space builder → "Continue in 3D" creates the room | ✅ | `app-home/`, `space-builder/` |
| Landing page | ✅ | `src/presentation/landing/` |
| Supabase project + `.env.local`, Vercel deploy | ⛔ needs team accounts | `.env.example` |
| Non-code: interviews, user tests, demo models, video, slides, submissions | ⛔ | section 6 |

Not built (stretch, per section 7): KIRI scan import + calibration, seller catalogue, compare options, RoomPlan app, PDF export. Shared links are not access-controlled beyond the unguessable token, and API routes are not behind the mock login.

---

## 3. Architecture

Clean architecture. Dependencies point inwards only, and lint enforces it.

```
presentation  ─┐
               ├──►  application  ──►  domain
infrastructure ┘
app/ (Next.js routes) = composition entry; infrastructure/container.ts wires adapters to use cases
```

| Layer | Rule | Contains |
|---|---|---|
| `src/domain` | Imports nothing else. Pure TS, units in **cm**, immutable | Entities, plan operations, fit check, geometry, errors |
| `src/application` | Imports domain only | Use cases + ports (interfaces) |
| `src/infrastructure` | Implements ports | Supabase, Hi3D, LLM, glTF-Transform, `container.ts` |
| `src/presentation` | No infrastructure imports | UI components, R3F scene, editor store, HTTP schemas/error mapping |
| `src/app` | Routing only | Pages + API route handlers (parse → use case → response) |

**Conventions**
- Live editor actions (drag, rotate, fit check, walk collision) call **domain functions directly** from the client store. Anything with I/O goes through a **use case**.
- Fail fast: the domain throws `ValidationError` / `NotFoundError` / `InvalidStateError`, mapped to 400 / 404 / 409 in `src/presentation/http/handle.ts`.
- Convert cm → metres only inside `presentation/scene`.
- Plan operations return a new `Plan`, which is what undo/redo depends on.

---

## 4. Tech stack

| Layer | Choice | Status |
|---|---|---|
| App | Next.js 16 (App Router) + TypeScript | ✅ installed |
| Styling | Plain BEM CSS in `globals.css` per `design.md` (Tailwind loaded, unused) | ✅ |
| Fonts | Host Grotesk (display), Instrument Sans (body) via `next/font` | ✅ |
| 3D | three.js + @react-three/fiber + @react-three/drei | ✅ |
| 2D view | **Same R3F scene, orthographic top-down camera** (one scene, one interaction code path) | ✅ |
| Editor state | Zustand + zundo (undo/redo) | ✅ |
| Walk mode | drei `PointerLockControls` + keyboard; nipplejs joystick on touch; collision from domain | ✅ |
| Validation | zod 4 (API boundary) | ✅ |
| Backend | Next.js route handlers + Supabase (Postgres, Storage); local `.data/` fallback | ✅ code, ⛔ project |
| 3D pipeline | Hi3D API or uploaded GLB → glTF-Transform (`center` pivot below, `dedup`, `prune`) → storage | ✅ |
| Tests | Vitest | ✅ |
| Hosting | Vercel | ⛔ |

Also installed: `qrcode` (share QR tags), `@anthropic-ai/sdk` (listing extraction).

---

## 5. Data model and API (already built)

```ts
type Vec2 = { x: number; y: number }                              // cm
type Wall = { id; a: Vec2; b: Vec2; thickness; height }
type Opening = { id; wallId; kind: 'door' | 'window' | 'opening'; offset; width; height; sill;
                 swing?: { side: 'in' | 'out'; hinge: 'start' | 'end' } }   // swing required for doors
type Furniture = { id; name; dims: { w; d; h }; position: Vec2; rotationDeg; elevation; locked;
                   modelUrl: string | null;       // null = true-size placeholder
                   generationJobId; sourceImageUrl; priceRM; sellerUrl }
type Plan = { walls; openings; furniture; scan: { url; unitsPerCm } | null }
```

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/projects` | Create `{ name }` |
| GET | `/api/projects` | List projects (most recent first) |
| GET / PUT | `/api/projects/:id` | Load / save `{ name, plan }` |
| POST | `/api/projects/:id/share` | Share token |
| GET | `/api/shared/:token` | Read-only room |
| POST | `/api/uploads` | Image upload (multipart `file`) → `{ url }` |
| POST | `/api/listings/extract` | `{ imageUrl }` → name, price, W × D × H (nullable fields) |
| POST | `/api/models` | GLB upload (multipart `file`) → `{ modelUrl, nativeSize }` |
| POST | `/api/generations` | `{ projectId, imageUrls }` → job (202); 503 when Hi3D is not configured |
| GET | `/api/generations/:id` | Poll until `ready` (`modelUrl`, `nativeSize`) or `failed` |
| GET | `/api/status` | Which services are configured `{ storage, hi3d, llm }` |
| GET | `/api/files/*` | Serves files in local-storage mode |
| POST | `/api/auth/login`, `/api/auth/logout` | Mock sign-in (demo account `aina@muat.my` / `muat2026`) |

**Generation flow:** upload image → extract details → user confirms dims → **add a true-size placeholder to the plan immediately** → `POST /api/generations` → poll every 3 s → on `ready`, call `attachModel(plan, furnitureId, modelUrl)`.

---

## 6. Work plan

### Team split (adjust to 3–5 people)
| Role | Owns |
|---|---|
| **A: Scene / editor** | Editor store, R3F scene, 2D/3D/Split cameras, wall drawing, furniture drag/rotate, walk mode |
| **B: Backend / AI** | Supabase setup, Hi3D adapter, LLM adapter, Hi3D panel wiring, deploy |
| **C: UI / design** | Figma (from `muat-figma-prompt.md`), landing page, workspace chrome (panels, inspector, fit-check panel), fonts/tokens |
| **D: Research / pitch** (if 4–5) | User interviews, evidence, deck, demo video, submissions |

### Phase 0: Friday 4 Dec evening (setup)
- [ ] **B:** Create Supabase project, run `supabase/migrations/0001_init.sql`, fill `.env.local`.
- [x] **B:** Choose the LLM provider and implement `VisionListingExtractor.extract` (returns JSON, `null` for unreadable fields).
- [ ] **All:** Register the Hi3D account + membership sheet with the exact sign-up email; install Hi3D Agent.
- [x] **A:** Install frontend deps; create `src/presentation/editor/store.ts` (Zustand + zundo holding `Plan`, `selection`, `tool`, `viewMode`) that calls domain operations.
- [ ] **C:** Generate Figma screens from `muat-figma-prompt.md`; settle tokens (colours, type, 0 px corners).
- [ ] **D:** Collect 10 furniture photos + marketplace screenshots that show dimensions; scan 1–2 real rooms with KIRI Engine (export GLB).
- **Done when:** `POST /api/projects` returns 201 against the real Supabase; the store can add a wall and undo it in a unit test.

### Phase 1: Saturday 5 Dec, 10:30–12:00 (evidence + scope lock)
- [ ] **D (+ C):** Interview 5–10 people (students who bought furniture online, any furniture sellers reachable). Record: how often items didn't fit, cost of returns, quotes.
- [ ] **All:** Lock the MVP scope (section 7); everything else waits.

### Phase 2: Saturday 13:00–15:00 (Hi3D Creator Workshop)
- [ ] **B:** **Confirm Hi3D API access** and get docs and a key. This decides the Hi3D path (see Risks).
- [ ] **All:** Generate the demo furniture models (sofa, dining table, wardrobe, desk, armchair); keep local GLB copies.
- [ ] **C/D:** Submit a workshop creation to https://portfolio.attrax.ai/hi3d (separate entry, eligible for the Hi3D Special Award).

### Phase 3: Saturday 15:00–18:00 (core build)
- [x] **A:** Scene with walls extruded from the plan (split walls around openings), orthographic 2D camera ↔ perspective 3D camera, wall drawing with live length + type-to-set length, automatic dimension labels.
- [x] **A:** Furniture rendering: GLB stretched from `nativeSize` to `dims`; dashed box for placeholders; drag on floor plane, 15° rotate, snap to walls, distance-to-wall labels.
- [x] **B:** Implement `Hi3DAssetGenerator.start/status` (request GLB output). Wire the Hi3D panel: upload → extract → confirm dims → placeholder → poll → attach model.
- [x] **C:** Workspace chrome: top bar with view switch, tool rail, layers/library/Hi3D tabs, inspector, fit-check panel calling `checkFit(plan)`.
- **Done when:** a user draws a 400 × 300 room, adds a door, generates or imports a sofa from a photo, drags it, and sees the doorway issue in the fit-check panel.

### Phase 4: Saturday evening / Sunday 09:00–11:00 (complete + polish)
- [x] **A:** Walk mode: pointer lock + WASD at 160 cm eye height, collision via `walkObstacles` + `resolveWalkMove`, minimap; Split view with synced selection.
- [x] **A/B:** Project save/load (`PUT /api/projects/:id`), share link + read-only shared view.
- [x] **C:** Landing page from the landing prompt, linking "Try the room planner" to the workspace.
- [ ] **B:** Deploy to Vercel with env vars; check every shared link opens in a fresh browser.
- [ ] **D:** Run 3–5 quick user tests (task: "will this sofa fit?"). Record results as testing evidence.
- **Done when:** the deployed app runs the full demo script (section 8) without a code change.

### Phase 5: Sunday 11:00–11:45 (submit, 15 min buffer)
- [ ] Record the **demo video** (playable offline) following section 8.
- [ ] Export slides to **PDF**; keep a local copy.
- [ ] Submit **Demo Submission** (Attrax demo page) **and** **Project & PPT Submission**.
- [ ] Check the Hi3D workshop submission went in.
- [ ] Verify judges can open every link in a private window.

### After submission
- 13:00–15:00 judge walkthrough: have the deployed app, the offline video and screenshots ready.
- 15:00–16:30 if shortlisted: 3-minute pitch + 3-minute Q&A.

---

## 7. Scope

**MVP (must demo)**
1. Room: manual 2D builder with exact dimensions, doors/windows (KIRI GLB import as reference layer if time allows).
2. Add furniture from photo / screenshot → AI dims → Hi3D model at true size.
3. Move / rotate in 2D and 3D.
4. Fit check panel.
5. Walk mode.
6. Share link.

**Stretch, in priority order:** KIRI scan import + calibration → Split view → compare options → seller catalogue + QR tags → RoomPlan iOS app → PDF export.
Anything not built is shown as **Figma screens** in the pitch, clearly labelled as next steps.

---

## 8. Demo script (≈ 2 min of the 3-minute pitch)

1. **Problem (15 s):** "Furniture bought online often doesn't fit. Buyers lose money on returns, and SMEs lose margin."
2. **Room (20 s):** draw the condo living room 420 × 340 cm, add the 80 cm door.
3. **Hi3D (30 s):** upload a marketplace screenshot → AI reads *3-seater fabric sofa, RM 1,299, 200 × 88 × 82 cm* → placeholder appears instantly → swap to the Hi3D model (pre-generated to avoid waiting on stage).
4. **Fit check (25 s):** "Doorway is 80 cm — Sofa needs 82 cm to get through." Swap to a smaller sofa → all green.
5. **Walk (20 s):** walk through the room at eye height, bump into the coffee table.
6. **Seller (10 s):** share link / QR tag → seller sees exactly where it goes.

---

## 9. Judging alignment

| Criterion (weight) | How Muat scores |
|---|---|
| Local Need & Impact (30%) | Malaysian buyers and furniture SMEs (Muar furniture hub); interview evidence; returns cost |
| Innovation (20%) | Photo → true-size 3D → fit check → walk-through, end to end |
| AI Integration (20%) | Hi3D image-to-3D + vision LLM size reading; honest about what is deterministic and about scale limits |
| Prototype Execution (20%) | Deployed working flow + user-test results |
| Presentation (10%) | Tight demo script, limitations, next steps |

Awards to aim at with this single project: placement + **Hi3D Special Award** + Best MVP / Most Promising Innovation.

---

## 10. Risks

| Risk | Response |
|---|---|
| **No Hi3D API access** | Generate models in Hi3D Agent and bring the GLB files in through a `ManualUploadAssetGenerator` adapter (same port, no UI/use-case changes). Say so openly in the pitch; API integration becomes the stated next step. |
| Hi3D generation is slow | True-size placeholder lets the user keep working; pre-generate demo models. |
| Photo scans are messy or unscaled | Manual builder is the main demo path; calibration step for scans. |
| Wrong AI-read dimensions | User always confirms dims before placing. |
| Live demo failure | Offline demo video + screenshots ready. |
| Time | Stick to section 7; cut stretch items first. |

---

## 11. Open decisions

- [x] LLM provider for size reading: Claude (`claude-opus-5-5`) via `LLM_API_KEY`.
- [ ] Hi3D API: available or manual-upload path (decided at the workshop).
- [ ] Final team roles and names for the submission.
- [ ] Landing-page figures and testimonials are currently illustrative; replace with interview/test results where you have them.

---

## 12. Submission checklist (from the handbook)

- [ ] Project title, team name, final member names, team contact.
- [ ] User problem, evidence, solution and AI contribution.
- [ ] Working prototype link, slides (+ PDF), playable demo backup.
- [ ] **Sources, models, tools and data used**: Hi3D, KIRI Engine, the LLM provider, Claude Code, three.js, Supabase, etc. The handbook requires disclosing AI tools.
- [ ] Prior work vs built during the event: the scaffold was started Friday 4 Dec; note it.
- [ ] Testing evidence, limitations, next step.
- [ ] No credentials or personal data in public demos or the repo.
