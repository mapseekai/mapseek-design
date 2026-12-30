import {
  createContext, useContext, useEffect, useLayoutEffect, useMemo, useSyncExternalStore,
  type ReactNode,
} from "react"
import { useTranslation } from "react-i18next"
import { useEditorUiApi, useEditorUiStore } from "../lib/store/editor-ui-store"
import { createBufferStore, type WorkbenchBuffer } from "../lib/workbench-buffers"
import { useStorageRefresh, useWorkbenchStorage } from "../lib/workbench-storage"
import { Button } from "../ui/components/button"
import { Textarea } from "../ui/components/textarea"

const BufferContext = createContext<ReturnType<typeof createBufferStore> | undefined>(undefined)
export const BufferTarget = createContext<string[]>([])
const noop = () => () => {}

export function WorkbenchBuffers({ children }: { children: ReactNode }) {
  const session = useWorkbenchStorage()
  const ui = useEditorUiApi()
  const refresh = useStorageRefresh()
  const store = useMemo(() => session?.buffers
    ? createBufferStore(session, session.buffers, ui)
    : undefined, [session, ui])

  useLayoutEffect(() => store?.start(), [store])
  useEffect(() => {
    if (!store) return
    const controller = new AbortController()
    void store.load(controller.signal)
    return () => controller.abort()
  }, [refresh, store])

  return <BufferContext value={store}>{children}</BufferContext>
}

export function useWorkbenchBuffer(kind: WorkbenchBuffer["kind"], ...path: string[]) {
  const session = useWorkbenchStorage()
  const store = useContext(BufferContext)
  const scope = useContext(BufferTarget)
  const layer = useEditorUiStore(state => !scope.length && (kind === "expression" || kind === "form")
    ? state.selectedLayerOriginalId : undefined)
  const target = [...(layer ? ["layer", layer] : scope), ...path]
  const id = JSON.stringify([kind, ...target])
  const read = () => store?.field(id)
  const field = useSyncExternalStore(store?.subscribe ?? noop, read, read)
  return {
    loading: !!session?.buffers && !field,
    key: store ? id + ":" + field?.generation : undefined,
    text: field?.value?.text,
    edit(text?: string) {
      store?.change(id, text === undefined ? undefined : {
        kind, target, text, revisionId: session?.currentRevisionId,
      })
    },
  }
}

export function BufferRecovery() {
  const { t } = useTranslation()
  const store = useContext(BufferContext)
  const read = () => store?.getFields()
  const fields = useSyncExternalStore(store?.subscribe ?? noop, read, read)
  if (!fields) return null
  return Array.from(fields, ([id, { value, conflict }]) => value && (
    <details key={id}>
      <summary className="cursor-pointer text-body-sm">{value.target.join(" / ") || t("Style JSON")}</summary>
      <Textarea readOnly font="mono" density="compact" aria-label={t("Unfinished edit")} value={value.text} />
      <Button size="sm" variant="outline" onClick={() => store?.change(id, undefined, true)}>
        {conflict ? t("Discard local input and load latest version") : t("Discard unfinished edit")}
      </Button>
    </details>
  ))
}
