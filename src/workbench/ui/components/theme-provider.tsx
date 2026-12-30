import * as React from "react"

export type Theme = "dark" | "light" | "system"
type ResolvedTheme = "dark" | "light"

type ThemeProviderProps = {
  children: React.ReactNode
  theme?: Theme
  defaultTheme?: Theme
  scope?: HTMLElement
  storageKey?: string
  disableTransitionOnChange?: boolean
}

type ThemeProviderState = {
  theme: Theme
  setTheme: (theme: Theme) => void
}

const COLOR_SCHEME_QUERY = "(prefers-color-scheme: dark)"
const THEME_VALUES: Theme[] = ["dark", "light", "system"]

const ThemeProviderContext = React.createContext<ThemeProviderState | undefined>(undefined)

const PortalOwnerContext = React.createContext<string | undefined>(undefined)
export function usePortalOwner() {
  return React.useContext(PortalOwnerContext)
}

const PortalThemeContext = React.createContext<string | undefined>(undefined)
export function usePortalTheme() {
  return React.useContext(PortalThemeContext)
}

function isTheme(value: string | null): value is Theme {
  if (value === null) {
    return false
  }

  return THEME_VALUES.includes(value as Theme)
}

function getSystemTheme(): ResolvedTheme {
  if (window.matchMedia?.(COLOR_SCHEME_QUERY).matches) {
    return "dark"
  }

  return "light"
}

function subscribeToSystemTheme(notify: () => void) {
  if (!window.matchMedia) return () => {}
  const media = window.matchMedia(COLOR_SCHEME_QUERY)
  media.addEventListener("change", notify)
  return () => media.removeEventListener("change", notify)
}

function getLocalStorageSafe(): Storage | null {
  if (typeof window === "undefined") {
    return null
  }
  try {
    return window.localStorage
  } catch {
    // Restricted environments (private browsing / sandboxed iframes) deny storage access.
    return null
  }
}

function readStoredTheme(storageKey: string): string | null {
  const storage = getLocalStorageSafe()
  if (!storage) {
    return null
  }
  try {
    return storage.getItem(storageKey)
  } catch {
    // Ignore storage read failures in restricted contexts.
    return null
  }
}

function writeStoredTheme(storageKey: string, nextTheme: Theme): void {
  const storage = getLocalStorageSafe()
  if (!storage) {
    return
  }
  try {
    storage.setItem(storageKey, nextTheme)
  } catch {
    // Ignore storage quota or permission errors.
  }
}

function disableTransitionsTemporarily(): () => void {
  const style = document.createElement("style")
  style.appendChild(
    document.createTextNode(
      "*,*::before,*::after{-webkit-transition:none!important;transition:none!important}",
    ),
  )
  document.head.appendChild(style)
  window.getComputedStyle(document.body)

  let outerFrameId = 0
  let innerFrameId = 0
  outerFrameId = requestAnimationFrame(() => {
    innerFrameId = requestAnimationFrame(() => {
      style.remove()
    })
  })

  return () => {
    if (outerFrameId !== 0) {
      cancelAnimationFrame(outerFrameId)
    }
    if (innerFrameId !== 0) {
      cancelAnimationFrame(innerFrameId)
    }
    style.remove()
  }
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  if (target.isContentEditable) {
    return true
  }

  const editableParent = target.closest("input, textarea, select, [contenteditable='true']")
  if (editableParent) {
    return true
  }

  return false
}

export function ThemeProvider({
  children,
  theme: controlledTheme,
  defaultTheme = "system",
  scope,
  storageKey = "mapseek-design:embedded:theme",
  disableTransitionOnChange = true,
}: ThemeProviderProps) {
  const [uncontrolledTheme, setThemeState] = React.useState<Theme>(() => {
    const storedTheme = readStoredTheme(storageKey)
    if (isTheme(storedTheme)) {
      return storedTheme
    }

    return defaultTheme
  })
  const theme = controlledTheme ?? uncontrolledTheme
  const systemTheme = React.useSyncExternalStore(subscribeToSystemTheme, getSystemTheme)
  const resolvedTheme = theme === "system" ? systemTheme : theme
  const portalTheme = scope ? `mapseek-theme ${resolvedTheme}` : undefined
  const setTheme = React.useCallback(
    (nextTheme: Theme) => {
      if (controlledTheme !== undefined) return
      writeStoredTheme(storageKey, nextTheme)
      setThemeState(nextTheme)
    },
    [controlledTheme, storageKey],
  )

  React.useLayoutEffect(() => {
    if (!scope) return
    const light = scope.classList.contains("light")
    const dark = scope.classList.contains("dark")
    return () => {
      scope.classList.toggle("light", light)
      scope.classList.toggle("dark", dark)
    }
  }, [scope])

  React.useLayoutEffect(() => {
    const root = scope ?? document.documentElement
    const cancelRestore = !scope && disableTransitionOnChange ? disableTransitionsTemporarily() : undefined
    root.classList.toggle("light", resolvedTheme === "light")
    root.classList.toggle("dark", resolvedTheme === "dark")
    return cancelRestore
  }, [scope, resolvedTheme, disableTransitionOnChange])

  React.useEffect(() => {
    if (controlledTheme !== undefined) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing ||
        (scope && (event.target as Element)?.closest?.("[data-workbench-root]") !== scope)) {
        return
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return
      }

      if (isEditableTarget(event.target)) {
        return
      }

      if (!event.shiftKey || event.key.toLowerCase() !== "d") {
        return
      }

      event.preventDefault()
      setTheme(resolvedTheme === "dark" ? "light" : "dark")
    }

    window.addEventListener("keydown", handleKeyDown)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [controlledTheme, scope, resolvedTheme, setTheme])

  React.useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      const storage = getLocalStorageSafe()
      if (!storage || event.storageArea !== storage) {
        return
      }

      if (event.key !== storageKey) {
        return
      }

      if (isTheme(event.newValue)) {
        setThemeState(event.newValue)
        return
      }

      setThemeState(defaultTheme)
    }

    window.addEventListener("storage", handleStorageChange)

    return () => {
      window.removeEventListener("storage", handleStorageChange)
    }
  }, [defaultTheme, storageKey])

  const value = React.useMemo(
    () => ({
      theme,
      setTheme,
    }),
    [theme, setTheme],
  )

  return (
    <ThemeProviderContext.Provider value={value}>
      <PortalOwnerContext.Provider value={scope?.dataset.workbenchRoot}>
        <PortalThemeContext.Provider value={portalTheme}>{children}</PortalThemeContext.Provider>
      </PortalOwnerContext.Provider>
    </ThemeProviderContext.Provider>
  )
}

export const useTheme = () => {
  const context = React.useContext(ThemeProviderContext)

  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider")
  }

  return context
}

const NOOP_THEME: ThemeProviderState = { theme: "system", setTheme: () => {} }

/** Theme accessor for chrome that may render outside the provider (tests, previews). */
export const useOptionalTheme = (): ThemeProviderState =>
  React.useContext(ThemeProviderContext) ?? NOOP_THEME
