import { IconBolt, IconMapCheck, IconPalette, IconRoute, IconTextSize } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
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
  { value: "direct", label: "Direct execution", description: "Execute with current approval settings", icon: IconBolt },
  { value: "plan", label: "Plan mode", description: "List changes first, then execute after confirmation", icon: IconRoute },
] as const
const specialtyIcons = { color: IconPalette, labels: IconTextSize, check: IconMapCheck }

export function RunPicker({ settings, disabled, onChange }: {
  settings: RunSettings
  disabled: boolean
  onChange(settings: RunSettings): void
}) {
  const { t } = useTranslation()
  const { planMode, specialists } = settings
  const mode = modes[planMode ? 1 : 0]
  const label = t("Cartography mode: {{mode}}", {
    mode: [t(mode.label), ...specialists.map(s => t(specialties[s]))].join(" · "),
  })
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
          aria-label={t("Cartography mode")}
          value={mode.value}
          onValueChange={value => onChange({ ...settings, planMode: value === "plan" })}
        >
          {modes.map(({ value, label: optionLabel, description, icon: Icon }) => (
            <DropdownMenuRadioItem
              key={value} value={value} aria-label={t(optionLabel)} aria-description={t(description)} closeOnClick
            >
              <Icon aria-hidden />
              <span className="grid min-w-0 flex-1 gap-1 whitespace-normal">
                <span>{t(optionLabel)}</span>
                <span className="text-body-sm text-muted-foreground">{t(description)}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("Specialist analysis (multi-select)")}</DropdownMenuLabel>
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
                {t(specialties[role])}
              </DropdownMenuCheckboxItem>
            )
          })}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <p className="px-2 py-1 text-body-sm whitespace-normal text-muted-foreground">
          {t("Planning and each analysis call the model separately and may incur charges.")}
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function PlanDecision({ decide }: { decide: (approved: boolean) => void }) {
  const { t } = useTranslation()
  return (
    <Confirmation title={t("Execute this plan?")} state={{ status: "requested" }}
      description={t("Current approval settings still apply during execution.")}
      labels={{
        approve: t("Execute plan"),
        deny: t("Keep plan only"),
        requested: t("Pending approval"),
        pending: t("Submitting"),
        error: t("Confirmation failed. Please try again."),
      }}
      onDecision={decision => decide(decision === "approve")} />
  )
}

export function ReviewCards({ report }: { report: Report }) {
  const { t } = useTranslation()
  const { reviews, plan, status } = report
  return (
    <>
      {reviews.map(({ role, text }) => (
        <Subagent key={role} status="completed" defaultOpen={false}>
          <SubagentHeader title={t(specialties[role])} statusLabel={t("Analysis complete")} />
          <SubagentDetails><div className="whitespace-pre-wrap wrap-anywhere">{text}</div></SubagentDetails>
        </Subagent>
      ))}
      {plan && (
        <div className="rounded-lg border border-border p-3">
          <Plan defaultOpen={status !== "done"}>
            <PlanHeader>
              <PlanTitle>{plan.title}</PlanTitle>
              <PlanDescription>{plan.summary}</PlanDescription>
              <PlanAction><PlanTrigger label={t("Expand or collapse plan")} /></PlanAction>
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
            {status === "planned" && <span className="text-body-sm text-muted-foreground">{t("Plan kept; no changes applied")}</span>}
          </Plan>
        </div>
      )}
    </>
  )
}
