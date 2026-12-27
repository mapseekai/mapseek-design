---
version: "0.0.1"
name: Mapseek UI
description: "A compact, micro-radius design system for GIS analysis, map styling, data inspection, and resource management. It uses neutral OKLCH surfaces, a reserved green action color, Geist Sans for interface copy paired with Geist Mono for technical data, and a token-driven radius scale that switches cleanly to zero radius."
colors:
  background: "oklch(0.9760 0.0030 149)"
  foreground: "oklch(0.2200 0.0120 149)"
  card: "oklch(1 0 0)"
  card-foreground: "oklch(0.2200 0.0120 149)"
  popover: "oklch(1 0 0)"
  popover-foreground: "oklch(0.2200 0.0120 149)"
  primary: "oklch(0.5350 0.1680 149)"
  primary-foreground: "oklch(1 0 0)"
  secondary: "oklch(0.9320 0.0090 149)"
  secondary-foreground: "oklch(0.2600 0.0450 149)"
  muted: "oklch(0.9420 0.0050 149)"
  muted-foreground: "oklch(0.4600 0.0200 149)"
  accent: "oklch(0.9350 0.0040 149)"
  accent-foreground: "oklch(0.2200 0.0120 149)"
  destructive: "oklch(0.5550 0.1950 25)"
  warning: "oklch(0.5550 0.1550 60)"
  info: "oklch(0.5400 0.1650 245)"
  border: "oklch(0.9220 0.0040 149)"
  border-strong: "oklch(0.8400 0.0060 149)"
  input: "oklch(0.9220 0.0040 149)"
  input-surface: "transparent"
  ring: "oklch(0.5350 0.1680 149)"
  selection-bg: "oklch(0.9150 0.0520 149)"
  selection-bg-mid: "oklch(0.8750 0.0720 149)"
  selection-bg-deep: "oklch(0.8300 0.0900 149)"
typography:
  headline-lg:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline-md:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  headline-sm:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  body-base:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0px
  body-lg:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0px
  body-lg-medium:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: 0px
  body-md:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.3333
    letterSpacing: 0px
  body-md-medium:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.3333
    letterSpacing: 0px
  body-md-strong:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.3333
    letterSpacing: 0px
  body-sm:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0px
  body-sm-medium:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: 0px
  label-sm:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.04em"
  label-md:
    fontFamily: "Geist Variable, -apple-system, BlinkMacSystemFont, PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, ui-sans-serif, system-ui, sans-serif"
    fontSize: 10px
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.04em"
  data-display:
    fontFamily: "Geist Mono Variable, ui-monospace, SF Mono, Menlo, Consolas, PingFang SC, Microsoft YaHei, monospace"
    fontSize: 42px
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontFeature: '"tnum" 1, "zero" 1'
rounded:
  none: 0px
  sm: 2px
  md: 4px
  lg: 6px
  xl: 8px
  full: 9999px
spacing:
  hairline: 1px
  micro: 2px
  xs: 4px
  sm: 6px
  md: 8px
  lg: 12px
  xl: 16px
  2xl: 24px
  3xl: 32px
