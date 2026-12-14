import type { StyleSpecification } from "maplibre-gl"
import style, { parseImportedStyle } from "../style"
import { loadStyleUrl } from "../url"
import publicSources from "../../config/styles.json"
import type { StyleStorage, StyleSpecificationWithId } from "../definitions"

const storagePrefix = "mapseek-design"
const stylePrefix = "style"
const storageKeys = {
  latest: [storagePrefix, "latest_style"].join(":"),
  previous: [storagePrefix, "previous_style"].join(":"),
}

const defaultStyleUrl = publicSources[0].url

// Fetch a default style via URL and return it or a fallback style via callback
export function loadDefaultStyle(): Promise<StyleSpecificationWithId> {
  return loadStyleUrl(defaultStyleUrl)
}

// Return style ids and dates of all styles stored in local storage
function loadStoredStyles() {
  const styles = []
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i)
    if (key !== null && isStyleKey(key)) {
      styles.push(fromKey(key))
    }
  }
  return styles
}

function isStyleKey(key: string) {
  const parts = key.split(":")
  return parts.length === 3 && parts[0] === storagePrefix && parts[1] === stylePrefix
}

// Load style id from key
function fromKey(key: string) {
  if (!isStyleKey(key)) {
    throw new Error("Key is not a valid style key")
  }

  const parts = key.split(":")
  const styleId = parts[2]
  return styleId
}

// Calculate key that identifies the style with a version
function styleKey(styleId: string) {
  return [storagePrefix, stylePrefix, styleId].join(":")
}

// Manages many possible styles that are stored in the local storage
export class StyleStore implements StyleStorage {
  private unreadableId: string | null = null

  constructor(
    private readonly initialStyle?: StyleSpecification,
    private readonly onRecovery?: (raw?: string) => void,
  ) {}

  get mapStyles() {
    return loadStoredStyles()
  }

  // Delete entire style history
  purge() {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const key = window.localStorage.key(i) as string
      if (key.startsWith(storagePrefix)) {
        window.localStorage.removeItem(key)
      }
    }
  }

  // Find the last edited style
  async getLatestStyle(): Promise<StyleSpecificationWithId> {
    let raw: string | null = null
    let id: string | null = null
    try {
      id = window.localStorage.getItem(storageKeys.latest)
      if (id) {
        raw = window.localStorage.getItem(styleKey(id))
        if (raw === null) throw new Error("Draft not found")
        return parseImportedStyle(JSON.parse(raw))
      }
    } catch {
      this.unreadableId = id
      this.onRecovery?.(raw ?? undefined)
      if (id) {
        const backup = this.findReadableDraft(id)
        if (backup) return backup
      }
      const fallback = this.initialStyle ?? style.emptyStyle
      return parseImportedStyle({ ...structuredClone(fallback), id: style.generateId() })
    }
    return this.initialStyle ? parseImportedStyle(structuredClone(this.initialStyle)) : loadDefaultStyle()
  }

  private findReadableDraft(excluded: string) {
    try {
      const previous = window.localStorage.getItem(storageKeys.previous)
      for (const id of new Set([previous, ...this.mapStyles])) {
        if (!id || id === excluded) continue
        const raw = window.localStorage.getItem(styleKey(id))
        if (!raw) continue
        try {
          const draft = parseImportedStyle(JSON.parse(raw))
          return { ...draft, id }
        } catch {
          continue
        }
      }
    } catch {
      // Browser storage can become unavailable during recovery.
    }
    return undefined
  }

  // Save current style replacing previous version
  save(mapStyle: StyleSpecificationWithId) {
    mapStyle = parseImportedStyle(mapStyle)
    const key = styleKey(mapStyle.id)

    // A quota failure must reach the caller's recovery UI, never erase other drafts.
    const previous = window.localStorage.getItem(storageKeys.latest)
    window.localStorage.setItem(key, JSON.stringify(mapStyle))
    if (previous !== mapStyle.id) {
      if (previous && previous !== this.unreadableId) {
        window.localStorage.setItem(storageKeys.previous, previous)
      }
      window.localStorage.setItem(storageKeys.latest, mapStyle.id)
    }
    this.unreadableId = null
    return mapStyle
  }
}
