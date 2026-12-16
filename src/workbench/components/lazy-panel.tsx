import { Component, lazy, Suspense, type ComponentType } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "../ui/components/button"

function PanelMessage({ message, retry }: { message: string; retry?: () => void }) {
  const { t } = useTranslation()
  if (!retry) return <output >{t(message)}</output>
  return (
    <div className="flex items-center gap-2 p-2 text-body-sm">
      <span role="alert">{t(message)}</span>
      <Button type="button" size="sm" variant="outline" onClick={retry}>
        {t("Retry")}
      </Button>
    </div>
  )
}

export function lazyPanel<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
  loading: string,
  failure: string,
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
  let current = lazy(loadOnce)
  return class LazyPanel extends Component<Props> {
    static preload() {
      void loadOnce().catch(() => {
        // An optional preload failure should not prevent a later manual attempt.
      })
    }

    state = { failed: false, Panel: ready ?? current }

    static getDerivedStateFromError() {
      return { failed: true }
    }

    retry = () => {
      if (current === this.state.Panel || ready === this.state.Panel) {
        pending = undefined
        ready = undefined
        current = lazy(loadOnce)
      }
      this.setState({ failed: false, Panel: current })
    }

    render() {
      const { failed, Panel } = this.state
      if (failed) return <PanelMessage message={failure} retry={this.retry} />
      return (
        <Suspense fallback={Fallback ? <Fallback {...this.props} /> : <PanelMessage message={loading} />}>
          <Panel {...this.props} />
        </Suspense>
      )
    }
  }
}