components:
  app-shell:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    typography: "{typography.body-md}"
    rounded: "{rounded.none}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.body-md-medium}"
    rounded: "{rounded.md}"
    height: 32px
    padding: 0px 10px
  button-primary-hover:
    backgroundColor: "color-mix(in oklab, {colors.primary} 80%, transparent)"
    textColor: "{colors.primary-foreground}"
  button-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.secondary-foreground}"
    typography: "{typography.body-md-medium}"
    rounded: "{rounded.md}"
    height: 32px
    padding: 0px 10px
  button-outline:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    typography: "{typography.body-md-medium}"
    rounded: "{rounded.md}"
    height: 32px
    padding: 0px 10px
  button-destructive:
    backgroundColor: "color-mix(in oklch, {colors.destructive}, transparent 90%)"
    textColor: "{colors.destructive}"
    typography: "{typography.body-md-medium}"
    rounded: "{rounded.md}"
    height: 32px
    padding: 0px 10px
  button-xs:
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    height: 24px
    padding: 0px 8px
  button-sm:
    typography: "{typography.body-md-medium}"
    rounded: "{rounded.md}"
    height: 28px
    padding: 0px 10px
  button-lg:
    typography: "{typography.body-md-medium}"
    rounded: "{rounded.md}"
    height: 36px
    padding: 0px 10px
  icon-button-xl:
    rounded: "{rounded.md}"
    size: 40px
  accent-surface:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-foreground}"
    rounded: "{rounded.md}"
  input:
    backgroundColor: "{colors.input-surface}"
    textColor: "{colors.foreground}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    height: 32px
    padding: 0px 10px
  input-border:
    backgroundColor: "{colors.input}"
    height: 1px
  divider:
    backgroundColor: "{colors.border}"
    height: 1px
  divider-strong:
    backgroundColor: "{colors.border-strong}"
    height: 1px
  focus-ring:
    backgroundColor: "{colors.ring}"
    size: 3px
  selected-surface:
    backgroundColor: "{colors.selection-bg}"
    textColor: "{colors.foreground}"
  selected-surface-emphasized:
    backgroundColor: "{colors.selection-bg-mid}"
    textColor: "{colors.foreground}"
  selected-surface-strong:
    backgroundColor: "{colors.selection-bg-deep}"
    textColor: "{colors.foreground}"
  warning-status:
    textColor: "{colors.warning}"
  info-status:
    textColor: "{colors.info}"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-foreground}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: 16px
  popover:
    backgroundColor: "{colors.popover}"
    textColor: "{colors.popover-foreground}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: 12px
  badge:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.body-sm-medium}"
    rounded: "{rounded.sm}"
    height: 20px
    padding: 0px 8px
  tag:
    rounded: "{rounded.sm}"
    height: 20px
  table-header:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.muted-foreground}"
    typography: "{typography.body-md-medium}"
    height: 40px
---

# Mapseek Design UI rules

English | [简体中文](DESIGN.zh-CN.md)

This document defines the visual tokens, layout rules, and component guidelines used in the Mapseek Design workbench. The YAML frontmatter above holds the machine-readable light-theme tokens.

## Overview

The workbench is a compact desktop-first interface for editing MapLibre styles and inspecting geographic data. Maps, layers, coordinates, and style schemas carry the visual focus. Panels and controls stay quiet and explicit about state.

Core rules:

- **Neutral canvases.** Light and dark themes use neutral surfaces. Primary green signals active action, focus, or selection, never decoration.
- **Paired Geist typography.** Interface copy and headings use Geist Variable (with system CJK sans-serif fallbacks). Coordinates, identifiers, counts, and JSON use Geist Mono Variable.
- **Token-driven micro-radii.** Radii derive from `--radius: 0.25rem` (`sm: 2px`, `md: 4px`, `lg: 6px`, `xl: 8px`). Setting `--radius: 0rem` switches every component to square corners.
- **Compact 4px sizing.** Controls use 24px, 28px, 32px, 36px, and 40px heights on a 4px grid. Reserve 40px (`xl`) for top-level icon-tool clusters.
- **Borders first.** 1px borders and surface contrast define structure. Cards, emphasized panels, map controls, and floating overlays may add restrained shadows.
- **Accessible states.** Selected, loading, empty, error, and disabled states never rely on color alone.

## Where UI files live

- `src/workbench/ui/styles/globals.css`: runtime theme tokens (light and `.dark` values, shadows, elevations, motion, and typography).
- `src/workbench/styles/editor-overrides.css`: workbench-specific layout overrides.
- `src/workbench/ui/components/`: reusable UI primitives (`Button`, `Input`, `InputNumber`, `Select`, `Combobox`, `Dialog`, `Popover`, `Timeline`, `MessageScroller`, `Badge`, `Tag`, and more).
- `src/workbench/ui/ai-elements/`: AI chat and planning elements (`attachments`, `chat`, `checkpoint`, `confirmation`, `context`, `lazy-markdown`, `markdown`, `model-selector`, `plan`, `prompt-input`, `subagent`, `suggestion`, `task`).
- `src/workbench/ui/blocks/`: GIS and style-editing blocks (`layer-style-editor`, `layer-editor-group`, `style-color-input`, `style-filter-editor`, `style-function-editor`, `style-editor-panel`, `style-editor-modal`, `json-editor`, `map-controls`, `map-coordinate-status`, `crs-picker`, `number-range-input`, `form-inputs`, `layout`, `product-logo`).
- `src/workbench/assets/mapseek-mark.svg`: workbench brand mark.

