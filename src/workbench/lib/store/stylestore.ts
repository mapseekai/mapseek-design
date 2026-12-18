import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import type { StyleSpecification } from "maplibre-gl"
import style, { accessTokenMetadata, parseImportedStyle } from "../style"
import { loadStyleUrl } from "../url"
import publicSources from "../../config/styles.json"
import type { StyleStorage, StyleSpecificationWithId } from "../definitions"

const storagePrefix = "mapseek-design"
const stylePrefix = "style"
const storageKeys = {
  latest: [storagePrefix, "latest_style"].join(":"),
  invalid: [storagePrefix, "last_invalid_style"].join(":"),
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

// A file's exported ID is not permission to overwrite a local draft.
export function prepareImport(document: StyleSpecificationWithId, activeId?: string) {
  try {
    if (
      document.id !== activeId &&
      !hasLocalStyle(document.id) &&
      window.localStorage.getItem(invalidKey(document.id)) === null &&
      window.localStorage.getItem(`mapseek-design:notes:${document.id}`) === null
    ) return document
  } catch {
    // Storage may be disabled. Open a copy even if we cannot check for collisions.
  }
  return { ...document, id: style.generateId() }
}

export function hasLocalStyle(id: string) {
  return window.localStorage.getItem(styleKey(id)) !== null
}

function invalidKey(id: string) {
  return `${storagePrefix}:invalid:${id}`
}

const sessionPrefix = storagePrefix + ":draft-tokens:"

function rememberTokens(id: string, document: StyleSpecification) {
  const key = sessionPrefix + id
  const tokens = accessTokenMetadata(document.metadata)
  try {
    // Remove stale values even if the new credentials exceed the session quota.
    window.sessionStorage.removeItem(key)
    if (Object.keys(tokens).length) window.sessionStorage.setItem(key, JSON.stringify(tokens))
  } catch {
    // The live document still has the credentials when session storage is disabled.
  }
}

function readDraft(id: string, raw: string) {
  const draft = parseImportedStyle(JSON.parse(raw))
  const metadata = draft.metadata
  if (draft.id !== id || !metadata || typeof metadata !== "object" || Array.isArray(metadata)) return draft
  if (style.stripAccessTokens(draft) !== draft) return draft
  try {
    const saved = window.sessionStorage.getItem(sessionPrefix + id)
    if (saved) {
      const tokens = accessTokenMetadata(JSON.parse(saved))
      if (Object.keys(tokens).length) return { ...draft, metadata: { ...metadata, ...tokens } }
    }
  } catch {
    // Missing or damaged session data must not make a draft unreadable.
  }
  return draft
}

// Include inactive drafts and invalid backups. Never normalize unrelated fields
// through parseImportedStyle during migration, or overwrite unparseable input.
function migrateDrafts() {
  const validPrefix = storagePrefix + ":style:"
  for (const key of Object.keys(window.localStorage)) {
    const valid = key.startsWith(validPrefix)
    if (!valid && !key.startsWith(storagePrefix + ":invalid:")) continue
    try {
      const raw = window.localStorage.getItem(key)
      if (!raw?.includes("_access_token")) continue
      const draft = JSON.parse(raw)
      if (!draft?.metadata) continue
      const clean = style.stripAccessTokens(draft)
      if (clean === draft || window.localStorage.getItem(key) !== raw) continue
      window.localStorage.setItem(key, JSON.stringify(clean))
      if (valid) rememberTokens(key.slice(validPrefix.length), draft)
    } catch {
      // Leave damaged or unwritable entries available for recovery.
    }
  }
}

// Manages many possible styles that are stored in the local storage
export class StyleStore implements StyleStorage {
  private unreadableId: string | null = null

  constructor(
    private readonly initialStyle?: StyleSpecification,
    private readonly onRecovery?: (raw?: string) => void,
  ) {
    try {
      migrateDrafts()
    } catch {
      // getLatestStyle handles inaccessible local storage.
    }
  }

  get mapStyles() {
    return loadStoredStyles()
  }

  // Delete entire style history
  purge() {
    try {
      for (const key of Object.keys(window.sessionStorage)) {
        if (key.startsWith(sessionPrefix)) window.sessionStorage.removeItem(key)
      }
    } catch {
      // Still purge local drafts when session storage is unavailable.
    }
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
      const invalidId = window.localStorage.getItem(storageKeys.invalid)
      if (invalidId) {
        const backup = window.localStorage.getItem(invalidKey(invalidId))
        if (backup) this.onRecovery?.(backup)
      }
      id = window.localStorage.getItem(storageKeys.latest)
      if (id) {
        raw = window.localStorage.getItem(styleKey(id))
        if (raw === null) throw new Error("Draft not found")
        return readDraft(id, raw)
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
          const draft = readDraft(id, raw)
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

  // Notes on a pristine sample need a persistent owner even before the first edit.
  ensureNoteOwner(document: StyleSpecificationWithId) {
    if (hasLocalStyle(document.id)) return
    this.save(document)
    if (!hasLocalStyle(document.id)) throw new Error("Invalid note owner")
  }

  // Save current style replacing previous version
  save(mapStyle: StyleSpecificationWithId, validation?: "valid" | "invalid") {
    mapStyle = parseImportedStyle(mapStyle)
    const serialized = JSON.stringify(style.stripAccessTokens(mapStyle))
    if (validation === "invalid" || (!validation && validateStyleMin(mapStyle).length)) {
      // Keep the previous valid style as the reload target. Offer the invalid JSON for recovery.
      window.localStorage.setItem(invalidKey(mapStyle.id), serialized)
      window.localStorage.setItem(storageKeys.invalid, mapStyle.id)
      return mapStyle
    }
    const key = styleKey(mapStyle.id)

    // A quota failure must reach the caller's recovery UI, never erase other drafts.
    const previous = window.localStorage.getItem(storageKeys.latest)
    window.localStorage.setItem(key, serialized)
    rememberTokens(mapStyle.id, mapStyle)
    if (previous !== mapStyle.id) {
      if (previous && previous !== this.unreadableId) {
        window.localStorage.setItem(storageKeys.previous, previous)
      }
      window.localStorage.setItem(storageKeys.latest, mapStyle.id)
    }
    window.localStorage.removeItem(invalidKey(mapStyle.id))
    if (window.localStorage.getItem(storageKeys.invalid) === mapStyle.id) {
      window.localStorage.removeItem(storageKeys.invalid)
    }
    this.unreadableId = null
    return mapStyle
  }
}
