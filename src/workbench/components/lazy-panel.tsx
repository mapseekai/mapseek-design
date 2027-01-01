import { IconLoader2 } from "@tabler/icons-react"
import { Component, Suspense, type ComponentType } from "react"
import { useTranslation } from "react-i18next"
import Modal from "./modals/Modal"
import { Button } from "../ui/components/button"

function PanelMessage({ message, retry }: { message: string; retry?: () => void }) {
  const { t } = useTranslation()
  if (!retry) {
    return (
      <output className="flex min-h-24 items-center justify-center gap-2 p-4 text-body-sm text-muted-foreground">
        <IconLoader2 aria-hidden className="size-4 motion-safe:animate-spin" />
        {t(message)}
      </output>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2 p-4 text-body-sm text-destructive">
      <span role="alert">{t(message)}</span>
      <Button type="button" size="sm" variant="outline" onClick={retry}>
        {t("Retry")}
      </Button>
    </div>
  )
}

export function lazyPanel<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
  loading: string | null,
  Failure: string | ComponentType<Props & { retry(): void }>,
  Fallback?: ComponentType<Props>,
) {
  let ready: ComponentType<Props> | undefined
  let pending: ReturnType<typeof load> | undefined
  function loadOnce() {
    return pending ??= load().then((module) => {
      ready = module.default
      return module
    }, (error) => {
      pending = undefined
      throw error
    })
  }
  return class LazyPanel extends Component<Props> {
    static preload() {
      void loadOnce().catch(() => {
        // An optional preload failure should not prevent a later manual attempt.
      })
    }

    state = { failed: false, Panel: ready }

    // Commit the loaded panel immediately, without waiting for React's
    // Suspense retry throttle after showing the loading indicator.
    componentDidMount() {
      if (!this.state.Panel) this.open()
    }

    open = () => {
      void loadOnce().then(
        ({ default: Panel }) => this.setState({ Panel }),
        () => this.setState({ failed: true }),
      )
    }

    static getDerivedStateFromError() {
      return { failed: true }
    }

    retry = () => {
      if (ready && ready === this.state.Panel) {
        pending = undefined
        ready = undefined
      }
      this.setState({ failed: false, Panel: undefined }, this.open)
    }

    render() {
      const { failed, Panel } = this.state
      if (failed) {
        return typeof Failure === "string"
          ? <PanelMessage message={Failure} retry={this.retry} />
          : <Failure {...this.props} retry={this.retry} />
      }
      const fallback = Fallback ? <Fallback {...this.props} /> : loading && <PanelMessage message={loading} />
      if (!Panel) return fallback
      return (
        <Suspense fallback={fallback}>
          <Panel {...this.props} />
        </Suspense>
      )
    }
  }
}

// Dialogs are rendered outside the visible workbench panels. Show the
// recovery action in a portal too, with the same dismissal as the dialog.
export function lazyModal<Props extends { isOpen: boolean; onOpenToggle(): void }>(
  load: () => Promise<{ default: ComponentType<Props> }>,
) {
  return lazyPanel<Props>(load, null, function DialogFailure({ isOpen, onOpenToggle, retry }) {
    const { t } = useTranslation()
    return (
      <Modal isOpen={isOpen} onOpenToggle={onOpenToggle} title={t("Could not open dialog.")}>
        <Button type="button" variant="outline" onClick={retry}>{t("Retry")}</Button>
      </Modal>
    )
  })
}
