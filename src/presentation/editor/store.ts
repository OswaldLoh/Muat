import { temporal } from 'zundo'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { checkFit, type FitReport } from '@/domain/fit-check/fit-check'
import type { Furniture, MountKind, Opening, Placement, Plan, Wall } from '@/domain/plan/plan'
import {
  addFurniture,
  addOpening,
  addRoomRecord,
  addWall,
  attachModel,
  emptyPlan,
  removeFurniture,
  removeOpening,
  removeWall,
  resizeFurniture,
  rotateFurniture,
  moveFurniture,
  setFurnitureElevation,
  setFurniturePlacement,
  setFurnitureLocked,
  updateOpening,
  updateWall,
} from '@/domain/plan/plan-operations'
import { rectangularRoom, type RectangularRoomInput } from '@/domain/plan/room-templates'
import { addRoomToHouse, mergeRoomInto, moveRoom, removeRoom, renameRoom } from '@/domain/plan/rooms'
import type { ProjectKind } from '@/domain/project/project'
import { findFreeSpot, snapAngle } from '@/domain/plan/snapping'
import type { Dimensions } from '@/domain/shared/dimensions'
import { DomainError } from '@/domain/shared/errors'
import type { Vec2 } from '@/domain/shared/vec2'
import { defaultMountElevation, findWallSpot } from '@/domain/plan/wall-mount'
import { newId } from './ids'

/**
 * Editor state. The plan is the single source of truth and every edit goes through a pure
 * domain operation, so undo/redo (zundo) is just a history of Plan values.
 */

export type Selection = { kind: 'wall' | 'opening' | 'furniture' | 'room'; id: string } | null
export type Tool = 'select' | 'move' | 'resize' | 'wall' | 'door' | 'window' | 'opening'
export type ViewMode = '2d' | '3d' | 'split' | 'walk'
export type SaveState = 'saved' | 'dirty' | 'saving' | 'error'
export type JobState = { status: 'pending'; step: string | null } | { status: 'ready' } | { status: 'failed'; reason: string }
export type Notice = { kind: 'error' | 'info'; text: string; id: number }
/** Hi3D request state for an item before (or instead of) a job id: sending, or refused with a reason. */
export type ItemGen = { status: 'starting' } | { status: 'error'; reason: string }

export type EditorState = {
  projectId: string | null
  kind: ProjectKind
  name: string
  plan: Plan
  /** Shared links open the editor read-only. */
  readOnly: boolean
  /**
   * Set when an administrator opens a preset room/house. Presets never autosave: they are written
   * only when the administrator presses Save, which also publishes a draft to users' Suggested.
   */
  preset: { description: string | null; published: boolean } | null
  /** Transient plan while dragging; committed as one undo step on release. */
  preview: Plan | null
  selection: Selection
  tool: Tool
  viewMode: ViewMode
  snap: boolean
  focus: { point: Vec2; id: number } | null
  notice: Notice | null
  jobs: Record<string, JobState>
  saveState: SaveState
  itemGen: Record<string, ItemGen>
  /** True while a furniture drag is in progress (cameras pause their own controls). */
  dragging: boolean

  load: (input: {
    projectId: string | null
    kind?: ProjectKind
    name: string
    plan: Plan
    readOnly: boolean
    preset?: { description: string | null; published: boolean } | null
  }) => void
  setPreset: (preset: { description: string | null; published: boolean } | null) => void
  setName: (name: string) => void
  /** Runs a domain operation; domain errors become a notice instead of crashing the editor. */
  apply: (op: (plan: Plan) => Plan) => boolean
  addRoom: (input: RectangularRoomInput) => void
  /** House editor: adds a room beside the existing ones and selects it. */
  addHouseRoom: (input: RectangularRoomInput) => void
  /** House editor: copies a whole pre-built room (another project's plan) in beside the existing ones. */
  addExistingRoom: (plan: Plan, name: string) => boolean
  renameRoomTo: (roomId: string, name: string) => void
  /**
   * Live edit: shows the result immediately (as a preview) while typing or dragging. commitPreview
   * makes it one undo step; setPreview(null) cancels. Invalid intermediate values are ignored.
   */
  previewEdit: (op: (plan: Plan) => Plan) => void
  addWallSegment: (a: Vec2, b: Vec2) => string | null
  /**
   * Draws the wall that closes a chain back to its first point and turns the chain's walls into a
   * named room, as one undo step. Selects the new room.
   */
  closeWallChain: (a: Vec2, b: Vec2, chainWallIds: readonly string[]) => boolean
  placeOpening: (kind: Opening['kind'], wallId: string, offset: number) => void
  changeWall: (wall: Wall) => void
  changeOpening: (opening: Opening) => void
  addItem: (input: NewFurniture) => string | null
  duplicateItem: (id: string) => void
  moveItem: (id: string, position: Vec2) => void
  rotateItem: (id: string, rotationDeg: number) => void
  rotateBy: (id: string, deltaDeg: number) => void
  resizeItem: (id: string, dims: Dimensions) => void
  setElevation: (id: string, elevation: number) => void
  setPlacement: (id: string, placement: Placement, kind?: MountKind) => void
  toggleLock: (id: string) => void
  renameItem: (id: string, patch: Partial<Pick<Furniture, 'name' | 'priceRM' | 'category' | 'remark' | 'sourceImageUrl'>>) => void
  attachItemModel: (id: string, modelUrl: string) => void
  setItemJob: (id: string, generationJobId: string | null) => void
  removeSelected: () => void
  setPreview: (plan: Plan | null) => void
  commitPreview: () => void
  setDragging: (dragging: boolean) => void
  select: (selection: Selection) => void
  setTool: (tool: Tool) => void
  setViewMode: (mode: ViewMode) => void
  setSnap: (snap: boolean) => void
  focusOn: (point: Vec2) => void
  notify: (kind: Notice['kind'], text: string) => void
  clearNotice: () => void
  setJob: (jobId: string, state: JobState) => void
  setSaveState: (state: SaveState) => void
  setItemGen: (furnitureId: string, state: ItemGen | null) => void
}

