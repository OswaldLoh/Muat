import { beforeEach, describe, expect, it } from 'vitest'
import { emptyPlan, moveFurniture } from '@/domain/plan/plan-operations'
import { dimensions } from '@/domain/shared/dimensions'
import { editorStore } from './store'

const state = () => editorStore.getState()
const history = () => editorStore.temporal.getState()

describe('editor store', () => {
  beforeEach(() => state().load({ projectId: 'p1', name: 'Living room', plan: emptyPlan(), readOnly: false }))

  it('adds a wall and undoes it', () => {
    state().addWallSegment({ x: 0, y: 0 }, { x: 400, y: 0 })
    expect(state().plan.walls).toHaveLength(1)
    history().undo()
    expect(state().plan.walls).toHaveLength(0)
    history().redo()
    expect(state().plan.walls).toHaveLength(1)
  })

  it('turns domain errors into a notice and leaves the plan unchanged', () => {
    state().addWallSegment({ x: 0, y: 0 }, { x: 0, y: 0 })
    expect(state().plan.walls).toHaveLength(0)
    expect(state().notice?.kind).toBe('error')
  })

  it('records a whole drag as one undo step', () => {
    state().addRoom({ width: 420, depth: 340, height: 270 })
    const id = state().addItem({ name: 'Sofa', dims: dimensions(200, 88, 82) })!
    const before = state().plan.furniture[0].position
    const pastBefore = history().pastStates.length
    for (const x of [100, 120, 140]) state().setPreview(moveFurniture(state().plan, id, { x, y: 100 }))
    state().commitPreview()
    expect(history().pastStates.length).toBe(pastBefore + 1)
    history().undo()
    expect(state().plan.furniture[0].position).toEqual(before)
  })

  it('refuses edits on a read-only (shared) plan', () => {
    state().load({ projectId: null, name: 'Shared', plan: emptyPlan(), readOnly: true })
    state().addWallSegment({ x: 0, y: 0 }, { x: 400, y: 0 })
    expect(state().plan.walls).toHaveLength(0)
  })

  it('places new furniture in a free spot inside the room', () => {
    state().addRoom({ width: 420, depth: 340, height: 270, withDoor: true })
    state().addItem({ name: 'Sofa', dims: dimensions(200, 88, 82) })
    expect(state().plan.furniture[0].position).toEqual({ x: 210, y: 170 })
  })
})
