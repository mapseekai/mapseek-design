import type { Map, MapOptions, RequestParameters, ResourceType, StyleSpecification } from "maplibre-gl"

export type WorkbenchRenderContext = {
  signal: AbortSignal
  transformRequest(url: string, type?: ResourceType): Promise<RequestParameters>
}

export type WorkbenchRendering = {
  MapView?: typeof import("../components/MapMaplibreGl").default
  scopeKey?(): string
  resolveStyle?(style: StyleSpecification, context: WorkbenchRenderContext): StyleSpecification | Promise<StyleSpecification>
  transformRequest?(
    url: string,
    type: ResourceType,
    signal: AbortSignal,
  ): RequestParameters | undefined | Promise<RequestParameters | undefined>
  onMap?(map: Map): void | (() => void)
}

export function renderContext(
  signal: AbortSignal,
  transform: MapOptions["transformRequest"],
  rendering?: WorkbenchRendering,
): WorkbenchRenderContext {
  return {
    signal,
    async transformRequest(url, type = "Unknown") {
      signal.throwIfAborted()
      const base = (await transform?.(url, type)) ?? { url }
      signal.throwIfAborted()
      if (!rendering?.transformRequest) return base
      const request = await rendering.transformRequest(base.url, type, signal)
      signal.throwIfAborted()
      if (!request) return base
      if (!base.headers || !request.headers) return { ...base, ...request }
      const headers = new Headers(base.headers)
      new Headers(request.headers).forEach((value, name) => headers.set(name, value))
      return { ...base, ...request, headers: Object.fromEntries(headers) }
    },
  }
}
