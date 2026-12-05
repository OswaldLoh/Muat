# Muat design conventions

The source of truth for how Muat looks and behaves. It describes the UI **as built** in
`src/app/globals.css` and `src/presentation/`. Follow it for every new screen or component; when
you need something this file does not cover, add it here in the same change.

There are two surfaces that share one palette and interaction language:

| Surface | Routes | Character |
|---|---|---|
| **Public site** | `/` | Editorial and architectural: ruled columns, large display type, generous bands |
| **Signed-in product** | `/login`, `/app`, `/space-builder`, `/planner/[id]`, `/shared/[token]` | Calm and layered: soft grey-green ground, rounded white panels, compact type |

## 1. Principles

1. **Exact, not technical for its own sake.** Dimensions, fit results and room geometry must read at a glance.
2. **Calm before complex.** Start users on a clear home or empty state before showing dense controls.
3. **Centimetres build confidence.** Measurements use tabular figures and always show their unit.
4. **Status is never colour alone.** Every result has an icon *and* a text label.
5. **One action leads.** Each panel, dialog or step has at most one primary button.

## 2. Where things live

```
src/app/globals.css            All styles: tokens in :root, then one section per screen
src/presentation/ui/icon.tsx   <Icon name size />: the only icon set
src/presentation/ui/primitives.tsx
                               <Button>, <Status>, <Brand>, <AppLogo>, <LanguageSwitch>, <PoweredByHi3D>
src/presentation/<feature>/    One folder per screen (landing, app-home, editor, space-builder, login)
src/presentation/editor/       Room editor: store.ts (Zustand + zundo), scene/ (R3F), panels/ (side panels, dialogs)
src/app/<route>/page.tsx       Thin route: metadata + render one presentation component
```

- Styling is **plain CSS classes in BEM style** (`block`, `block__element`, `block--modifier`) in
  `globals.css`. Tailwind is loaded but not used for screens; do not mix utility classes into
  components that use BEM classes.
- Add a new screen's styles as a new commented section in `globals.css`, after the existing
  section for its surface. Use the tokens below; don't introduce new hex values when a token fits.
- Components are server components by default. Add `"use client"` only to the component that holds
  state or handlers, and keep it as low in the tree as possible (see `landing/header.tsx`, `landing/faq.tsx`).
- Navigate with `next/link` (`<Link>`) or `useRouter()`; in-page anchors (`#pricing`) stay plain `<a>`.

## 3. Colour

Always reference the CSS variable, never the hex.

### Core tokens (`:root`)

| Token | Value | Use |
|---|---|---|
| `--paper` | `#FFFFFF` | Page, panels, cards, inputs |
| `--surface` | `#F4F7F5` | Alternate band, input fill, segmented-control track |
| `--line` | `#DCE3DF` | 1px hairlines and borders |
| `--ink` | `#201F20` | Primary text, headings |
| `--text` | `#494949` | Secondary text, body copy on the public site |
| `--muted` | `#606060` | Captions, metadata, eyebrows |
| `--white` | `#FCFCFD` | Text and icons on dark fills |
| `--teal` | `#245F50` | Brand accent: selection, focus ring, active nav, links on hover, logo dot |
| `--action` | `#183A31` | **Public-site** primary buttons, metric numbers |
| `--inverse` | `#142C26` | Inverse bands (closing banner, generation preview) |
| `--app-primary` | `#174D59` | **Signed-in product** primary buttons, app logo tile, Share |
| `--app-primary-hover` | `#0F6579` | Hover state of `--app-primary` |

### Fit status

| Status | Text | Background | Icon | Default label |
|---|---|---|---|---|
| Fits | `--fits` `#206B40` | `--fits-bg` `#E9F4ED` | ✓ | "Fits" |
| Tight | `--tight` `#795000` | `--tight-bg` `#FBF1D9` | ! | "Tight" |
| Doesn't fit | `--fail` `#A01F16` | `--fail-bg` `#FDEAE7` | × | "Doesn't fit" |

All three pairs meet WCAG AA for small text. Use the `fail` pair for destructive actions too.

### Product grounds (signed-in only)

| Value | Use |
|---|---|
| `#EEF1F0` | Page background behind the app |
| `#E9EDEC` | Gutter between editor panels |
| `#EDF1F0` | Segmented-control track in top bars |
| `#E3F0F2` + `inset 3px 0 0 var(--teal)` | Selected list row |

