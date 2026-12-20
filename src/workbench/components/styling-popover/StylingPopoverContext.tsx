import React, { createContext, useContext, useMemo, useRef, useSyncExternalStore } from "react"

type StylingPopoverStore = {
  getActiveField: () => string | null
  setActiveField: (fieldName: string | null) => void
  subscribe: (listener: () => void) => () => void
}

const StylingPopoverStoreContext = createContext<StylingPopoverStore | null>(null)

export const StylingPopoverProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const activeFieldRef = useRef<string | null>(null)
  const listenersRef = useRef(new Set<() => void>())

  const store = useMemo<StylingPopoverStore>(
    () => ({
      getActiveField: () => activeFieldRef.current,
      setActiveField: (fieldName: string | null) => {
        if (activeFieldRef.current === fieldName) return
        activeFieldRef.current = fieldName
        for (const listener of listenersRef.current) {
          listener()
        }
      },
      subscribe: (listener: () => void) => {
        listenersRef.current.add(listener)
        return () => {
          listenersRef.current.delete(listener)
        }
      },
    }),
    [],
  )

  return (
    <StylingPopoverStoreContext.Provider value={store}>
      {children}
    </StylingPopoverStoreContext.Provider>
  )
}

const NOOP_SUBSCRIBE = () => () => {}

export function useIsFieldPopoverOpen(fieldName: string): boolean {
  const store = useContext(StylingPopoverStoreContext)
  return useSyncExternalStore(
    store ? store.subscribe : NOOP_SUBSCRIBE,
    () => (store ? store.getActiveField() === fieldName : false),
    () => false,
  )
}

export function useSetActivePopoverField(): ((fieldName: string | null) => void) | null {
  const store = useContext(StylingPopoverStoreContext)
  return store ? store.setActiveField : null
}
