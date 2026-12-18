import { mountDesignWorkbench } from "../src/workbench"
import { sampleStyle } from "./sample-style"

const app = document.querySelector<HTMLElement>("#app")
if (app) {
  // createRoot renders asynchronously. Keep the splash until the workbench is present.
  const splash = document.querySelector(".loading")
  if (splash) {
    const observer = new MutationObserver(() => {
      if (!app.querySelector(".mapseek-workbench")) return
      observer.disconnect()
      splash.classList.add("is-ready")
      splash.setAttribute("aria-hidden", "true")
      splash.addEventListener("transitionend", () => splash.remove(), { once: true })
      window.setTimeout(() => splash.remove(), 240)
    })
    observer.observe(app, { childList: true, subtree: true })
  }
  const unmount = mountDesignWorkbench(app, sampleStyle, undefined, { standalone: true })
  import.meta.hot?.dispose(unmount)
}