Preview changes with `bun run dev` (`demo/workbench.ts`). When a runtime token is not listed in the YAML frontmatter, read `src/workbench/ui/styles/globals.css` instead of inventing a competing token.

## Colors

The palette pairs low-chroma neutrals with a green-axis OKLCH accent.

### Action, hover, and selection

- **Primary.** `{colors.primary}` marks the dominant action, selected navigation item, keyboard focus ring, and key progress indicators, paired with `{colors.primary-foreground}`.
- **Focus ring.** Keyboard-focusable controls use `{colors.ring}` at 20% opacity and 3px width.
- **Secondary and accent.** `{colors.secondary}` and `{colors.accent}` cover lower-emphasis actions and grouped choices, paired with their `*-foreground` tokens.
- **Hover state.** Ordinary interactive elements hover with `{colors.accent}` at 50% opacity (a neutral gray that darkens hovered text to `{colors.foreground}`). `aria-expanded` disclosure triggers use this normal hover style while open.
- **Persistent selection.** Active selections use `{colors.selection-bg}` with `{colors.primary}` text (optionally stepping to `{colors.selection-bg-deep}`), keep both fill and primary text on hover, and pair with selected semantics, an indicator edge, or a checkmark.
- **Hover exceptions.** Card tiles use a 5% `{colors.primary}` fill and 1px primary ring for both hover and selection (with selected semantics or a checkmark persisting selection). Thin drag and resize handles use a `{colors.primary}` hover tint around 40% so they remain legible.
- **Transparency mixing.** Mixing one semantic token with `transparent` may use either `color-mix(in oklch, ...)` or Tailwind opacity utilities (`color-mix(in oklab, ...)`). Mixing two visible colors requires an explicit interpolation space, plus a hue interpolation method for OKLCH.
- **Semantic signals.** `destructive`, `warning`, and `info` carry semantic meaning only and must pair with text or an icon. Default destructive buttons stay tinted (`variant="destructive"`). Use `variant="destructive-solid"` only for final delete confirmations inside dialogs.

### Surfaces, borders, and dark mode

- **Floor and overlays.** `{colors.background}` is the application floor. `card` and `popover` are elevated surfaces with matching foreground tokens.
- **Muted surfaces.** `{colors.muted}` styles table headers, metadata bands, and empty states. Do not use it as a default hover fill, and do not use `{colors.muted-foreground}` for essential small text.
- **Borders.** `{colors.border}` defines standard 1px boundaries. `{colors.border-strong}` marks emphasized boundaries and active drop targets.
- **Inputs.** Inputs use `{colors.input}` for borders and `{colors.input-surface}` for fills (transparent in light mode, translucent in dark mode).
- **Dark-mode emphasis text.** In `.dark`, `{colors.primary}` and `{colors.destructive}` keep slightly brightened hues while their foregrounds switch to dark text (`--primary-foreground: oklch(0.1400 0.0120 149)` at roughly 8:1 contrast, `--destructive-foreground: oklch(0.1000 0 0)` at roughly 7:1, and `oklch(0.1500 0.0100 149)` for warning and info). White text on those fills drops below 3:1 contrast, so do not switch them back to white without darkening the base color.
- **Light-mode contrast.** `{colors.primary}` (`oklch(0.5350 0.1680 149)`) reaches 4.72:1 against `{colors.primary-foreground}` and `{colors.card}`, clearing WCAG AA (4.5:1), along with `{colors.warning}`, `{colors.info}`, and `{colors.destructive}`.
- **Content palettes.** Color ramps, satellite imagery, and map symbology never redefine interface tokens.