Rules: keep `--teal` rare, as the "this is selected / focused" signal. Use pale green-grey
surfaces, never blue-grey. Both surfaces use the same green family so moving from the site into the
app feels continuous.

## 4. Typography

### Families

| Role | Family | Weights | CSS |
|---|---|---|---|
| Display (headings, big numbers, logo) | Host Grotesk | 500, 600 | `font: 500 <size>/<lh> var(--display)` |
| Body and UI | Instrument Sans | 400, 500, 600 | `var(--body)` (default on `body`) |

Fonts are loaded once with `next/font` in `src/app/layout.tsx` (`--font-display`, `--font-body`).
Never add a `@import url(...)` for fonts.

Measurements and prices always use `font-variant-numeric: tabular-nums` and include the unit:
`200 × 88 × 82 cm`, `RM 1,299`, `14.2 m²`. Use the real multiplication sign `×` with spaces.

### Signed-in product scale

Use only these tokens in `.workspace`, `.space-builder`, `.product-home` and any new app screen.
Nothing goes below 11px.

| Token | Size | Line height | Use |
|---|---:|---:|---|
| `--type-micro` | 11px | 1.3 | Eyebrows, field labels, metadata under a row title, status chips |
| `--type-caption` | 13px | 1.4 | Buttons, inputs, paragraphs, helper text |
| `--type-label` | 14px | 1.4 | Screen base size, row titles, nav items |
| `--type-body` | 16px | 1.55 | Longer descriptions, onboarding copy |
| `--type-section` | 20px | 1.25 | Panel and card headings |
| `--type-title` | 28px | 1.1 | Screen titles, properties-panel title |

Large app headings (home greeting, blank canvas) use the display face: home greeting
`clamp(52px, 5.3vw, 76px)/.93`, letter-spacing `-4px`; empty-state headline `46px/.98`, `-2px`.

When you add a new app container class, add it to the "Shared application typography" section of
`globals.css` alongside `.workspace, .space-builder, .product-home` so it inherits the scale.

### Public site scale

| Element | Desktop | ≤720px | Letter-spacing |
|---|---|---|---|
| Hero `h1` | `clamp(68px, 6.4vw, 96px)/0.9` | 66px/.91 | −5.5px (−4px mobile) |
| Section `h2` | `clamp(48px, 5vw, 70px)/0.98` | 42–48px | −3.4px |
| Feature `h3` | 46px/1 | smaller | −2.3px |
| Closing `h2` | `clamp(68px, 7.7vw, 108px)/.88` | | −5.5px |
| Hero body | 17px | 15px | |
| Body | 16px | | |
| Caption / nav | 13–14px | | |

Display headings get tight negative tracking (roughly −5% of size). Body text never does.

### Text rules

- Sentence case for headings, buttons and labels ("Add room to plan", not "Add Room To Plan").
- Uppercase only for short eyebrows: `.eyebrow` / `.section-index`, weight 600, letter-spacing
  ~1–1.2px, colour `--muted`. Public sections number themselves: `02 / HOW IT WORKS`.
- Labels always sit visibly above fields; placeholders never replace a label.
- At most three font weights on one screen.
- Keep names and figures on one line (`white-space: nowrap` on chips and dimensions).

## 5. Spacing and layout

- Base unit **8px**. Common gaps: 4, 8, 12, 16, 24, 32, 48, 64px.
- Minimum interactive target **44 × 44px**.

### Public site

- Container: `.shell` = `min(100% − 48px, 1376px)` centred; `100% − 32px` at ≤720px.
- Ruled layout: add `.ruled` to a section to draw 1px `--line` borders down both sides of its `.shell`.
- Header: sticky, 72px tall (64px at ≤720px), translucent white with blur, 3-column grid
  (brand / nav / actions).
- Bands: roughly 96px top / 64px bottom on desktop, 64 / 48 on mobile.

### Signed-in product

