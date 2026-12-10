import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { validateUrl, UrlValidationError } from "./url"

// Mock window.location if not in browser environment
const mockLocation = {
  protocol: "http:",
  hostname: "localhost",
}

Object.defineProperty(globalThis, "window", {
  value: {
    location: mockLocation,
  },
  writable: true,
})

describe("validateUrl", () => {
  let originalProtocol: string

  beforeEach(() => {
    // Save original protocol
    originalProtocol = window.location.protocol
  })

  afterEach(() => {
    // Restore original protocol
    Object.defineProperty(window.location, "protocol", {
      writable: true,
      value: originalProtocol,
    })
  })

  describe("when URL is empty", () => {
    it("should return UrlValidationError.None", () => {
      expect(validateUrl("")).toBe(UrlValidationError.None)
    })
  })

  describe("when URL is root relative", () => {
    it("should return UrlValidationError.None", () => {
      expect(validateUrl("/static/style.json")).toBe(UrlValidationError.None)
    })
  })

  describe("when window.location.protocol is https:", () => {
    beforeEach(() => {
      Object.defineProperty(window.location, "protocol", {
        writable: true,
        value: "https:",
      })
    })

    it("should return EmptyHttpsProtocol when URL has no protocol", () => {
      expect(validateUrl("example.com")).toBe(UrlValidationError.EmptyHttpsProtocol)
      expect(validateUrl("www.example.com/path")).toBe(UrlValidationError.EmptyHttpsProtocol)
    })

    it("should return None for valid https URLs", () => {
      expect(validateUrl("https://example.com")).toBe(UrlValidationError.None)
      expect(validateUrl("https://www.example.com/path")).toBe(UrlValidationError.None)
    })

    it("should return MixedContent for http URLs pointing to non-local hosts", () => {
      expect(validateUrl("http://example.com")).toBe(UrlValidationError.MixedContent)
      expect(validateUrl("http://api.example.com/endpoint")).toBe(UrlValidationError.MixedContent)
    })

    it("should return None for http URLs pointing to localhost", () => {
      expect(validateUrl("http://localhost")).toBe(UrlValidationError.None)
      expect(validateUrl("http://localhost:3000")).toBe(UrlValidationError.None)
      expect(validateUrl("http://127.0.0.1")).toBe(UrlValidationError.None)
      expect(validateUrl("http://127.0.0.1:8080")).toBe(UrlValidationError.None)
      expect(validateUrl("http://127.255.255.255")).toBe(UrlValidationError.None)
    })

    it("should return None for http URLs pointing to IPv6 localhost", () => {
      expect(validateUrl("http://[::1]")).toBe(UrlValidationError.None)
      expect(validateUrl("http://[::1]:3000")).toBe(UrlValidationError.None)
    })

    it("should return None for other protocols", () => {
      expect(validateUrl("ftp://example.com")).toBe(UrlValidationError.None)
      expect(validateUrl("ws://example.com")).toBe(UrlValidationError.None)
      expect(validateUrl("wss://example.com")).toBe(UrlValidationError.None)
    })
  })

  describe("when window.location.protocol is http:", () => {
    beforeEach(() => {
      Object.defineProperty(window.location, "protocol", {
        writable: true,
        value: "http:",
      })
    })

    it("should return EmptyHttpOrHttpsProtocol when URL has no protocol", () => {
      expect(validateUrl("example.com")).toBe(UrlValidationError.EmptyHttpOrHttpsProtocol)
      expect(validateUrl("www.example.com/path")).toBe(UrlValidationError.EmptyHttpOrHttpsProtocol)
    })

    it("should return None for valid http URLs", () => {
      expect(validateUrl("http://example.com")).toBe(UrlValidationError.None)
      expect(validateUrl("http://www.example.com/path")).toBe(UrlValidationError.None)
    })

    it("should return None for valid https URLs", () => {
      expect(validateUrl("https://example.com")).toBe(UrlValidationError.None)
      expect(validateUrl("https://www.example.com/path")).toBe(UrlValidationError.None)
    })

    it("should return None for localhost URLs", () => {
      expect(validateUrl("http://localhost")).toBe(UrlValidationError.None)
      expect(validateUrl("http://127.0.0.1")).toBe(UrlValidationError.None)
    })
  })

  describe("edge cases", () => {
    it("should handle URLs with ports", () => {
      Object.defineProperty(window.location, "protocol", {
        writable: true,
        value: "https:",
      })

      expect(validateUrl("https://example.com:8443")).toBe(UrlValidationError.None)
      expect(validateUrl("http://example.com:8080")).toBe(UrlValidationError.MixedContent)
      expect(validateUrl("http://localhost:3000")).toBe(UrlValidationError.None)
    })

    it("should handle URLs with paths and query strings", () => {
      Object.defineProperty(window.location, "protocol", {
        writable: true,
        value: "https:",
      })

      expect(validateUrl("https://example.com/path?query=value")).toBe(UrlValidationError.None)
      expect(validateUrl("http://example.com/path?query=value")).toBe(
        UrlValidationError.MixedContent,
      )
    })

    it("should handle malformed URLs that cannot be parsed", () => {
      Object.defineProperty(window.location, "protocol", {
        writable: true,
        value: "https:",
      })

      expect(validateUrl("not a url at all")).toBe(UrlValidationError.EmptyHttpsProtocol)
      expect(validateUrl("://")).toBe(UrlValidationError.EmptyHttpsProtocol)
    })

    it("should handle localhost variations case-insensitively", () => {
      Object.defineProperty(window.location, "protocol", {
        writable: true,
        value: "https:",
      })

      expect(validateUrl("http://LOCALHOST")).toBe(UrlValidationError.None)
      expect(validateUrl("http://LocalHost:3000")).toBe(UrlValidationError.None)
    })
  })
})
