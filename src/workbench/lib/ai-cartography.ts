import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { buildMapStyleEditPatch, MapStyleEditChangesSchema } from "../../style-edit"
import i18n from "../i18n"
import type { MapPlan } from "./ai-run"
import type { MapDesignHost, PickContext } from "../components/MapDesignTools"
import { applyAIStyle, boundedAIResult, searchAILayers } from "./ai-style"
import { captureMap, mapViewport, moveMap, queryMap } from "./ai-map-runtime"
import { type EditorUiStore, useEditorUiStore } from "./store/editor-ui-store"

export type ApprovalMode = "ask" | "assisted" | "full"

export type Cartography = Pick<MapDesignHost, "map" | "getSnapshot" | "apply" | "ready">

// Muse tools read the live editor on each call, never a copy of the style sent by a model.
export function cartographyTools(
  current: () => Cartography,
  picked: PickContext | undefined,
  request: AbortController,
  approve: (title: string, detail: string) => Promise<boolean>,
  mode: ApprovalMode = "ask",
  uiStore: EditorUiStore = useEditorUiStore,
) {
  let expected = current().getSnapshot().revision
  function assertCurrent() {
    request.signal.throwIfAborted()
    if (!current().ready || current().getSnapshot().revision !== expected)
      throw new Error(i18n.t("Map changed. Resend based on the current draft."))
  }
  type Args = Record<string, unknown>
  const grants = new Map<string, string>()
  let plannedLayers: Set<string> | undefined
  let globalChange = false
  function restrictPlan(plan: MapPlan) {
    plannedLayers = new Set(plan.steps.flatMap(step => step.layerIds))
    globalChange = plan.steps.some(step => step.layerIds.length === 0)
  }
  function change(name: string, args: Args) {
    const { style, revision } = current().getSnapshot()
    if (args.expectedRevision !== revision) throw new Error(i18n.t("Read the latest draft revision first."))
    let transaction = args.transaction
    if (name === "map_apply_selection") {
      if (!picked || picked.revision !== revision) throw new Error(i18n.t("Selection expired. Pick the feature again."))
      const layer = style.layers.find((l) => l.id === picked.target.layerId)
      if (!layer) throw new Error(i18n.t("Target layer does not exist."))
      const { target, scope, match } = picked
      const patch = buildMapStyleEditPatch(layer, {
        expectedRevision: revision,
        target,
        scope,
        match,
        changes: MapStyleEditChangesSchema.parse(args.changes),
      })
      transaction = { operations: [{ op: "setLayerProperties", layerId: layer.id, ...patch }] }
    } else if (picked) throw new Error(i18n.t("Use map_apply_selection to edit the picked selection."))
    const { changed, changedLayers, appearanceOnly } = applyAIStyle(style, transaction)
    if (plannedLayers && changed) {
      const changesRoot = (transaction as { operations: { op: string }[] }).operations
        .some(op => op.op === "setStyleRootProperties")
      if ((!globalChange && changesRoot) || changedLayers.some(id => !plannedLayers?.has(id)))
        throw Error(i18n.t("This change exceeds the approved plan's layer scope. Generate a new plan."))
    }
    return { changed, changedLayers, appearanceOnly, transaction }
  }
  // Share a dry run between SDK validation and approval. Execution always revalidates.
  const previews = new WeakMap<Args, { key: string; value: ReturnType<typeof change> }>()
  function preview(name: string, args: Args) {
    const key = signature(name, args)
    const cached = previews.get(args)
    if (cached?.key === key) return cached.value
    const value = change(name, args)
    previews.set(args, { key, value })
    return value
  }
  function validateInput(name: string, args: Args) {
    assertCurrent()
    const { style } = current().getSnapshot()
    if (name === "map_apply_transaction" || name === "map_apply_selection") preview(name, args)
    if (name === "map_validate" && Object.hasOwn(args, "transaction")) applyAIStyle(style, args.transaction)
    if (name === "map_search_layers") searchAILayers(style, args)
  }
  function review(name: string, args: Args) {
    if (mode === "full") return
    if (name === "map_query_features")
      return { title: i18n.t("Allow querying and sending feature properties?"), detail: args }
    if (name === "map_render_preview")
      return {
        title: i18n.t("Send current map screenshot to the model?"),
        detail: i18n.t("The screenshot includes currently visible map content."),
      }
    if (name === "map_apply_transaction" || name === "map_apply_selection") {
      const { changed, changedLayers, appearanceOnly, transaction } = preview(name, args)
      if (!changed || (mode === "assisted" && appearanceOnly)) return
      return {
        title: i18n.t("Apply AI style changes?"),
        detail: {
          [i18n.t("Summary")]: args.intentSummary,
          [i18n.t("Layers")]: changedLayers,
          [i18n.t("Changes")]: picked ? args.changes : transaction,
        },
      }
    }
  }
  // A native approval grants exactly one invocation on the reviewed draft.
  const signature = (name: string, args: Args) => JSON.stringify([expected, name, args])
  async function authorize(name: string, args: Args, id?: string) {
    assertCurrent()
    const prompt = review(name, args)
    if (!prompt) return
    const key = signature(name, args)
    if (!(await approve(prompt.title, JSON.stringify(prompt.detail, null, 2)))) request.abort()
    assertCurrent()
    if (id) grants.set(id, key)
  }
  async function execute(name: string, args: Args, id?: string) {
    assertCurrent()
    async function authorizeOnce() {
      const granted = id && grants.get(id) === signature(name, args)
      if (id) grants.delete(id)
      if (!granted) await authorize(name, args)
      assertCurrent()
    }
    const { map, getSnapshot } = current()
    const { style, revision } = getSnapshot()
    const ui = uiStore.getState()
    let result: unknown
    switch (name) {
      case "map_get_context": {
        const context = {
          draftRevision: revision,
          name: style.name,
          layerCount: style.layers.length,
          viewport: map && mapViewport(map),
          selection: picked?.revision === revision ? picked : null,
          selectedLayer: ui.selectedLayerIndex === null ? null : style.layers[ui.selectedLayerIndex]?.id,
          sources: Object.entries(style.sources).map(([id, source]) => ({
            id,
            type: source.type,
            layers: ui.sources[id]?.layers ?? [],
            fields: ui.sources[id]?.fields ?? {},
          })),
          fonts: Object.keys(ui.fontNames).slice(0, 60),
          icons: Object.keys(ui.spritePreviews).slice(0, 60),
        }
        // Large tile schemas must not block discovery of the revision and layer count.
        try {
          return JSON.parse(boundedAIResult(context))
        } catch {
          result = {
            ...context,
            sources: context.sources.slice(0, 80).map(({ id, type }) => ({ id, type })),
            truncated: true,
          }
        }
        break
      }
      case "map_search_layers":
        result = { draftRevision: revision, ...searchAILayers(style, args) }
        break
      case "map_validate": {
        if (Object.hasOwn(args, "transaction"))
          result = { valid: true, changedLayers: applyAIStyle(style, args.transaction).changedLayers }
        else {
          const errors = validateStyleMin(style)
          result = { valid: !errors.length, errors: errors.slice(0, 10).map((e) => e.message) }
        }
        break
      }
      case "map_apply_transaction":
      case "map_apply_selection": {
        const { changed, transaction } = change(name, args)
        if (!changed) return { changed, draftRevision: revision }
        await authorizeOnce()
        const applied = (await current().apply({
          expectedRevision: revision,
          intentSummary: args.intentSummary,
          transaction,
          signal: request.signal,
        })) as { draftRevision: number }
        expected = applied.draftRevision
        return applied
      }
      case "map_query_features":
      case "map_render_preview":
      case "map_set_view":
        if (!map) throw new Error(i18n.t("Map is not ready yet."))
        if (name === "map_set_view") result = moveMap(map, args)
        else if (name === "map_query_features") {
          await authorizeOnce()
          result = queryMap(map, args)
        } else {
          await authorizeOnce()
          const image = await captureMap(map, revision, request.signal)
          assertCurrent()
          return { draftRevision: revision, viewport: mapViewport(map), images: [image] }
        }
        break
      default:
        throw new Error(i18n.t("Unsupported cartography action."))
    }
    return JSON.parse(boundedAIResult(result))
  }
  function brief(ids: string[] = []) {
    const { style, revision } = current().getSnapshot()
    const priority = new Set(ids)
    if (picked) priority.add(picked.target.layerId)
    const ordered = priority.size ? [
      ...style.layers.filter(l => priority.has(l.id)),
      ...style.layers.filter(l => !priority.has(l.id)),
    ] : style.layers
    const layers = []
    let remaining = 14000
    for (const { id, type, paint, layout } of ordered.slice(0, 200)) {
      const properties = Object.entries({ ...paint, ...layout })
        .filter(([k, v]) => /color|opacity|width|size|halo|visibility/.test(k) && typeof v !== "object")
        .slice(0, 10)
      const layer = { id, type, ...Object.fromEntries(properties) }
      remaining -= JSON.stringify(layer).length
      if (remaining < 0) break
      layers.push(layer)
    }
    return { revision, layerCount: style.layers.length, layers, truncated: layers.length < style.layers.length }
  }
  return { assertCurrent, execute, restrictPlan, validateInput, needsApproval: (name: string, args: Args) => !!review(name, args), authorize, brief }
}
