import riverfront from "../docs/examples/riverfront.styles.json"
import { useState } from "react"
import {
  addStyleLibrary, parseStyleLibrary,
  type StyleLibrary, type StyleLibrarySaveContext, type WorkbenchResourceContext,
} from "../src/workbench"
import { PresetSwatch } from "../src/workbench/components/PresetSwatch"
import { Block } from "../src/workbench/ui/blocks/layout"
import { StyleEditorModalActions, StyleEditorModalAlert } from "../src/workbench/ui/blocks/style-editor-modal"
import { Alert } from "../src/workbench/ui/components/alert"
import { Button } from "../src/workbench/ui/components/button"
import { Input } from "../src/workbench/ui/components/input"
import { Item, ItemContent, ItemDescription, ItemTitle } from "../src/workbench/ui/components/item"
import { Select } from "../src/workbench/ui/components/select"

// Only the demo host knows where its project libraries live.
const storageKey = "mapseek:demo:project-libraries:v1"
const examples: StyleLibrary[] = [
  ...[parseStyleLibrary(riverfront)].filter(item => item !== null),
  { name: "自然地貌", presets: [
    { name: "滨水公园", type: "fill", fillColor: "#B8E2C5", strokeColor: "#308367", strokeWidth: 2 },
    { name: "河流湖泊", type: "fill", fillColor: "#A3D6F1", strokeColor: "#377EB9", strokeWidth: 1.5 },
    { name: "浅滩", type: "fill", fillColor: "#F3E4BC", strokeColor: "#BB8849", strokeWidth: 1 },
  ] },
  { name: "道路与边界", presets: [
    { name: "主干道", type: "line", lineStyle: "double", centerColor: "#FFF5D2", gapWidth: 6, strokeColor: "#D98125", strokeWidth: 4 },
    { name: "滨水步道", type: "line", lineStyle: "dot", strokeColor: "#178775", strokeWidth: 2 },
    { name: "行政边界", type: "line", lineStyle: "dash-dot", strokeColor: "#7651A5", strokeWidth: 1.5 },
  ] },
  { name: "城市规划", presets: [
    { name: "居住用地", type: "fill", fillColor: "#FFE2A4", strokeColor: "#D08832", strokeWidth: 1 },
    { name: "公共设施", type: "fill", fillColor: "#E0D7F7", strokeColor: "#8560B6", strokeWidth: 2 },
    { name: "重点区域", type: "fill", fillColor: "rgba(239, 117, 98, 0.35)", strokeColor: "#C34734", strokeWidth: 3 },
  ] },
]

function loadLibraries(): StyleLibrary[] | null {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? "[]")
    if (!Array.isArray(data)) return null
    const libraries = data.map(parseStyleLibrary)
    return libraries.every(library => library !== null) ? libraries : null
  } catch { return null }
}

function Summary({ library }: { library: StyleLibrary }) {
  return (
    <ItemContent>
      <ItemTitle>{library.name} · {library.presets.length} 套样式</ItemTitle>
      <ItemDescription>{library.presets.map(preset => preset.name).join("、")}</ItemDescription>
      <div className="flex flex-wrap gap-1">
        {library.presets.slice(0, 10).map(preset => <PresetSwatch key={preset.name} preset={preset} />)}
      </div>
    </ItemContent>
  )
}

export function ProjectStylePicker({ context }: { context: WorkbenchResourceContext }) {
  const [saved] = useState(loadLibraries)
  const [failed, setFailed] = useState(false)
  return (
    <div className="flex flex-col gap-3">
      {[...saved ?? [], ...examples].map(library => {
        const next = addStyleLibrary(context.style, library)
        const added = next === context.style
        return (
          <Item variant="outline" key={library.name}>
            <Summary library={library} />
            <Button size="sm" type="button" disabled={added || !context.canEdit}
              aria-label={(added ? "已添加" : "添加") + library.name} onClick={() => setFailed(!context.commit(next))}>
              {added ? "已添加" : "添加"}
            </Button>
          </Item>
        )
      })}
      {!saved && <StyleEditorModalAlert>无法读取此浏览器中保存的样式库。</StyleEditorModalAlert>}
      {failed && <StyleEditorModalAlert>地图已变更，请重新打开样式库再试。</StyleEditorModalAlert>}
    </div>
  )
}

export function ProjectStyleSave({ library, close }: StyleLibrarySaveContext) {
  const [saved] = useState(loadLibraries)
  const [target, setTarget] = useState("")
  const [name, setName] = useState(library.name)
  const [error, setError] = useState("")
  const destination = target || name.trim()
  const conflict = !target && [...saved ?? [], ...examples].some(item => item.name === destination)
  const current = saved?.find(item => item.name === target)
  const duplicate = current?.presets.some(p => library.presets.some(newItem => p.name === newItem.name))

  function save() {
    const latest = loadLibraries()
    if (!latest || JSON.stringify(latest) !== JSON.stringify(saved)) {
      setError("项目样式库已变更或无法读取，请重新打开后再试。")
      return
    }
    const merged = new Map(current?.presets.map(p => [p.name, p]))
    for (const preset of library.presets) merged.set(preset.name, preset)
    const updated = { name: destination, presets: [...merged.values()] }
    try {
      localStorage.setItem(storageKey, JSON.stringify([updated, ...latest.filter(item => item.name !== destination)]))
      close()
    } catch { setError("保存失败，请检查浏览器的存储权限和剩余空间。") }
  }

  return (
    <div className="flex flex-col gap-3">
      <Item variant="outline"><Summary library={library} /></Item>
      <Block wideMode label="目标样式库">
        <Select aria-label="目标样式库" value={target} onValueChange={setTarget}>
          <Select.Item value="">新建样式库</Select.Item>
          {saved?.map(item => <Select.Item value={item.name} key={item.name}>{item.name}</Select.Item>)}
        </Select>
      </Block>
      {!target && (
        <Block wideMode label="样式库名称" error={conflict ? { message: "该名称已使用，请更换名称或选择已有样式库。" } : undefined}>
          <Input value={name} onChange={e => setName(e.target.value)} />
        </Block>
      )}
      {duplicate && <Alert role="alert" variant="warning" layout="inline">将替换目标库内的同名样式，其他样式保持不变。</Alert>}
      <p className="text-body-sm text-muted-foreground">演示项目保存在当前浏览器，可在其他地图的「从项目选择」中复用。</p>
      {(!saved || error) && <StyleEditorModalAlert>{error || "无法读取此浏览器中的样式库。"}</StyleEditorModalAlert>}
      <StyleEditorModalActions>
        <Button variant="outline" onClick={close}>取消</Button>
        <Button disabled={!saved || !destination || conflict} onClick={save}>{duplicate ? "替换同名样式并保存" : "保存到样式库"}</Button>
      </StyleEditorModalActions>
    </div>
  )
}

export function ProjectStyleImport({ canEdit, commit }: import("../src/workbench").StyleLibraryImportContext) {
  const [failed, setFailed] = useState(false)
  return <Item variant="outline">
    <ItemContent>
      <ItemTitle>外部样式库 · 夜间交通</ItemTitle>
      <ItemDescription>{failed ? "未导入，请检查是否重复或重新打开面板" : "从模拟外部服务导入一套线路样式"}</ItemDescription>
    </ItemContent>
    <Button size="sm" disabled={!canEdit} onClick={() => setFailed(!commit({
      name: "夜间交通", presets: [{ name: "夜班公交", type: "line", strokeColor: "#8B5CF6", strokeWidth: 3, lineStyle: "long-dash" }],
    }))}>导入夜间交通</Button>
  </Item>
}