## Typography

Use **Geist Variable** (with system CJK fallbacks) for UI copy and headings, and **Geist Mono Variable** for coordinates, identifiers, field names, timestamps, counts, and JSON.

| Token | Size | Weight | Line height | Letter spacing | Use |
|---|---:|---:|---:|---:|---|
| `{typography.headline-lg}` | 18px | 600 | 1.2 | -0.02em | Page and major panel titles |
| `{typography.headline-md}` | 15px | 600 | 1.25 | -0.02em | Dialog and section titles |
| `{typography.headline-sm}` | 14px | 500 | 1.3 | -0.01em | Card titles and grouped controls |
| `{typography.body-base}` | 16px | 400 | 1.5 | 0 | Root document scale and prose |
| `{typography.body-lg}` | 14px | 400 | 1.5 | 0 | Prominent interface copy and resource names |
| `{typography.body-lg-medium}` | 14px | 500 | 1.5 | 0 | Emphasized resource names and identifiers |
| `{typography.body-md}` | 14px | 400 | 1.3333 | 0 | Table cells, fields, panels, and `xs` button labels |
| `{typography.body-md-medium}` | 14px | 500 | 1.3333 | 0 | Interactive controls, tabs, and table headers |
| `{typography.body-md-strong}` | 14px | 600 | 1.3333 | 0 | Panel and section titles in dense areas |
| `{typography.body-sm}` | 12px | 400 | 1.5 | 0 | Metadata, counts, and compact status text |
| `{typography.body-sm-medium}` | 12px | 500 | 1.5 | 0 | Badges, emphasized metadata, and compact table headers |
| `--body-xs` (runtime) | 11px | 400 | 1.4 | 0 | Icon-rail labels and compact captions |
| `--micro` (runtime) | 9px | 400 | 1.2 | 0 | Tight map or chart annotations |
| `{typography.label-sm}` | 11px | 500 | 1.2 | 0.04em | Compact taxonomy and eyebrow labels |
| `{typography.label-md}` | 10px | 500 | 1.2 | 0.04em | Short taxonomy and section labels |
| `{typography.data-display}` | 42px | 600 | 1 | -0.02em | Exceptional numeric display only |

### Type rules

- Stick to font weights 400, 500, and 600. Do not use `{typography.data-display}` for regular headings.
- **Token naming note.** `label-sm` (11px) is intentionally larger than `label-md` (10px) for token compatibility. Do not swap them. `body-lg` and `body-md` are both 14px and differ only in line height (1.5 versus 1.3333).
- Use uppercase with tracking only on short taxonomy or eyebrow labels, never on sentences or buttons.
- Enable tabular numerals (`tnum`) for coordinates, statistics, timestamps, and counts.
- Truncate long identifiers with a discoverable full value or horizontal scrolling. Never shrink text below legible size.

## Layout and spacing

Build on a 4px grid, with 2px and 6px intermediate steps for fine alignment:

- `{spacing.hairline}` (1px): rules and borders.
- `{spacing.micro}` (2px): icon alignment and tight state indicators.
- `{spacing.xs}` (4px) and `{spacing.sm}` (6px): compact toolbar and control gaps.
- `{spacing.md}` (8px) and `{spacing.lg}` (12px): field groups, row padding, and small containers.
- `{spacing.xl}` (16px): standard card, dialog, and panel padding.
- `{spacing.2xl}` (24px) and `{spacing.3xl}` (32px): major separations and empty states.

### Shell and responsiveness

- The workbench shell places a top bar above a horizontal row of icon rail, side panel, map canvas, and contextual panels.
- Match control heights within each toolbar cluster. Keep fixed widths, 1px borders, and independent scrolling on side panels, and give the main canvas remaining width with `min-width: 0`.
- Keep tables inside bounded horizontally scrollable containers rather than crushing columns.
- Workbench breakpoints use the `@container/workbench` container query (`40rem` = 640px and `64rem` = 1024px) rather than viewport media queries so embedded editors adapt to their host container width. Below 640px, stack dialog footer buttons, preserve 16px margins, and move secondary panels behind explicit triggers. Between 640px and 1023px, protect the map canvas first and collapse or overlay secondary panels when space narrows. At 1024px and wider, render the full desktop layout.

