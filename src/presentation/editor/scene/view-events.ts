import { createStore } from 'zustand/vanilla'
import { useStore } from 'zustand'

/** View-only signals that are not part of the plan: "fit the room in view", walk position. */
type ViewEvents = {
  fitId: number
  requestFit: () => void
  /** Walk-mode pose for the minimap, in plan cm; yaw in radians (0 = looking towards -y). */
  walkPose: { x: number; y: number; yaw: number } | null
  setWalkPose: (pose: ViewEvents['walkPose']) => void
  /** Split view: the pane last clicked into, which receives W A S D. Starts on the 2D plan. */
  keyView: '2d' | '3d'
  setKeyView: (view: '2d' | '3d') => void
}

export const viewEvents = createStore<ViewEvents>()(set => ({
  fitId: 0,
  requestFit: () => set(s => ({ fitId: s.fitId + 1 })),
  walkPose: null,
  setWalkPose: walkPose => set({ walkPose }),
  keyView: '2d',
  setKeyView: keyView => set({ keyView }),
}))

export const useViewEvents = <T,>(selector: (s: ViewEvents) => T) => useStore(viewEvents, selector)

/** Shared mutable input for walk mode, written by keyboard and the touch joystick. */
export const walkInput = { forward: 0, right: 0, run: false, lookDX: 0, lookDY: 0 }
