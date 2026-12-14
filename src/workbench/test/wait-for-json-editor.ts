import { EditorView } from "@codemirror/view"
import { waitFor } from "@testing-library/react"

export function waitForJsonEditor(index = 0) {
  return waitFor(() => {
    const element = document.querySelectorAll<HTMLElement>(".cm-editor")[index]
    const editor = element && EditorView.findFromDOM(element)
    if (!editor) throw new Error(`Waiting for CodeMirror editor ${index + 1}`)
    return editor
  }, { timeout: 4000 })
}
