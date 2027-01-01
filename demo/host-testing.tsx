import { useState, type ComponentProps } from "react"
import { IconPlug, IconSend } from "@tabler/icons-react"
import type { WorkbenchFiles, WorkbenchToolbarContext } from "../src/workbench"
import MapView from "../src/workbench/components/MapMaplibreGl"
import { Button } from "../src/workbench/ui/components/button"
import { Dialog, DialogBody, DialogContent } from "../src/workbench/ui/components/dialog"

const scenarios = [
  ["default", "标准接入", "项目资源、AI 配图和地点搜索"],
  ["assistant", "自定义助手", "查看点选或批注转发的提示词"],
  ["browser", "浏览器存储", "刷新后检查批注和 AI 会话"],
  ["map", "自定义地图", "地图上显示宿主标记"],
  ["error", "加载失败", "测试错误页和恢复入口"],
  ["draft", "草稿恢复", "选择恢复或跳过草稿"],
] as const

export function DemoMap(props: ComponentProps<typeof MapView>) {
  return <>
    <MapView {...props} />
    <span className="pointer-events-none absolute top-2 start-1/2 -translate-x-1/2 rounded-md bg-popover px-3 py-1 text-body-sm text-popover-foreground shadow-sm">
      宿主地图 · 滨江街区
    </span>
  </>
}

export function createDemoFiles() {
  const blobs = new Map<string, Blob>()
  const files: WorkbenchFiles = {
    async upload({ file, scope, operationId, signal }) {
      signal.throwIfAborted()
      const ref = JSON.stringify([scope, operationId])
      if (!blobs.has(ref)) blobs.set(ref, file)
      return ref
    },
    async download({ scope, ref, signal }) {
      signal.throwIfAborted()
      const blob = blobs.get(ref)
      if (!blob || JSON.parse(ref)[0] !== scope) throw Error("找不到示例文件")
      return blob
    },
  }
  return { files, clear: () => blobs.clear() }
}

type Controls = WorkbenchToolbarContext & {
  scenario: string
  describe(): string
  toggleTheme(): void
  toggleLocale(): void
  refreshServices(): void
  locate(): boolean
  sync(): Promise<void>
  publish(): Promise<string>
  toolError(): string
}

export function DemoControls(props: Controls) {
  const [open, setOpen] = useState(false)
  const [result, setResult] = useState("")
  const [busy, setBusy] = useState(false)
  const run = async (action: () => Promise<string>) => {
    setBusy(true)
    try { setResult(await action()) }
    catch { setResult("操作失败，请检查同步状态后重试") }
    finally { setBusy(false) }
  }
  const checkFile = async () => {
    const storage = props.editor.storage
    if (!storage?.upload || !storage.download) throw Error("文件服务未连接")
    const sample = JSON.stringify({ id: props.style.id })
    const ref = await storage.upload(new Blob([sample]), "sample.json")
    const file = await storage.download(ref)
    if (await file.text() !== sample) throw Error("文件内容不一致")
    return "文件上传、下载和内容校验通过"
  }
  return <>
    <Button size="toolbar" variant="outline" title="插槽测试" aria-label="插槽测试" onClick={() => setOpen(true)}>
      <IconPlug size={14} /><span className="hidden @min-[80rem]/workbench:inline">插槽测试</span>
    </Button>
    <Button size="toolbar" variant="outline" title="模拟发布" aria-label="模拟发布" disabled={!props.canEdit || busy}
      onClick={() => { setOpen(true); void run(props.publish) }}>
      <IconSend size={14} /><span className="hidden @min-[80rem]/workbench:inline">发布</span>
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent title="插槽测试" width={510}>
        <DialogBody>
          <div className="flex flex-col gap-3">
            <p className="text-body-sm text-muted-foreground">{props.describe()}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={props.toggleTheme}>切换明暗</Button>
              <Button size="sm" variant="outline" onClick={props.toggleLocale}>切换中英文</Button>
              <Button size="sm" variant="outline" onClick={() => { props.refreshServices(); setResult("已刷新地图资源、搜索和 AI 会话") }}>刷新服务范围</Button>
              <Button size="sm" variant="outline" onClick={() => props.locate() ? setOpen(false) : setResult("地图尚未就绪")}>定位码头</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(checkFile)}>测试文件读写</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { await props.sync(); return "内存数据同步完成" })}>立即同步</Button>
              {props.scenario !== "assistant" && <Button size="sm" variant="outline" onClick={() => setResult(props.toolError())}>模拟 AI 工具错误</Button>}
            </div>
            <p role="status">{busy ? "处理中…" : result}</p>
            <h3 className="font-medium">在新标签页测试</h3>
            <div className="grid grid-cols-2 gap-2">
              {scenarios.map(([id, label, hint]) =>
                <a key={id} className="rounded-md border p-2 hover:bg-muted aria-current:border-primary"
                  aria-current={props.scenario === id ? "page" : undefined} target="_blank" rel="noopener noreferrer"
                  href={id === "draft" ? "?host=1&draft=1" : id === "default" ? "?host=1" : "?host=1&scenario=" + id}>
                  {label}
                  <span className="block text-body-sm text-muted-foreground">{hint}</span>
                </a>)}
            </div>
            <p className="text-body-sm text-muted-foreground">搜索“码头”或“Pier”测试地点搜索。样式库导入在“添加样式 → 从项目选择”中。模拟发布仅在当前页面生效。</p>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  </>
}