## Elevation, shadows, and shapes

1px borders establish structure first. Restrained shadows reinforce depth without replacing borders.

| Level | Treatment | Use |
|---|---|---|
| Flat | Background only | App shell, map canvas, content regions |
| Structured | 1px `{colors.border}`, optional `--shadow-xs` or `--shadow-sm` | Panels, tables, grouped controls, emphasized containers |
| Selected | Selection fill plus primary edge or indicator | Active row, layer, or navigation item |
| Floating | Popover surface, 1px border or ring, plus `--elevation-popup` or `--elevation-modal` | Menus, popovers, dialogs, toasts |
| Map floating | High-contrast bordered surface plus `--shadow-map-float` | Controls floating over map tiles |

- **Tooltips.** Tooltips invert (`{colors.foreground}` background with `{colors.background}` text and no border) so hints stay distinct from interactive menus.
- **Shadows and motion.** Use the theme shadow tokens (`--shadow-2xs` through `--shadow-lg`, `--shadow-map-float`, `--elevation-popup`, `--elevation-modal`). Avoid heavy custom drop shadows, colored glows, and stacked shadows on nested containers. Keep dialog scrims light (`black/10`), keep transitions short, and honor reduced-motion settings.
- **Stacking tiers.** Use standard Tailwind `z-*` classes (never arbitrary `z-[...]` values, which Oxlint rejects): `z-1` or `z-10` for local stacking (timeline connectors, sticky headers, focused group items), `z-20` for embedded workspace popups (`MapToolPopup`, `LayerMentionInput`) and panel headers, `z-30` for the top bar (`AppToolbar`), `z-40` for editor feedback banners (`EditorFeedback`), and `z-50` for standalone popovers, menus, dialogs, and tooltips.

### Corner radii and icons

| Token | Formula | Default | Use |
|---|---|---:|---|
| `{rounded.none}` | `0px` | 0px | Edge-flush panels, scrollbars, row buttons |
| `{rounded.sm}` | `calc(var(--radius) * 0.5)` | 2px | Checkboxes, badges, tags, kbd, sliders, progress, `InputGroupButton` `xs`, menu items |
| `{rounded.md}` | `var(--radius)` | 4px | Standard buttons (including `Button` `xs`), inputs, selects, toggles, tooltips, chat bubbles |
| `{rounded.lg}` | `calc(var(--radius) * 1.5)` | 6px | Tables, popovers, dropdown and context menus, alerts, dialogs, alert dialogs |
| `{rounded.xl}` | `calc(var(--radius) * 2)` | 8px | Reserved upper radius token (currently unused in primitives) |
| `{rounded.full}` | `9999px` | 9999px | Status dots, radio buttons, pill switches, dismiss buttons |

- Keep corner radii at or below 8px at the default scale. Drive radii through `--radius`.
- Icon-only buttons are square in 24px, 28px, 32px, 36px, and 40px (`xl`, holding a 20px icon for 40px toolbars). Always provide an accessible name, plus a tooltip when the icon is not self-evident.
- Use Tabler Icons consistently with matching size and stroke weight within each row or toolbar.

## Components and lint rules

Component ownership flows in four layers: theme tokens, primitives (`src/workbench/ui/components/`), domain blocks (`src/workbench/ui/blocks/`), and workbench views (`src/workbench/components/`).

### Lint enforcement

Run `bun run lint` (Oxlint and Knip), `bun run typecheck`, and `bun run test` after UI changes. `.oxlintrc.json` enforces these styling rules across component consumers:

- `shadcn/no-restyle` (allows layout classes only, disabled inside `src/workbench/ui/components/**`)
- `shadcn/no-raw-colors`
- `shadcn/no-arbitrary-values`
- `shadcn/no-inline-styles`
- `shadcn/no-unknown-classes`
- `shadcn/require-static-classes`

