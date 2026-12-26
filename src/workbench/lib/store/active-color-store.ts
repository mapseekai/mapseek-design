import { create, type StateCreator } from "zustand"

interface ActiveColorState {
  activeId: string | null
  activeColor: string | null
  setActiveColor: (id: string, color: string) => void
  updateColor: (color: string) => void
  clearActiveColor: () => void
}

const initialState: StateCreator<ActiveColorState> = (set) => ({
  activeId: null,
  activeColor: null,
  setActiveColor: (id, color) => set({ activeId: id, activeColor: color }),
  updateColor: (color) => set({ activeColor: color }),
  clearActiveColor: () => set({ activeId: null, activeColor: null }),
})

export function createActiveColorStore() {
  return create<ActiveColorState>(initialState)
}

export const useActiveColorStore = createActiveColorStore()
