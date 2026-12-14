import { useEffect, useRef, useState } from "react"

export function useSliderDraft<T extends number | readonly number[]>(
  preview: (next?: T) => void,
  commit: (next: T) => void,
) {
  const [draft, setDraft] = useState<T>()
  const cancel = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => cancel.current?.(), [])

  function onValueChange(next: T) {
    setDraft(next)
    cancel.current = () => preview()
    preview(next)
  }

  function onValueCommitted(next: T, { event }: { event: Event }) {
    setDraft(undefined)
    cancel.current?.()
    cancel.current = undefined
    if (event.type !== "pointercancel" && event.type !== "touchcancel") commit(next)
  }

  return { draft, onValueChange, onValueCommitted }
}