| Element | Value |
|---|---|
| Top bar | 64px, white, `box-shadow: 0 2px 14px rgb(24 35 38 / 7%)`, no bottom border |
| App logo tile | 48 × 48, `--app-radius-md`, `--app-primary` fill, 8px inset |
| Editor layout | 3-column grid, `10px` padding and gap on `#E9EDEC` |
| Left panel | 235–240px |
| Right (properties) panel | 285–300px |
| Canvas | `minmax(500px, 1fr)` |
| Home sidebar | fixed left nav; collapses on mobile |

Every app screen follows this hierarchy:

1. Global navigation or workspace top bar (logo · back link + title + save status · view switch · tools)
2. Screen title and save/status context ("All changes saved")
3. Primary task area (canvas, list, form)
4. Contextual properties panel on the right
5. Supporting metadata (status bar: area, item count, ceiling)

When nothing is selected, the properties panel must still be useful: show the main creation form
(see `QuickAddRoom`), never just "Select something".

## 6. Shape and elevation

| Token | Value | Use |
|---|---|---|
| `--app-radius-sm` | 8px | Buttons, inputs, list rows |
| `--app-radius-md` | 12px | Toolbars, inner cards, metric tiles, logo tile |
| `--app-radius-lg` | 18px | Panels, dialogs, feature cards, browser frame |
| `999px` | pill | Status chips, segmented controls, language switch |
| `--app-shadow-sm` | `0 2px 8px rgb(24 35 38 / 7%)` | Cards, panels, active segment |
| `--app-shadow-md` | `0 12px 32px rgb(24 35 38 / 10%)` | Floating toolbars over a canvas |

- Shadows stay subtle. Canvases use an inset hairline (`inset 0 0 0 1px rgb(32 31 32 / 8%)`)
  instead of a drop shadow.
- Selected canvas objects use a `--teal` outline plus a visible handle (move icon), not heavier elevation.
- Public site: borders where structure is needed; feature, pricing, testimonial and FAQ cards use
  `--app-shadow-sm`; the hero browser frame uses `0 28px 80px rgb(24 58 49 / 16%)`.

## 7. Buttons

### Signed-in product: `.app-button`

New app actions use `.app-button` plus exactly one variant.

```tsx
<button className="app-button app-button--primary" type="button">
  Continue in 3D <Icon name="arrow" size={16} />
</button>
```

| Anatomy | Value |
|---|---|
| Min height | 44px |
| Padding | 0 16px |
| Radius | `--app-radius-sm` (8px) |
| Label | `--type-caption` (13px), weight 600, one line |
| Icon | 16–18px, after the label, 10px gap |
| Width | content width; full width only for form submits and stacked mobile actions |

| Variant | Class | Look | Use |
|---|---|---|---|
| Primary | `--primary` | `--app-primary` fill, white label, `0 4px 12px rgb(23 77 89 / 18%)` | The single main action: "Add room", "Continue in 3D", "Generate 3D model" |
| Secondary | `--secondary` | White, `#D6DDDB` border, `--app-shadow-sm` | Safe alternative of similar weight |
| Ghost | `--ghost` | Transparent, `--text` label | Toolbar and low-emphasis actions |
| Danger | `--danger` | `--fail` background, white label, darker on hover | Destructive: "Delete room", "Delete house" |
| Icon | `--icon` | Square, icon only, needs `aria-label` | Undo, zoom, close |

| State | Behaviour |
|---|---|
| Hover | Primary → `--app-primary-hover`, lifts 1px, shadow `0 6px 16px rgb(23 77 89 / 24%)`, arrow nudges 3px right |
| Pressed | `scale(.98)`, no shadow |
| Focus | Global 2px `--teal` outline, 3px offset |
| Disabled | 45% opacity, no shadow, `not-allowed` cursor; say why nearby or in `title` |
| Loading | Keep the width; swap the icon for a spinner; label says what's happening ("Generating…") |

### Public site: `<Button>` (`.button`)

```tsx
<Button href="/app">Try the room planner</Button>
<Button href="#sellers" variant="secondary">For furniture sellers</Button>
<Button href="/app" variant="light">Try the room planner</Button>   {/* on inverse bands */}
```

52px tall, 0 20px padding, 8px radius, 14px/500 label with a trailing arrow pushed to the far side
(`justify-content: space-between; gap: 32px`). Primary is `--action` and hovers to `--teal`.
Secondary is translucent white with a `#CBD6D1` border. Light is `--white` with `--action` text for dark bands.
The header CTA (`.header__cta`) is the 44px compact version.