Use `className` on primitive consumers only for placement, width, overflow, and responsive layout. Express reusable appearance and state through primitive props:

- `Button`: use `variant` (`plain`, `field`, `card`, `menu`, `nav`, `nav-leaf`, `row`, `map`, `dismiss`, `destructive`, `destructive-solid`, and more), `selected`, `tone` (`muted`, `primary`, `destructive`), `motion="none"`, and `reveal`. Keep `aria-pressed` or `aria-current` at the call site.
- `Input`: use `controlSize`, `leadingIcon`, and `numeric`. `InputNumber`: use `controlSize` and `reserveControls`. Avoid descendant-selector overrides.
- `PopoverContent` (`variant="flush" | "bare" | "compact"`), `DialogContent` (`variant="flush" | "panel"`), `ToggleGroupItem` (`selection="soft" | "solid"`), `Badge`, `Tag` (`variant="outline" | "solid"`), and `Progress` (`tone="warning" | "destructive"`) own their internal spacing and state colors.

Wrap headless layout primitives in plain containers for one-off borders or spacing. Do not disable lint rules or pass styles through alternate props to bypass checks.

### Control contracts

- **Buttons.** `button-primary` is 32px tall with 14px medium text and 10px horizontal padding. Use one primary action per local task. Compact 24px `button-xs` uses 14px regular text and `rounded-md`. `button-destructive` uses a tinted fill (`bg-destructive/10 border-destructive/10`, raising to 20% on hover) and asks for confirmation before irreversible actions. `button-group` collapses shared inner borders and raises focused children.
- **Transparent inputs.** `input`, `textarea`, `input-group`, `select-trigger`, and combobox inputs use `{colors.input-surface}`. Mount them only on `background`, `card`, or `popover` so text meets at least 4.5:1 contrast in every theme. Never place them directly over `primary`, `destructive`, `muted`, maps, or imagery.
- **Compact selection controls.** Checkboxes and radios render 16x16px indicators, slider thumbs render 12x12px, and pseudo-elements expand hit areas to 40x32px, 32x32px, and 28x28px. `switch` tracks are 32x18px (`default`), 24x14px (`sm`), or 24x16px (`variant="square"`) with hit extensions of 12px horizontally and 8px vertically (`after:-inset-x-3 after:-inset-y-2`). `textarea` starts at 64px minimum height. These controls sit outside the 24px to 36px single-line scale.
- **Badge versus Tag.** `Badge` (20px tall, `text-body-sm-medium`, primary fill by default) highlights high-emphasis statuses or counts. `Tag` (12px to 28px static `rounded-sm` labels supporting `outline` and `solid` variants with category or semantic tones) labels quiet metadata alongside dense content. Never make a `Tag` clickable or fill it with long text.
- **AI chat elements.** Primitives (`MessageScroller`, `Message`, `Bubble`, `Attachment`, `Marker`) and `src/workbench/ui/ai-elements/*` follow the micro-radius, 1px-border, monospace contract. Apply `wrap-anywhere` or `wrap-break-word` to message and tool bodies so coordinates, file paths, and JSON never overflow.

## Do and don't

### Do

- Reuse theme tokens, primitives, and domain blocks before adding local styles.
- Align neighboring controls to one height on the 4px grid.
- Pair state color with text, an icon, a border, or another structural indicator.
- Verify light mode, dark mode, keyboard navigation, RTL, narrow widths, overflow, reduced motion, and loading, empty, and error states.
- Update `DESIGN.md` and `DESIGN.zh-CN.md` together when a visual contract changes.

### Don't

- Do not add marketing-style whitespace, hero display typography, gradients, glassmorphism, or decorative blur.
- Do not use corner radii of 12px or larger, heavy blurred drop shadows, colored glows, or stacked shadows.
- Do not use primary green for unrelated categories or decoration, and do not hardcode raw colors when a semantic token exists.
- Do not hide essential actions behind unlabeled icons, hover-only states, or color-only cues.
- Do not duplicate primitive behavior inside domain blocks or product screens.
