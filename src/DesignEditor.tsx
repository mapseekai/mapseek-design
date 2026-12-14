import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Map as MapLibreMap, NavigationControl, type ErrorEvent, type StyleSpecification } from 'maplibre-gl'
import { InputLineChoice } from './InputLineChoice.js'
import { assertStyleDocument } from './style-document.js'
import {
  buildMapStyleEditPatch,
  getMapStyleControls,
  mapStyleControlFallback,
  type MapStyleEditProperty,
} from './style-edit.js'

const lineChoiceLabels: Record<string, string> = {
  Butt: '平头',
  Round: '圆角',
  Square: '方头',
  Bevel: '斜接',
  Miter: '尖角',
}

export interface DesignEditorProps {
  style: StyleSpecification
  onStyleChange: (style: StyleSpecification) => void
}

export function DesignEditor({ style, onStyleChange }: DesignEditorProps) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibreMap>(null)
  const [layerId, setLayerId] = useState('')
  const [editError, setEditError] = useState('')
  const [initializationError, setInitializationError] = useState('')
  const request = useMemo(() => ({ style }), [style])
  const [previewResult, setPreviewResult] = useState<{ request: typeof request; error?: string }>()
  const currentResult = previewResult?.request === request ? previewResult : undefined
  const previewError = initializationError || currentResult?.error
  const editableLayers = style.layers.filter(layer =>
    'source' in layer && getMapStyleControls(layer.type).some(control => control.kind === 'color'),
  )
  const layer = editableLayers.find(layer => layer.id === layerId) ?? editableLayers[0]
  const control = layer && getMapStyleControls(layer.type).find(control => control.kind === 'color')
  const paint = layer && 'paint' in layer ? Object.entries(layer.paint ?? {}) : []
  const color = layer && control && (paint.find(([property]) => property === control.property)?.[1]
    ?? mapStyleControlFallback(layer, control))

  useEffect(() => {
    if (!container.current) return
    let preview: MapLibreMap | undefined
    try {
      preview = new MapLibreMap({ container: container.current })
      preview.addControl(new NavigationControl())
    } catch (error) {
      preview?.remove()
      setInitializationError(error instanceof Error ? error.message : String(error))
      return
    }
    map.current = preview
    return () => {
      map.current = null
      preview.remove()
    }
  }, [])

  useEffect(() => {
    const preview = map.current
    if (!preview) return

    let active = true
    let failed = false
    const reportError = (error: string) => {
      if (!active || map.current !== preview) return
      failed = true
      setPreviewResult({ request, error: error || '地图预览加载失败' })
    }
    const onError = ({ error }: ErrorEvent) => reportError(error.message)
    const onIdle = () => {
      if (!active || failed || map.current !== preview || !preview.loaded()) return
      preview.off('idle', onIdle)
      setPreviewResult({ request })
    }

    preview.on('error', onError)
    preview.on('idle', onIdle)
    try {
      preview.setStyle(request.style)
      // Styles that produce no diff still need a render to signal readiness.
      preview.triggerRepaint()
    } catch (error) {
      reportError(error instanceof Error ? error.message : String(error))
    }

    return () => {
      active = false
      preview.off('error', onError)
      preview.off('idle', onIdle)
    }
  }, [request])

  function applyColor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!control) return
    const next = new FormData(event.currentTarget).get('color')
    if (typeof next === 'string') applyProperty(control.property, next.trim())
  }

  function applyProperty(property: MapStyleEditProperty, value: string) {
    if (!layer || !('source' in layer)) return
    try {
      const patch = buildMapStyleEditPatch(layer, {
        expectedRevision: 0,
        target: {
          layerId: layer.id,
          sourceId: layer.source,
          properties: {},
          anchor: [0, 0],
          geometryType: 'Unknown',
        },
        scope: 'layer',
        changes: { [property]: value },
      })
      const nextLayer = {
        ...layer,
        ...(Object.keys(patch.paint).length > 0 ? { paint: { ...layer.paint, ...patch.paint } } : {}),
        ...(Object.keys(patch.layout).length > 0 ? { layout: { ...layer.layout, ...patch.layout } } : {}),
      }
      const document = {
        ...style,
        layers: style.layers.map(candidate => candidate.id === layer.id ? nextLayer : candidate),
      }
      assertStyleDocument(document)
      onStyleChange(document)
      setEditError('')
    } catch (error) {
      setEditError(error instanceof Error ? error.message : String(error))
    }
  }

  return (
    <div className="design-editor">
      <aside className="design-editor__controls" aria-label="样式编辑">
        <label>
          图层
          <select value={layer?.id ?? ''} disabled={!layer} onChange={(event) => {
            setLayerId(event.currentTarget.value)
            setEditError('')
          }}>
            {!layer && <option value="">没有可编辑的颜色图层</option>}
            {editableLayers.map(layer => <option key={layer.id}>{layer.id}</option>)}
          </select>
        </label>
        {layer && control && (
          <form key={layer.id + ':' + JSON.stringify(color)} onSubmit={applyColor}>
            <label>
              颜色
              <input name="color" placeholder="#2563eb" defaultValue={typeof color === 'string' ? color : ''} required />
            </label>
            <button type="submit">应用颜色</button>
          </form>
        )}
        {layer?.type === 'line' && (
          <InputLineChoice
            kind="line-cap"
            aria-label="线帽"
            default="butt"
            value={layer.layout?.['line-cap']}
            onChange={(value) => applyProperty('line-cap', value)}
            translate={(label) => lineChoiceLabels[label] ?? label}
          />
        )}
        {editError && <p role="alert">{editError}</p>}
      </aside>
      <section className="design-editor__preview" aria-label="地图预览">
        <div ref={container} className="design-editor__map" />
        <p role={previewError ? 'alert' : 'status'} className="design-editor__status">
          {previewError || (currentResult ? '地图预览已加载' : '正在加载地图预览')}
        </p>
      </section>
    </div>
  )
}
