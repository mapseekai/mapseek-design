import 'maplibre-gl/dist/maplibre-gl.css'
import './src/style.css'
import './src/line-choice.css'
import { setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

setWorkerUrl(workerUrl)

export { DesignEditor } from './src/DesignEditor.js'
