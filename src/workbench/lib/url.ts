import style from "./style"
import { type StyleSpecificationWithId } from "./definitions"

// Consume the optional style import once so refresh does not replay it.
export function takeSearchParam(key: string): string | null {
  const url = new URL(window.location.href)
  const value = url.searchParams.get(key)
  if (value) {
    url.searchParams.delete(key)
    window.history.replaceState({}, document.title, url.toString())
  }
  return value || null
}

export async function loadStyleUrl(styleUrl: string): Promise<StyleSpecificationWithId> {
  console.log("Loading style", styleUrl)
  try {
    const response = await fetch(styleUrl, {
      mode: "cors",
      credentials: "same-origin",
    })
    const body = await response.json()
    return style.ensureStyleValidity(body)
  } catch {
    console.warn("Could not fetch default style: " + styleUrl)
    return style.emptyStyle
  }
}

export const enum UrlValidationError {
  None,
  EmptyHttpsProtocol,
  EmptyHttpOrHttpsProtocol,
  MixedContent,
}

function getProtocolSafe(url: string): { protocol?: string; isLocal?: boolean } {
  try {
    const urlObj = new URL(url)
    const { protocol, hostname } = urlObj
    const isLocal = /^(localhost|\[::1\]|127(.[0-9]{1,3}){3})/i.test(hostname)
    return { protocol, isLocal }
  } catch (_err) {
    return {}
  }
}

export function validateUrl(url?: string): UrlValidationError {
  if (!url) {
    return UrlValidationError.None
  }

  // allow root-relative URLs ("/static/style.json") but do not allow protocol-relative URLs ("//example.com")
  if (url.startsWith("/") && !url.startsWith("//")) {
    return UrlValidationError.None
  }

  const { protocol, isLocal } = getProtocolSafe(url)
  const isHttps = window.location.protocol === "https:"

  if (!protocol && isHttps) {
    return UrlValidationError.EmptyHttpsProtocol
  }
  if (!protocol) {
    return UrlValidationError.EmptyHttpOrHttpsProtocol
  }
  if (protocol && protocol === "http:" && window.location.protocol === "https:" && !isLocal) {
    return UrlValidationError.MixedContent
  }
  return UrlValidationError.None
}
