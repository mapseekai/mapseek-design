import "../assets/mapseek-loading.css"

export function MapToolLoading() {
  return (
    <output aria-label="正在加载地图工具" className="grid min-h-24 flex-1 place-items-center">
      <span data-mapseek-loading className="size-10" aria-hidden="true" />
    </output>
  )
}
