import { mountDesignWorkbench } from "../src/workbench"
import { sampleStyle } from "./sample-style"

const app = document.querySelector<HTMLElement>("#app")
if (app) {
  const unmount = mountDesignWorkbench(app, sampleStyle)
  import.meta.hot?.dispose(unmount)
}
document.querySelector(".loading")?.remove()
