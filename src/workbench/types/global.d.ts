import type { Buffer as NodeBuffer } from "buffer"

declare global {
  var Buffer: typeof NodeBuffer

  interface Window {
    Buffer: typeof NodeBuffer
  }
}

export {}
