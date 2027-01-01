import React, { useMemo, useRef, useState } from "react"
import { isExpression } from "@maplibre/maplibre-gl-style-spec"
import { IconAdjustmentsHorizontal } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../../ui/components/button"
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/components/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "../../ui/components/tooltip"
import { type LayerFieldMetadata } from "../../hooks/use-layer-field-metadata"
import labelFromFieldName from "../../lib/label-from-field-name"
import type { StyleFieldSpec } from "../../../style-spec-types"
import { useIsFieldPopoverOpen, useSetActivePopoverField } from "./StylingPopoverContext"
import type { TransitionSpec } from "./TransitionStylingSection"
import { parsePropertyStyle } from "../../../style-property-mode"
import { lazyPanel } from "../lazy-panel"

const PropertyStylingPopoverBody = lazyPanel(
  () => import("./PropertyStylingPopoverBody"), "Loading panel…", "Could not open panel.",
)

export type PropertyStylingPopoverProps = {
  fieldName: string
  fieldType: string
  fieldSpec: StyleFieldSpec | undefined
  value: unknown
  palette?: string[]
  layerFields?: LayerFieldMetadata[]
  transitionValue?: { duration?: number; delay?: number }
  transitionSpec?: TransitionSpec
  onChange(value: unknown): void
  onTransitionChange?(next: { duration?: number; delay?: number } | undefined): void
  open?: boolean
  onOpenChange?(open: boolean): void
  trigger?: React.ReactElement
  fixedEditor?: React.ReactNode
  extraActions?: React.ReactNode
  isDynamic?: boolean
}

function isInsideNestedPortal(target: EventTarget | null, selfEl: HTMLElement | null): boolean {
  if (!(target instanceof Element)) return false
  if (selfEl && selfEl.contains(target)) return true
  const nestedSelector =
    '[data-slot="popover-content"], [data-slot="select-content"], [data-slot="combobox-content"], [role="listbox"], [role="option"]'
  const matched = target.closest(nestedSelector)
  if (!matched) return false
  return !selfEl || matched !== selfEl
}

export const PropertyStylingPopover: React.FC<PropertyStylingPopoverProps> = ({
  fieldName,
  fieldType,
  fieldSpec,
  value,
  palette,
  layerFields,
  transitionValue,
  transitionSpec,
  onChange,
  onTransitionChange,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  trigger,
  fixedEditor,
  extraActions,
  isDynamic: propIsDynamic,
}) => {
  const { t } = useTranslation()
  const storeIsOpen = useIsFieldPopoverOpen(fieldName)
  const setStoreActiveField = useSetActivePopoverField()
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)

  const isOpen =
    controlledOpen !== undefined
      ? controlledOpen
      : setStoreActiveField
        ? storeIsOpen
        : uncontrolledOpen

  const setOpen = (next: boolean) => {
    if (controlledOnOpenChange) {
      controlledOnOpenChange(next)
    } else if (setStoreActiveField) {
      setStoreActiveField(next ? fieldName : null)
    } else {
      setUncontrolledOpen(next)
    }
  }

  const hasDynamic = useMemo(() => {
    if (propIsDynamic !== undefined) return propIsDynamic
    const effectiveInput =
      value === undefined && fieldSpec && isExpression(fieldSpec.default) ? fieldSpec.default : value
    return parsePropertyStyle(effectiveInput, fieldSpec, fieldName).mode !== "fixed"
  }, [propIsDynamic, value, fieldSpec, fieldName])

  const hasTransition = transitionValue !== undefined

  const tooltipLabel = t("Open settings for {{field}}", { field: t(labelFromFieldName(fieldName)) })

  const defaultTrigger = (
    <Button
      type="button"
      size="icon-sm"
      variant={hasDynamic ? "outline" : "subtle"}
      selected={hasDynamic}
      aria-label={t("Value options")}
      aria-description={t(labelFromFieldName(fieldName))}
      className="relative"
    >
      <IconAdjustmentsHorizontal size={14} stroke={1.75} />
      {hasTransition && !hasDynamic && (
          <span className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-primary" />
      )}
    </Button>
  )

  return (
    <Popover
      open={isOpen}
      modal={false}
      onOpenChange={(nextOpen, details) => {
        const popoverDetails = details as
          | { reason?: string; event?: { target?: EventTarget | null }; cancel?: () => void }
          | undefined
        if (
          !nextOpen &&
          (popoverDetails?.reason === "outside-press" || popoverDetails?.reason === "focus-out") &&
          isInsideNestedPortal(popoverDetails.event?.target ?? null, contentRef.current)
        ) {
          popoverDetails.cancel?.()
          return
        }
        if (nextOpen) PropertyStylingPopoverBody.preload()
        setOpen(nextOpen)
      }}
    >
      {trigger ? (
        <PopoverTrigger render={trigger} />
      ) : (
        <Tooltip>
          <TooltipTrigger render={<PopoverTrigger render={defaultTrigger} />} />
          <TooltipContent side="top">{tooltipLabel}</TooltipContent>
        </Tooltip>
      )}
      <PopoverContent
        ref={contentRef}
        side="right"
        align="start"
        sideOffset={40}
        collisionAvoidance={{ side: "shift", align: "shift" }}
        padding="none"
        className="max-h-popover-styling w-popover-styling overflow-hidden"
      >
        {isOpen ? (
          <PropertyStylingPopoverBody
            key={fieldType + "." + fieldName}
            fieldName={fieldName}
            fieldType={fieldType}
            fieldSpec={fieldSpec}
            value={value}
            palette={palette}
            layerFields={layerFields}
            transitionValue={transitionValue}
            transitionSpec={transitionSpec}
            onChange={onChange}
            onTransitionChange={onTransitionChange}
            onClose={() => setOpen(false)}
            fixedEditor={fixedEditor}
            extraActions={extraActions}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
