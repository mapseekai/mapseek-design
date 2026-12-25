import type { ReactNode } from "react"
import { IconChevronDown, IconDots, IconPlus } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../ui/components/button"
import { ButtonGroup } from "../ui/components/button-group"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "../ui/components/dropdown-menu"

type Action = { label: string; run(): void; disabled?: boolean }

export function FilterMenu({ label, actions, remove, trigger }: {
  label: string
  actions: Action[]
  remove?: Action
  trigger?: ReactNode
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={
        <Button type="button" variant={trigger ? "outline" : "ghost"} size={trigger ? "icon-sm" : "icon-xs"}
          aria-label={label} title={label} />
      }>
        {trigger ?? <IconDots />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          {actions.map(action => (
            <DropdownMenuItem key={action.label} disabled={action.disabled} onClick={action.run}>
              {action.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        {remove && <>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem variant="destructive" disabled={remove.disabled} onClick={remove.run}>
              {remove.label}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function AddFilter({ legacy, source, append, custom }: {
  legacy: boolean
  source: boolean
  append(rule: unknown): void
  custom(): void
}) {
  const { t } = useTranslation()
  const initial = ["==", legacy ? "name" : ["get", "name"], ""]
  const plain = { label: t("Add condition"), run: () => append(initial) }
  const actions: Action[] = [
    plain,
    { label: t("Add condition group"), run: () => append(["all", initial]) },
  ]
  if (!legacy) {
    if (!source) actions.push({
      label: t("By zoom level"),
      run: () => append(["step", ["zoom"], true, 10, [">=", ["get", "rank"], 1]]),
    })
    actions.push(
      { label: t("Match by field"), run: () => append(["match", ["get", "class"], "town", true, false]) },
      { label: t("Conditional branches"), run: () => append(["case", ["has", "name"], true, false]) },
      { label: t("Custom expression"), run: custom },
    )
  }
  return (
    <ButtonGroup className="w-full">
      <Button type="button" variant="outline" size="sm" className="flex-1" data-wd-key="layer-filter-button" onClick={plain.run}>
        <IconPlus data-icon="inline-start" />{plain.label}
      </Button>
      <FilterMenu label={t("More condition types")} trigger={<IconChevronDown />} actions={actions} />
    </ButtonGroup>
  )
}