export type NewFurniture = {
  name: string
  dims: Dimensions
  modelUrl?: string | null
  sourceImageUrl?: string | null
  priceRM?: number | null
  sellerUrl?: string | null
  category?: string | null
  remark?: string | null
  generationJobId?: string | null
  /** Library entry being reused (My furniture); omitted for a brand-new item. */
  itemId?: string | null
  position?: Vec2
  rotationDeg?: number
  placement?: Placement
  mountKind?: MountKind | null
  /** Height of the base above the floor; wall items default to their kind's usual height. */
  elevation?: number
}

const DEFAULT_WALL = { thickness: 10, height: 270 }
const OPENING_DEFAULTS: Record<Opening['kind'], { width: number; height: number; sill: number }> = {
  door: { width: 80, height: 210, sill: 0 },
  window: { width: 120, height: 120, sill: 90 },
  opening: { width: 90, height: 210, sill: 0 },
}

let noticeId = 0
let focusId = 0

export const editorStore = createStore<EditorState>()(
  temporal(
    (set, get) => {
      const apply = (op: (plan: Plan) => Plan): boolean => {
        if (get().readOnly) return false
        try {
          const plan = op(get().plan)
          set({ plan, saveState: 'dirty' })
          return true
        } catch (error) {
          if (error instanceof DomainError) {
            get().notify('error', error.message)
            return false
          }
          throw error
        }
      }

      const furniture = (id: string) => get().plan.furniture.find(f => f.id === id)

      return {
        projectId: null,
        kind: 'room',
        name: '',
        plan: emptyPlan(),
        readOnly: false,
        preset: null,
        preview: null,
        selection: null,
        tool: 'select',
        viewMode: '3d',
        snap: true,
        focus: null,
        notice: null,
        jobs: {},
        saveState: 'saved',
        itemGen: {},
        dragging: false,

        setPreset: preset => set({ preset }),

        load: ({ projectId, kind = 'room', name, plan, readOnly, preset = null }) => {
          set({
            projectId,
            kind,
            name,
            plan,
            readOnly,
            preset,
            preview: null,
            selection: null,
            tool: 'select',
            viewMode: plan.walls.length === 0 && !readOnly ? '2d' : '3d',
            jobs: {},
            itemGen: {},
            saveState: 'saved',
            notice: null,
          })
          editorStore.temporal.getState().clear()
        },

        setName: name => {
          if (get().readOnly) return
          set({ name, saveState: 'dirty' })
        },

        apply,

        addRoom: input => {
          if (apply(plan => {
            const room = rectangularRoom({ name: get().name || 'Room', ...input }, newId)
            return { ...room, furniture: plan.furniture, scan: plan.scan }
          })) set({ selection: null, tool: 'select' })
        },

        addHouseRoom: input => {
          let roomId: string | null = null
          const ok = apply(plan => {
            const added = addRoomToHouse(plan, input, newId)
            roomId = added.roomId
            return added.plan
          })
          if (ok && roomId) set({ selection: { kind: 'room', id: roomId }, tool: 'select' })
        },

        addExistingRoom: (sourcePlan, name) => {
          let roomId: string | null = null
          const ok = apply(plan => {
            const added = mergeRoomInto(plan, sourcePlan, name, newId)
            roomId = added.roomId
            return added.plan
          })
          if (ok && roomId) set({ selection: { kind: 'room', id: roomId }, tool: 'select' })
          return ok
        },

        renameRoomTo: (roomId, name) => void apply(plan => renameRoom(plan, roomId, name)),

        previewEdit: op => {
          if (get().readOnly) return
          try {
            set({ preview: op(get().plan) })
          } catch (error) {
            if (!(error instanceof DomainError)) throw error
          }
        },

        addWallSegment: (a, b) => {
          const id = newId()
          const height = get().plan.walls[0]?.height ?? DEFAULT_WALL.height
          return apply(plan => addWall(plan, { id, a, b, thickness: DEFAULT_WALL.thickness, height })) ? id : null
        },

        closeWallChain: (a, b, chainWallIds) => {
          const wallId = newId()
          const roomId = newId()
          const height = get().plan.walls[0]?.height ?? DEFAULT_WALL.height
          const ok = apply(plan => {
            const walled = addWall(plan, { id: wallId, a, b, thickness: DEFAULT_WALL.thickness, height })
            const name = `Room ${(plan.rooms ?? []).length + 1}`
            return addRoomRecord(walled, { id: roomId, name, wallIds: [...chainWallIds, wallId] })
          })
          if (ok) set({ selection: { kind: 'room', id: roomId }, tool: 'select' })
          return ok
        },

        placeOpening: (kind, wallId, offset) => {
          const d = OPENING_DEFAULTS[kind]
          const id = newId()
          const wall = get().plan.walls.find(w => w.id === wallId)
          const height = wall ? Math.min(d.height, wall.height - d.sill - 1) : d.height
          const ok = apply(plan =>
            addOpening(plan, {
              id,
              wallId,
              kind,
              offset: Math.max(0, Math.round(offset)),
              width: d.width,
              height,
              sill: d.sill,
              ...(kind === 'door' ? { swing: { side: 'in' as const, hinge: 'start' as const } } : {}),
            }),
          )
          if (ok) set({ selection: { kind: 'opening', id } })
        },

        changeWall: wall => void apply(plan => updateWall(plan, wall)),
        changeOpening: opening => void apply(plan => updateOpening(plan, opening)),

        addItem: input => {
          const id = newId()
          const wall = input.placement === 'wall'
          const ok = apply(plan => {
            const kind = wall ? (input.mountKind ?? 'other') : null
            const elevation = wall ? (input.elevation ?? defaultMountElevation(kind!, input.dims.h, Math.max(0, ...plan.walls.map(w => w.height)) || 270)) : (input.elevation ?? 0)
            let position = input.position
            let rotationDeg = input.rotationDeg ?? 0
            if (wall && !position) {
              const pose = findWallSpot(plan, input.dims, elevation)
              if (!pose) throw new DomainErrorLike('Draw the walls first, then hang this item on one')
              position = pose.position
              rotationDeg = pose.rotationDeg
            }
            return addFurniture(plan, {
              id,
              name: input.name.trim() || 'Furniture',
              dims: input.dims,
              position: position ?? findFreeSpot(plan, input.dims),
              rotationDeg,
              elevation,
              locked: false,
              modelUrl: input.modelUrl ?? null,
              generationJobId: input.generationJobId ?? null,
              sourceImageUrl: input.sourceImageUrl ?? null,
              priceRM: input.priceRM ?? null,
              sellerUrl: input.sellerUrl ?? null,
              placement: wall ? 'wall' : 'floor',
              mountKind: kind,
              ...(input.category ? { category: input.category, remark: input.remark ?? null } : {}),
              ...(input.itemId ? { itemId: input.itemId } : {}),
            })
          })
          if (!ok) return null
          set({ selection: { kind: 'furniture', id } })
          return id
        },

        duplicateItem: id => {
          const item = furniture(id)
          if (!item) return
          get().addItem({
            ...item,
            name: item.name,
            // A wall item finds its own free spot on a wall; a floor item shifts aside.
            position: item.placement === 'wall' ? undefined : { x: item.position.x + 20, y: item.position.y + 20 },
          })
        },

        moveItem: (id, position) => void apply(plan => moveFurniture(plan, id, position)),
        rotateItem: (id, rotationDeg) => void apply(plan => rotateFurniture(plan, id, rotationDeg)),
        rotateBy: (id, delta) => {
          const item = furniture(id)
          if (item) get().rotateItem(id, snapAngle(item.rotationDeg + delta, Math.abs(delta)))
        },
        resizeItem: (id, dims) => void apply(plan => resizeFurniture(plan, id, dims)),
        setPlacement: (id, placement, kind) => {
          void apply(plan => setFurniturePlacement(plan, id, placement, { kind }))
        },
        setElevation: (id, elevation) => void apply(plan => setFurnitureElevation(plan, id, elevation)),
        toggleLock: id => {
          const item = furniture(id)
          if (item) apply(plan => setFurnitureLocked(plan, id, !item.locked))
        },
        renameItem: (id, patch) =>
          void apply(plan => {
            if (!plan.furniture.some(f => f.id === id)) return plan
            const name = patch.name !== undefined ? patch.name.trim() : undefined
            if (name === '') throw new DomainErrorLike('Name cannot be empty')
            return {
              ...plan,
              furniture: plan.furniture.map(f => (f.id === id ? { ...f, ...patch, ...(name ? { name } : {}) } : f)),
            }
          }),
        attachItemModel: (id, modelUrl) => {
          // Allowed on shared/read-only plans too would be wrong; normal apply keeps that rule.
          void apply(plan => (plan.furniture.some(f => f.id === id) ? attachModel(plan, id, modelUrl) : plan))
        },
        setItemJob: (id, generationJobId) =>
          void apply(plan => ({
            ...plan,
            furniture: plan.furniture.map(f => (f.id === id ? { ...f, generationJobId } : f)),
          })),

        removeSelected: () => {
          const sel = get().selection
          if (!sel) return
          const ok = apply(plan =>
            sel.kind === 'wall'
              ? removeWall(plan, sel.id)
              : sel.kind === 'opening'
                ? removeOpening(plan, sel.id)
                : sel.kind === 'room'
                  ? removeRoom(plan, sel.id)
                  : removeFurniture(plan, sel.id),
          )
          if (ok) set({ selection: null })
        },

        setPreview: preview => set({ preview }),
        commitPreview: () => {
          const { preview, plan } = get()
          if (preview && preview !== plan) set({ plan: preview, preview: null, saveState: 'dirty' })
          else set({ preview: null })
        },
        setDragging: dragging => set({ dragging }),

        select: selection => set({ selection }),
        setTool: tool =>
          set({
            tool,
            selection: tool === 'select' || tool === 'move' || tool === 'resize' ? get().selection : null,
          }),
        setViewMode: viewMode => set({ viewMode, tool: viewMode === '2d' || viewMode === 'split' ? get().tool : 'select' }),
        setSnap: snap => set({ snap }),
        focusOn: point => set({ focus: { point, id: ++focusId } }),
        notify: (kind, text) => set({ notice: { kind, text, id: ++noticeId } }),
        clearNotice: () => set({ notice: null }),
        setJob: (jobId, state) => set({ jobs: { ...get().jobs, [jobId]: state } }),
        setSaveState: saveState => set({ saveState }),
        setItemGen: (id, state) => {
          const next = { ...get().itemGen }
          if (state) next[id] = state
          else delete next[id]
          set({ itemGen: next })
        },
      }
    },
    {
      partialize: state => ({ plan: state.plan }),
      equality: (past, current) => past.plan === current.plan,
      limit: 100,
    },
  ),
)

