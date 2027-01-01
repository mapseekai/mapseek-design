import { useTranslation } from "react-i18next"
import { useStore } from "zustand"
import { useEditorUiApi } from "../lib/store/editor-ui-store"
import { providers, type Provider } from "../lib/place-search"
import { Input } from "../ui/components/input"
import FieldSelect from "./FieldSelect"

export function PlaceSearchSettings() {
  const { t } = useTranslation()
  const { search } = useEditorUiApi()
  const { provider, keys, endpoint, region, proxies } = useStore(search)
  return (
    <div className="flex flex-col gap-2 px-3 py-2">
      <FieldSelect label={t("Search provider")} aria-label={t("Search provider")} value={provider}
        options={Object.entries(providers).map(([id, name]): [string, string] => [id, t(name)])}
        onChange={value => search.setState({ provider: value as Provider })} />
      {provider === "osm" ? (
        <p className="text-body-sm text-muted-foreground">{t("Press Enter or click Search to look up a place.")}</p>
      ) : provider === "custom" ? (
        <>
          <Input aria-label={t("Search endpoint")} placeholder="https://example.com/search" value={endpoint}
            onChange={e => search.setState({ endpoint: e.target.value })} />
          <p className="text-body-sm text-muted-foreground">{t("Use a trusted GeoJSON endpoint with q and limit. The URL is kept in memory only.")}</p>
        </>
      ) : (
        <>
          <Input disabled={!!proxies?.[provider]?.trim()} key={provider} type="password" autoComplete="off" aria-label={provider === "baidu" ? "AK" : "API Key"}
            placeholder={provider === "baidu" ? "AK" : "API Key"} value={keys[provider]}
            onChange={e => search.setState({ keys: { ...keys, [provider]: e.target.value } })} />
          {provider === "baidu" && <Input aria-label={t("Search region")} placeholder={t("City or region (default nationwide)")}
            value={region} onChange={e => search.setState({ region: e.target.value })} />}
          <Input aria-label={t("Proxy endpoint")} placeholder={t("Proxy endpoint (optional)")}
            value={proxies?.[provider] ?? ""}
            onChange={e => search.setState({ proxies: { ...proxies, [provider]: e.target.value } })} />
          <p className="text-body-sm text-muted-foreground">{t("Keys and URLs stay in page memory. Use a restricted browser key or a proxy that supplies its own key.")}</p>
        </>
      )}
    </div>
  )
}
