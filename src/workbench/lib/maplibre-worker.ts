import { setWorkerUrl } from "maplibre-gl"
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"

// Configure before RTL setup or Map construction can create the shared worker pool.
setWorkerUrl(workerUrl)
