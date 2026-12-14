export type JsonRecord = Record<string, unknown>

export type StyleFieldValueDoc = {
  doc?: string
}

export type StyleFieldSpec = {
  type?: string
  default?: unknown
  minimum?: number
  maximum?: number
  units?: string
  values?: Record<string, StyleFieldValueDoc> | unknown[]
  length?: number
  value?: string | StyleFieldSpec
  required?: boolean
  tokens?: boolean
  transition?: boolean
  function?: unknown
  expression?: {
    interpolated?: boolean
    parameters?: string[]
  }
  requires?: Array<string | Record<string, unknown>>
  doc?: string
  [key: string]: unknown
}

export type StyleSpecRoot = {
  $root: {
    glyphs?: { values?: Record<string, StyleFieldValueDoc> | unknown[]; [key: string]: unknown }
    sprite?: { values?: Record<string, StyleFieldValueDoc> | unknown[]; [key: string]: unknown }
    [key: string]: unknown
  }
  [group: string]: Record<string, StyleFieldSpec> | unknown
}
