import { Component, lazy, Suspense, type ComponentType } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "../ui/components/button"

function PanelMessage({ message, retry }: { message: string; retry?: () => void }) {
  const { t } = useTranslation()
  if (!retry) return <span role="status">{t(message)}</span>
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
) {
  let current = lazy(load)
  return class LazyPanel extends Component<Props> {
    state = { failed: false, Panel: current }

    static getDerivedStateFromError() {
      return { failed: true }
    }

    retry = () => {
      if (current === this.state.Panel) current = lazy(load)
      this.setState({ failed: false, Panel: current })
    }

    render() {
      const { failed, Panel } = this.state
      if (failed) return <PanelMessage message={failure} retry={this.retry} />
      return (
        <Suspense fallback={<PanelMessage message={loading} />}>
          <Panel {...this.props} />
        </Suspense>
      )
    }
  }
}