/** Raised for UI-level rule breaks so they surface as notices like domain errors. */
class DomainErrorLike extends DomainError {}

export function useEditor<T>(selector: (state: EditorState) => T): T {
  return useStore(editorStore, selector)
}

export function undo() {
  editorStore.temporal.getState().undo()
  editorStore.setState({ saveState: 'dirty', preview: null })
  dropStaleSelection()
}

export function redo() {
  editorStore.temporal.getState().redo()
  editorStore.setState({ saveState: 'dirty', preview: null })
  dropStaleSelection()
}

export function useHistory() {
  const canUndo = useStore(editorStore.temporal, s => s.pastStates.length > 0)
  const canRedo = useStore(editorStore.temporal, s => s.futureStates.length > 0)
  return { canUndo, canRedo, undo, redo }
}

function dropStaleSelection() {
  const { selection, plan } = editorStore.getState()
  if (!selection) return
  const exists =
    selection.kind === 'wall'
      ? plan.walls.some(w => w.id === selection.id)
      : selection.kind === 'opening'
        ? plan.openings.some(o => o.id === selection.id)
        : selection.kind === 'room'
          ? (plan.rooms ?? []).some(r => r.id === selection.id)
          : plan.furniture.some(f => f.id === selection.id)
  if (!exists) editorStore.setState({ selection: null })
}

/** The plan to draw: the drag preview while dragging, otherwise the committed plan. */
export const usePlan = () => useEditor(s => s.preview ?? s.plan)

/** Moves a room by a delta as a live preview (drag or typing); commitPreview finishes it. */
export const previewRoomMove = (roomId: string, delta: Vec2) =>
  editorStore.getState().previewEdit(plan => moveRoom(plan, roomId, delta))

const fitCache = new WeakMap<Plan, FitReport>()

/** Fit check is pure and cached per plan value, so many components can ask for it cheaply. */
export function fitFor(plan: Plan): FitReport {
  let report = fitCache.get(plan)
  if (!report) {
    report = checkFit(plan)
    fitCache.set(plan, report)
  }
  return report
}

export const useFit = () => fitFor(usePlan())
