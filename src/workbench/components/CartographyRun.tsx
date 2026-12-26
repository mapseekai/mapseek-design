import { IconBolt, IconMapCheck, IconPalette, IconRoute, IconTextSize } from "@tabler/icons-react"
import { specialties, type Report, type Specialty } from "../lib/ai-run"
import { PromptInputButton } from "../ui/ai-elements/prompt-input"
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/components/tooltip"
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "../ui/components/dropdown-menu"
import { Confirmation } from "../ui/ai-elements/confirmation"
import { Plan, PlanAction, PlanContent, PlanDescription, PlanHeader, PlanTitle, PlanTrigger } from "../ui/ai-elements/plan"
import { Task, TaskContent, TaskItem, TaskItemFile, TaskTrigger } from "../ui/ai-elements/task"
import { Subagent, SubagentDetails, SubagentHeader } from "../ui/ai-elements/subagent"

export type RunSettings = { planMode: boolean; specialists: Specialty[] }
export const direct: RunSettings = { planMode: false, specialists: [] }

const modes = [
  { value: "direct", label: "直接执行", description: "按当前授权设置执行", icon: IconBolt },
  { value: "plan", label: "计划模式", description: "先列出修改，确认后再执行", icon: IconRoute },
] as const
const specialtyIcons = { color: IconPalette, labels: IconTextSize, check: IconMapCheck }

export function RunPicker({ settings, disabled, onChange }: {
  settings: RunSettings
  disabled: boolean
  onChange(settings: RunSettings): void
}) {
  const { planMode, specialists } = settings
  const mode = modes[planMode ? 1 : 0]
  const label = "配图模式：" + [mode.label, ...specialists.map(s => specialties[s])].join(" · ")
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              disabled={disabled}
              render={
                <PromptInputButton
                  aria-label={label}
                  variant={planMode || specialists.length ? "ghost-primary" : "ghost"}
                />
              }
            />
          }
        >
          <mode.icon aria-hidden />
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent side="top" align="start" className="w-72">
        <DropdownMenuRadioGroup
          aria-label="配图模式"
          value={mode.value}
          onValueChange={value => onChange({ ...settings, planMode: value === "plan" })}
        >
          {modes.map(({ value, label, description, icon: Icon }) => (
            <DropdownMenuRadioItem
              key={value} value={value} aria-label={label} aria-description={description} closeOnClick
            >
              <Icon aria-hidden />
              <span className="grid min-w-0 flex-1 gap-1 whitespace-normal">
                <span>{label}</span>
                <span className="text-body-sm text-muted-foreground">{description}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>专业分析（可多选）</DropdownMenuLabel>
          {(Object.keys(specialties) as Specialty[]).map(role => {
            const Icon = specialtyIcons[role]
            return (
              <DropdownMenuCheckboxItem
                key={role}
                checked={specialists.includes(role)}
                closeOnClick={false}
                onCheckedChange={checked => onChange({
                  ...settings, specialists: checked ? [...specialists, role] : specialists.filter(v => v !== role),
                })}
              >
                <Icon aria-hidden />
                {specialties[role]}
              </DropdownMenuCheckboxItem>
            )
          })}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <p className="px-2 py-1 text-body-sm whitespace-normal text-muted-foreground">
          计划与每项分析各调用一次模型，可能收费。
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function PlanDecision({ decide }: { decide: (approved: boolean) => void }) {
  return (
    <Confirmation title="执行这份计划？" state={{ status: "requested" }}
      description="执行时仍遵守当前授权设置。"
      labels={{ approve: "按计划执行", deny: "仅保留方案", requested: "待确认", pending: "提交中", error: "确认失败，请重试" }}
      onDecision={decision => decide(decision === "approve")} />
  )
}

export function ReviewCards({ report }: { report: Report }) {
  const { reviews, plan, status } = report
  return (
    <>
      {reviews.map(({ role, text }) => (
        <Subagent key={role} status="completed" defaultOpen={false}>
          <SubagentHeader title={specialties[role]} statusLabel="分析完成" />
          <SubagentDetails><div className="whitespace-pre-wrap wrap-anywhere">{text}</div></SubagentDetails>
        </Subagent>
      ))}
      {plan && (
        <div className="rounded-lg border border-border p-3">
          <Plan defaultOpen={status !== "done"}>
            <PlanHeader>
              <PlanTitle>{plan.title}</PlanTitle>
              <PlanDescription>{plan.summary}</PlanDescription>
              <PlanAction><PlanTrigger label="展开或收起计划" /></PlanAction>
            </PlanHeader>
            <PlanContent>
              {plan.steps.map((step, i) => (
                <Task key={i}>
                  <TaskTrigger title={(i + 1) + ". " + step.title} />
                  <TaskContent>
                    {step.layerIds.length > 0 && <TaskItem className="flex flex-wrap gap-1">
                      {step.layerIds.map((id, j) => <TaskItemFile key={j}>{id}</TaskItemFile>)}
                    </TaskItem>}
                    <TaskItem>{step.change}</TaskItem>
                  </TaskContent>
                </Task>
              ))}
            </PlanContent>
            {status === "planned" && <span className="text-body-sm text-muted-foreground">方案已保留，未执行修改</span>}
          </Plan>
        </div>
      )}
    </>
  )
}