### Action-group rules

- In horizontal desktop groups the primary action sits **on the right**; in hero/closing CTAs it comes first.
- Keep destructive actions away from the primary one and use the danger variant.
- Stack actions full width on narrow mobile sheets.
- Don't style navigation as a primary button unless it is the next step of a task.
- Don't add new one-off button classes. Older classes (`.flow-primary`, `.quick-room-submit`,
  `.add-furniture`, `.builder-add-room`) are already styled to match `.app-button--primary`; new
  work uses `.app-button`.

## 8. Forms

```tsx
<label>
  <span>Room name</span>
  <input value={name} onChange={...} />
</label>
```

- Label: `<span>` inside the `<label>`, above the field, `--type-micro` uppercase weight 600.
- Inputs and selects: `--type-caption`, `--app-radius-sm`, 1px `--line` border, `--paper` (dialogs)
  or `--surface` (dense side panels) fill. **New inputs are at least 44px tall.**
- Dimensions: always ordered **Width × Depth × Height**, with `cm` shown next to each field or in
  the label (`W · cm`). Use `type="number"` or `inputMode="numeric"`, plus sensible `min` values (rooms ≥ 100 cm, ceilings ≥ 180 cm).
- Price: label `Price (RM)`, `inputMode="decimal"`.
- AI-filled values get the `.ai-note` banner ("AI-filled — please check") above the fields.
- Helper and validation text uses `--type-caption`; validation also uses `--fail` and an icon.
- Toggles are checkbox + text label (`.snap-toggle`); snapping-style helpers default to **on**.

## 9. Components

