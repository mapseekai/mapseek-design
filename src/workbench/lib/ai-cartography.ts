import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { buildMapStyleEditPatch, MapStyleEditChangesSchema } from "../../style-edit"
import type { MapDesignHost, PickContext } from "../components/MapDesignTools"
import { applyAIStyle, boundedAIResult, searchAILayers } from "./ai-style"
import { captureMap, mapViewport, moveMap, queryMap } from "./ai-map-runtime"
import { useEditorUiStore } from "./store/editor-ui-store"

export type Cartography = Pick<MapDesignHost, "map" | "getSnapshot" | "apply" | "ready">
export const toolLabels: Record<string, string> = {
  map_get_context: "读取地图",
  map_search_layers: "查询图层",
  map_apply_transaction: "修改样式",
  map_apply_selection: "配置选中对象",
  map_query_features: "查询要素",
  map_set_view: "调整视图",
  map_render_preview: "截图检查",
  map_validate: "校验样式",
}

// Muse tools read the live editor on each call, never a copy of the style sent by a model.
export function cartographyTools(
  current: () => Cartography,
  picked: PickContext | undefined,
  request: AbortController,
  approve: (title: string, detail: string) => Promise<boolean>,
) {
  let expected = current().getSnapshot().revision
  function assertCurrent() {
    request.signal.throwIfAborted()
    if (!current().ready || current().getSnapshot().revision !== expected)
      throw new Error("地图已变化，请基于当前草稿重新发送")
  }
  async function confirm(title: string, detail: unknown) {
    if (!(await approve(title, JSON.stringify(detail, null, 2)))) {
      request.abort()
    }
    assertCurrent()
  }
  async function execute(name: string, args: Record<string, unknown>) {
    assertCurrent()
    const { map, getSnapshot } = current()
    const { style, revision } = getSnapshot()
    const ui = useEditorUiStore.getState()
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
        if (args.transaction)
          result = { valid: true, changedLayers: applyAIStyle(style, args.transaction).changedLayers }
        else {
          const errors = validateStyleMin(style)
          result = { valid: !errors.length, errors: errors.slice(0, 10).map((e) => e.message) }
        }
        break
      }
      case "map_apply_transaction":
      case "map_apply_selection": {
        if (args.expectedRevision !== revision) throw new Error("请先读取最新草稿版本")
        let transaction = args.transaction
        if (name === "map_apply_selection") {
          if (!picked || picked.revision !== revision) throw new Error("选中对象已失效，请重新点选")
          const layer = style.layers.find((l) => l.id === picked.target.layerId)
          if (!layer) throw new Error("目标图层不存在")
          const { target, scope, match } = picked
          const patch = buildMapStyleEditPatch(layer, {
            expectedRevision: revision,
            target,
            scope,
            match,
            changes: MapStyleEditChangesSchema.parse(args.changes),
          })
          transaction = { operations: [{ op: "setLayerProperties", layerId: layer.id, ...patch }] }
        } else if (picked) throw new Error("请使用 map_apply_selection 按点选范围修改")
        const { changed, changedLayers } = applyAIStyle(style, transaction)
        if (!changed) return { changed, draftRevision: revision }
        await confirm("应用 AI 样式修改？", {
          说明: args.intentSummary,
          图层: changedLayers,
          修改: picked ? args.changes : transaction,
        })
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
        if (!map) throw new Error("地图尚未就绪")
        if (name === "map_set_view") result = moveMap(map, args)
        else if (name === "map_query_features") {
          await confirm("允许查询并发送要素属性？", args)
          result = queryMap(map, args)
        } else {
          await confirm("发送当前地图截图给模型？", "截图包含当前可见的地图内容。")
          const image = await captureMap(map, revision, request.signal)
          assertCurrent()
          return { draftRevision: revision, viewport: mapViewport(map), images: [image] }
        }
        break
      default:
        throw new Error("不支持此配图操作")
    }
    return JSON.parse(boundedAIResult(result))
  }
  return { assertCurrent, execute }
}
