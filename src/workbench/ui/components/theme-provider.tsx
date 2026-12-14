import * as React from "react"

type Theme = "dark" | "light" | "system"
type ResolvedTheme = "dark" | "light"

type ThemeProviderProps = {
  children: React.ReactNode
  defaultTheme?: Theme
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

function isTheme(value: string | null): value is Theme {
  if (value === null) {
    return false
  }

  return THEME_VALUES.includes(value as Theme)
}

function getSystemTheme(): ResolvedTheme {
  if (window.matchMedia(COLOR_SCHEME_QUERY).matches) {
    return "dark"
  }

  return "light"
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
  defaultTheme = "system",
  storageKey = "theme",
  disableTransitionOnChange = true,
}: ThemeProviderProps) {
  const [theme, setThemeState] = React.useState<Theme>(() => {
    const storedTheme = readStoredTheme(storageKey)
    if (isTheme(storedTheme)) {
      return storedTheme
    }

    return defaultTheme
  })
  const themeRef = React.useRef<Theme>(theme)

  React.useEffect(() => {
    themeRef.current = theme
  }, [theme])

  const setTheme = React.useCallback(
    (nextTheme: Theme) => {
      writeStoredTheme(storageKey, nextTheme)
      setThemeState(nextTheme)
    },
    [storageKey],
  )

  const applyTheme = React.useCallback(
    (nextTheme: Theme): (() => void) | undefined => {
      const root = document.documentElement
      const resolvedTheme = nextTheme === "system" ? getSystemTheme() : nextTheme
      const cancelRestore = disableTransitionOnChange ? disableTransitionsTemporarily() : undefined

      root.classList.remove("light", "dark")
      root.classList.add(resolvedTheme)

      return cancelRestore
    },
    [disableTransitionOnChange],
  )

  React.useEffect(() => {
    let cancelTransitionCleanup = applyTheme(theme)

    if (theme !== "system") {
      return () => {
        cancelTransitionCleanup?.()
      }
    }

    const mediaQuery = window.matchMedia(COLOR_SCHEME_QUERY)
    const handleChange = () => {
      cancelTransitionCleanup?.()
      cancelTransitionCleanup = applyTheme("system")
    }

    mediaQuery.addEventListener("change", handleChange)

    return () => {
      cancelTransitionCleanup?.()
      mediaQuery.removeEventListener("change", handleChange)
    }
  }, [theme, applyTheme])

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) {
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

      const currentTheme = themeRef.current
      const nextTheme: Theme =
        currentTheme === "dark"
          ? "light"
          : currentTheme === "light"
            ? "dark"
            : getSystemTheme() === "dark"
              ? "light"
              : "dark"

      setTheme(nextTheme)
    }

    window.addEventListener("keydown", handleKeyDown)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [setTheme])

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

  return <ThemeProviderContext.Provider value={value}>{children}</ThemeProviderContext.Provider>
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