| Component | How to use |
|---|---|
| **Status chip** | `<Status type="fits" \| "tight" \| "fail">Label</Status>`. Pill in the app, 11px. The label can be specific ("2 issues", "Ready", "Dimensions matched") but the type must match the meaning. |
| **Icon** | `<Icon name="arrow" size={16} />` from `ui/icon.tsx`: 24px viewBox, 1.7px square-cap stroke, `currentColor`, decorative (`aria-hidden`). Add new glyphs to that file in the same style; don't import an icon library. |
| **Eyebrow** | `<span className="eyebrow">Selected item</span>` above a heading. |
| **Segmented control** | `.workspace-modes` / `.builder-view`: pill track `#EDF1F0`, active segment white with `--app-shadow-sm`. |
| **Tabs** | `.right-tabs` with `role="tablist"`, `role="tab"` and `aria-selected`. |
| **File drop** | `<FileDrop label="Photo (optional)" hint="JPG, PNG or WebP, up to 10 MB" accept="image/*" icon="scan" file={f} onFile={setF} />` from `ui/file-drop.tsx`, for any file field in a form or dialog. Never show a bare `<input type="file">`. It is the `.upload-drop` box (grid background, dashed border, teal icon tile) at form size (`.upload-drop--small`, 150px tall): click to choose or drop a file. Hover and drag-over turn the border teal on a pale teal ground; a chosen file makes the border solid and shows its name and size (KB under 1 MB), an image shows a 56px preview, and a red "Remove file" link clears it. Disabled while uploading. The full-height `.upload-drop` stays for the main upload step of a flow (photo step, GLB step). |
| **Row actions menu** | A "⋯" icon button at the end of a table row (`aria-haspopup="menu"`) opening a small menu (`role="menu"`, items `role="menuitem"`): Edit, then Delete in red. Positioned from the button with `position: fixed` so scroll boxes cannot clip it; closes on outside click, Esc, scroll or resize. Items that cannot be edited stay listed but disabled, with a one-line reason. Edit reuses the Add dialog, prefilled, with existing files shown in the File drop as "Current photo" / "Current 3D model". |
| **Conditional required field** | A field that only applies to one choice appears right below that choice when it is picked, with a red "Required" tag next to its label, and disappears (its value dropped) when another choice is picked. Example: Category "Other" shows **Remark** (what the item is, up to 300 characters) in the catalogue dialog; the server enforces the same rule. |
| **Confirm dialog** | `<ConfirmDialog eyebrow="Delete from catalogue" title="Delete “Sofa”?" confirmLabel="Delete item" busyLabel="Deleting…" …>What happens</ConfirmDialog>` from `ui/confirm-dialog.tsx`, for every destructive action. Never use `window.confirm` / `prompt`. It is `.flow-overlay` + `.confirm-panel` (`role="alertdialog"`): eyebrow, the question as the title (with the item name), one sentence on what is lost and what is kept, then Cancel (focused first) and a red danger button. Esc and Cancel close it unless the action is running; errors appear inside the panel. |
| **Collapsible section** | `<CollapsibleSection title="Dimensions" count={3} className="property-section">` from `ui/collapsible.tsx`. Every titled group in a side panel uses it: the editor's layer groups (Rooms, Walls and openings, Furniture) and each Properties section. The header is a full-width `<button class="section-toggle">` with `aria-expanded`: small uppercase title (`--type-micro`, 700, .8px tracking), optional muted count, and a grey (`#8a948f`) 16px chevron at the far right that points down when open and turns -90° (pointing right) when closed, 160ms. Hovering the row gives it the `--surface` background with `--app-radius-sm`; focus shows a 2px teal outline. Sections start open and the state is not saved. Don't build another expand/collapse pattern. |
| **Dialog** | Overlay `rgb(20 19 20 / 65%)` + 3px blur, panel `--paper` with `--app-radius-lg`, max 620px wide. Must fit any screen: the panel is at most `100dvh - 32px` tall (94dvh as a bottom sheet under 720px) and scrolls inside, so the last button is always reachable; never set `overflow: hidden` on a panel (see "Modals fit every viewport" in globals.css). Needs `role="dialog"`, `aria-modal="true"`, `aria-label`, a close button with `aria-label="Close"`, and Esc to close. Header = eyebrow + title + close; actions at the bottom, primary on the right. |
| **Table report** | Every administrator list page (`/app/catalogue`, `/app/categories` and any future one) is the same table report. Build it from `catalogue/catalogue-admin.module.css` (import that module; don't copy it) and `<RowMenu>` from `catalogue/row-menu.tsx`; full spec in §9a. |
| **Dashboard tile** | Every collection on the dashboard (`/app`): Rooms, Houses, Your furniture and any future one. All use the same card, in a `.room-cards` grid: `.project-card` › `<Link class="room-card">` › `.room-card__preview` (the visual, with one `<small>` size label in the bottom-left corner) + `.room-card__copy` (name as `h3`, one muted `p` line of context, a `<Status>` chip on the right). The grid ends with a dashed `<button class="room-card room-card--new">` (`+`, title, one short line) that does the same thing as the section's "+ Add" button. Only the preview changes per kind: rooms and houses draw their plan (`<PlanSvg>`, `.room-card__preview--plan`); furniture draws a still render of its 3D model (`<ModelThumbnail>`, `.room-card__preview--model`), falling back to its photo, then a dashed box. Don't make a separate list or row style for a collection: new kinds add a preview modifier, not a new card. |
| **Empty state** | Small line diagram, eyebrow, display headline, one sentence, one primary action, optional keyboard hints in `<kbd>` (see `.blank-canvas`). |
| **Floating canvas toolbar** | `.canvas-toolbar` / `.plan-canvas__tools`: 4px padding, `--app-radius-md`, `--app-shadow-md`. |
| **Powered by Hi3D** | `<PoweredByHi3D />` on the landing hero, footer, AI generation steps and seller dashboard. |
| **Avatars** | Illustrated initials (`AR`), never photos. |
| **Imagery** | No photography. Thin-line technical diagrams (dimension lines, room outlines) built in CSS/SVG. |

## 9a. Table report (administrator pages)

One design for every administrator report: the furniture catalogue (`/app/catalogue`) and categories
(`/app/categories`). A new report page reuses it as is; it never gets its own table, filter or dialog styles.

**Build it from the shared pieces**
- Styles: `import styles from "../catalogue/catalogue-admin.module.css"`. Don't copy the rules into a new module.
- Row actions: `<RowMenu name={…} items={[{ label, onSelect, danger?, disabled? }]} note?>` from
  `catalogue/row-menu.tsx` (see **Row actions menu** above).
- Page frame: `<main className="product-home">` › `<ProductSidebar active="…">` › `<section className="home-main">` ›
  `.page` (same column as the dashboard: `min(1240px, 100% − 64px)`). Add the page's link to the sidebar's
  Administrator subsection and its path to `ADMIN_PAGES` in `proxy.ts`.

**Layout, top to bottom**
1. **Head** (`.head`): eyebrow "Administrator", `h1` (30px display), one muted paragraph saying what the list is
   and where users meet it. The primary "+ Add …" `.app-button--primary` sits on the right, bottom-aligned.
2. **Filter bar** (`.filters`, `role="search"`, `aria-label="Filter …"`): white `--app-radius-lg` card with
   `--app-shadow-sm`. One filter per useful field: a **Search** box first (`.search`, grows; placeholder names the
   fields it searches), then `<select>`s (min 150px) and ranges (`.price`, two inputs). Labels are micro, 600,
   muted, above the control; controls are 38px, `--line` border, `--app-radius-sm`. It ends with a ghost
   "Clear filters" button, disabled while no filter is set.
3. **Messages**: errors as `.form-error` with `role="alert"`; the result of the last action as a teal
   `.notice` line ("Lighting was added.", "Renamed to …").
4. **Table card** (`.tableCard`: white, `--app-radius-lg`, `--app-shadow-sm`):
   - **Summary line** (`.summary`, caption, muted, bottom rule): "`shown` of `total` <things> · <one useful
     total>" plus " · filtered" when a filter is set; "Loading…" until the data arrives.
   - **Table** (`.scroll` › `.table`, horizontal scroll under its min width): header row on `--surface`, micro
     700 uppercase muted with .6px tracking. Sortable columns are `<th aria-sort>` wrapping a full-width
     `<button>` with a ▲/▼ marker (teal when it's the sort column, 30% opacity otherwise); clicking again
     flips the direction. Text columns sort A→Z first, numbers and dates newest/largest first. Plain columns
     are bare `<th>`.
   - **Rows**: 10px × 12px cells, faint `#eef1f0` rules, `#f7faf9` hover. The first cell is `.item`: a 36px
     `.thumb` (model render, photo, or an icon) plus the name in 600 weight, with an optional small teal link
     under it. Numbers, sizes, prices and dates use `.numeric` (tabular figures, no wrapping); missing values
     show "—". Yes/no states use a `<Status>` chip. The last cell (`.actionsCell`) holds the ⋯ `<RowMenu>`.
   - **Clickable rows** (`.rowLink`): when a row has one obvious action (open the item, edit the category), the
     whole row does it, except clicks inside buttons, links and the menu.
   - **Empty state** (`.empty`, under the table): "No <things> yet. Add the first one." for an empty list,
     "Nothing matches these filters." when filters hide everything.
5. **Add / Edit dialog**: the standard Dialog (§9) as a `<form className={`flow-panel ${styles.dialog}`}>`:
   eyebrow (the page) + `h2` "Add …" / "Edit …" + close button; fields in the two-column `.form` grid (`.wide`
   spans both; `<FileDrop>` for files); `.inspector-hint` for one-line consequences ("3 catalogue items move to
   the new name."); footer `.actions` with Cancel (secondary) and the primary action on the right, whose label
   says what happens ("Add category", "Save changes") and turns into a progress label while saving. Edit is
   the Add dialog prefilled.

## 10. Canvas and editor behaviour

- Selected objects: teal outline + a move handle; their dimensions stay visible while selected.
- Snapping is on by default (10px grid, 28px wall snap, 18px alignment) and can be turned off.
- Zoom 50–150% in 10% steps; clicking the percentage resets to 100%; Ctrl/Cmd + wheel zooms (use a
  native `wheel` listener with `{ passive: false }`; React's `onWheel` cannot `preventDefault`).
- Drag maths divides pointer deltas by the zoom level.
- Keyboard shortcuts must ignore key presses inside inputs and open dialogs.
- Units: centimetres in the UI and the domain; convert to metres only inside the 3D scene.

### Room editor (`/planner/[id]`, `/shared/[token]`)

- Root class `.room-editor` (not `.editor`, which the landing preview uses). Styles live in the
  "Live room editor" section of `globals.css`.
- One R3F scene, three cameras: 2D = orthographic top-down, 3D = orbit, Walk = first person at 160 cm.
  Split shows 2D and 3D side by side, sharing the same store (selection stays in sync).
- 3D uses a **dollhouse cutaway**: walls between the camera and the room fade to 14% opacity.
- Labels over the scene are `.scene-chip` pills (drei `<Html>`): default white, `--selected` teal,
  `--measure` ink (wall lengths, the wall being drawn), `--gap` pale teal (distance to walls).
- Placeholders are true-size boxes with dashed edges; edge colour = fit status (fail red, tight amber,
  selected teal). Never show a model at anything other than its confirmed W × D × H.
- Tool keys: V select, L wall, E door, N window, O opening (2D/Split only); R rotates 15°; arrows nudge.
- W A S D (held) pan the 2D view at a constant on-screen speed; that is why walls and doors are not on W and D.
  In 3D they move the camera and its orbit target across the floor, relative to where the camera faces
  (Shift = faster). In Split they move whichever pane was last clicked into (2D at first); that pane gets a thin
  teal frame.
- Each 2D / 3D view has a round `.view-reset` button (looped-arrow `reset` icon) at its top right that puts
  the camera back to its default framing of the room.
- Every editor toolbar (room, house, furniture item, new furniture, space builder) starts with **Select**
  (cursor icon, V), and it is the tool that is on by default: click a wall, door, room or item to edit it in
  Properties; nothing moves. **Select and drag** (hand, G) also drags items and rooms in 2D and shows the
  move arrows in 3D. Esc and right-click leave a drawing tool for Select.
- Drawing and placing tools stay on after each use (several walls, doors or windows in a row). Esc or a
  right-click on the canvas goes back to select.
- Drawing walls: closing a chain back on its first point (3+ walls) makes it a room ("Room N") and selects it.
- A selected room colours all of its walls teal and tints its floor, so it never looks like a single wall.
- Add furniture → **Catalogue** lists presets an administrator added (category chips + search). Placing one links
  the item to the preset (itemId), so the model is shared; project saves can never change a preset.
- **Catalogue admin** (`/app/catalogue`, in the sidebar's own "Administrator" subsection, shown only to the
  administrator): a table report of all furniture (catalogue presets and items users added) with filters for
  search (name, seller, remark), source, category, 3D model and price range (no "Used in" column), sortable columns, rows that open the item in the focused furniture editor (catalogue items at `/app/catalogue/[id]`, saving back to the catalogue; user items in their room's `/planner/[id]/furniture/[itemId]`), and "+ Add furniture" (dialog: name, category,
  true W × D × H, optional price, seller link, photo, .glb). Catalogue rows can be removed. Administrators are accounts with role 'admin' in public.profiles; the demo account is one. Removing hides a preset from the
  catalogue; rooms that use it keep it.
- **Preset rooms / houses** (`/app/catalogue/rooms`, `/app/catalogue/houses`, nested under the collapsible
  "Catalogue" group in the Administrator subsection; the group header is styled exactly like a sidebar link).
  "+ Add preset" makes an empty **Draft** and opens it in the planner. Presets never autosave: the top bar
  shows **Save** instead of Share, and the first Save publishes the preset to every user's Suggested section
  (cards show Draft / Published). Each preset card has the same ⋯ menu as project cards: Open, Rename,
  Duplicate (the copy is a draft), Publish / Unpublish, Delete preset. Suggested cards (dashboard, above Rooms) show the plan preview like project cards.
- **Toasts**: every action that changes data (create, rename, duplicate, delete, save, publish) confirms with a
  toast (`useToast` in `ui/toast.tsx` on pages, `NoticeToast` in the editor); failures without an open dialog
  use an error toast.
- **Categories admin** (`/app/categories`, under Furniture catalogue in the Administrator subsection): the
  categories table from the database (`furniture_categories`, migration 0008) as a table report (§9a) with each
  category's catalogue item count. "+ Add category" adds one; Edit (row click or ⋯) renames it, and its
  catalogue items move to the new name. Names are unique regardless of case. The catalogue's category filter
  and its Add / Edit dialog list these categories, and presets can only be filed under one of them.
- Walls have an optional paint colour (Properties > Colour: 8 preset swatches, a custom picker, "apply to the
  whole room"). It shows in 3D and walk; 2D keeps dark plan walls. In 3D a selected wall keeps its colour and
  gets a teal glow instead of turning teal, so the paint stays visible while picking.
- Selecting: click selects a wall, item or opening; double-clicking a wall selects its whole room, and the
  room's Properties show its inside W × D × H (the top-left inside corner stays put on resize).
- Moving furniture: drag the item in 2D; in 3D use the move gizmo on the selected item (red X, green Y,
  blue Z = height, matching the Position fields). Dragging the item body in 3D does nothing.
- Walk mode has no start dialog: clicking the view captures the mouse; a `.walk-hint` pill shows the keys.
- Transient feedback uses `NoticeToast` (from `workspace.tsx`), rendered as `.editor-toast` fixed at
  the bottom-centre of every workspace. It is driven by `editorStore.notify(kind, text)`:
  - `"info"` — green tick, auto-dismisses after 4.5 s, `role="status"`.
  - `"error"` — amber `!`, auto-dismisses after 6 s, `role="alert"` (screen readers announce it).
  - A dismiss `×` button is always shown. The same `NoticeToast` component is used in the room
    editor, the furniture workspace and the new-furniture workspace.
  - **When to use:** save confirmation ("Saved "Sofa" at 200 × 90 × 85 cm"), model attachment,
    any recoverable error that shouldn't block the UI with a dialog.
- Two-option toggles inside panels use `.segmented` with `aria-pressed`.
- Missing backend keys are shown honestly in the left panel's `.service-note` ("Demo setup"), never hidden.

### Sign in (`/login`) and sign up (`/signup`)

Split screen: inverse brand panel with a line-diagram room on the left, a single white form card on
the right. Sign in offers the demo account (credentials with a "Fill in" action) and links to
"Create an account". Sign up asks for name, email and a password of at least 8 characters, then
signs the new user straight in. Each user sees only their own rooms, houses and furniture; the
catalogue and published Suggested presets are shared. The sidebar card, greeting and top-bar avatar
show the signed-in user.

## 11. Motion

- Default transition: `160ms ease` on background, border, shadow and transform.
- Hover lift: `translateY(-1px)`; press: `scale(.98)`.
- Entrances are short (`item-in`: fade + 8px rise). Progress uses `100ms linear`.
- No decorative looping animation except progress/pulse indicators for work in progress
  (`.spinner`, the indeterminate `.progress-track--indeterminate`, the Hi3D scan line).

## 12. Responsive

| Breakpoint | Behaviour |
|---|---|
| ≤1050px | Header nav collapses to a 44px menu button opening a full-screen menu; multi-column marketing grids reflow |
| ≤720px | `.shell` margin 16px; hero 66px; CTA groups stack; app sidebars become bottom navigation; dense property panels become sheets or separate steps |

Never fix a mobile layout by shrinking text below the type scale.

## 13. Accessibility checklist

- WCAG AA contrast for all text, including chips and labels drawn over the canvas.
- Visible focus on every control (global `:focus-visible` teal ring; don't remove it).
- Status = icon + text. Icon-only buttons have `aria-label`.
- Touch targets ≥ 44px. Dialogs: `role="dialog"`, `aria-modal`, Esc closes.
- Toggle buttons expose state (`aria-pressed`, `aria-expanded`, `aria-selected`).
- Live numbers that update on their own (generation %) use `aria-live="polite"`.

## 14. Copy and sample content

- Malaysian context: RM prices, Malaysian place names, seller names such as Seri Perabot, Jati Muar Living.
- Show BM strings in places that must cope with longer text (room names like "Bilik tidur utama", QR tags).
- Use the same room and furniture across the hero, mobile and desktop editors:
  "Living room — Condo, Cheras" (4.2 × 3.4 m, ceiling 2.7 m), "3-seater fabric sofa — RM 1,299 — 200 × 88 × 82 cm".
- Real copy only, never lorem ipsum.

## 15. Known gaps in the current UI

These existing screens don't yet meet the rules above. Fix them when you touch them; don't copy them:

- Side-panel and dialog inputs are 34–41px tall (target 44px).
- The landing editor preview uses 8–10px text; that is acceptable only because it's a scaled-down
  screenshot inside the browser frame.
- Several legacy button classes duplicate `.app-button--primary`; migrate to `.app-button`.
- Some styles are overridden in later sections of `globals.css` ("Signed-in product surface",
  "Shared editor chrome", "Unified public experience"). Read a selector's later overrides before changing it.
