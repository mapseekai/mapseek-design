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
    backgroundColor: "color-mix(in oklch, {colors.primary}, transparent 20%)"
    textColor: "{colors.primary-foreground}"
  button-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.secondary-foreground}"
    typography: "{typography.body-md-medium}"
    rounded: "{rounded.md}"
    height: 32px
    padding: 0px 10px
  button-outline:
    backgroundColor: "{colors.background}"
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
    padding: 10px
  badge:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.body-md-medium}"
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

# Mapseek UI design rules

English | [简体中文](DESIGN.zh-CN.md)

## Overview

Mapseek UI is the interface system for GIS analysis, map styling, data inspection, and resource management. Keep layouts compact and state explicit. Maps, rasters, charts, coordinates, schemas, and resource metadata carry the visual weight. Interface chrome organizes and operates on that data.

The visual system combines neutral light and dark canvases, 1px borders with micro-radii, and one green accent reserved for the active action, focus, or selection. Geist Variable handles UI copy and headings. Geist Mono Variable aligns coordinates, identifiers, counts, and data values.

Core rules:

- Neutral light and dark canvases. Green signals state or action, never decoration.
- Geist Variable (with system CJK sans-serif fallbacks) for UI copy and headings, and Geist Mono Variable for coordinates, identifiers, statistics, and code.
- Micro-radius tokens derived from `--radius: 0.25rem` (`sm: 2px`, `md: 4px`, `lg: 6px`, `xl: 8px`). Override `--radius: 0rem` to switch to square corners everywhere.
- Control heights of 24px, 28px, 32px, 36px, and 40px on a 4px spacing grid. Reserve 40px (`xl`) for top-level icon-tool clusters.
- Borders and surface contrast define structure. Cards, accented panels, map controls, and floating overlays may add a single-layer shadow.
- Selected, loading, empty, error, and disabled states never rely on color alone.
- Desktop-first layouts stay legible when panels narrow.

### Source of truth

In Mapseek Design, edit theme tokens in `src/workbench/ui/styles/globals.css`, primitives in `src/workbench/ui/components/`, and domain blocks in `src/workbench/ui/blocks/`. Workbench layout overrides live in `src/workbench/styles/editor-overrides.css`. Preview the integrated editor through `demo/workbench.ts` with `bun run dev`.

The `registry/` and `packages/docs/` paths below refer to the upstream Mapseek UI repository. Check them when upgrading imported components:

- `registry/theme/registry.json` defines runtime theme variables, including dark-theme values, shadow and elevation scales, motion, charts, categories, and sidebar tokens.
- `registry/ui/` defines primitive variants, sizing, keyboard behavior, and accessibility.
- `registry/blocks/` composes primitives into GIS and resource-management patterns.
- `packages/docs/` hosts visual verification pages and embedded showcases under `packages/docs/src/showcases/`.
- The YAML frontmatter at the top of this file mirrors the primary light-theme tokens consumed by components. When a runtime token is not listed here, read `registry/theme/registry.json` instead of inventing a competing token.

## Colors

Mapseek uses a green-axis OKLCH palette over low-chroma neutrals. Primary green marks active state so maps, raster previews, charts, and symbology keep visual priority.

### Action, state, and text

- **Primary** (`{colors.primary}`) marks the main action, selected navigation item, keyboard focus ring, and key progress indicators. Pair it with `{colors.primary-foreground}`.
- **Focus ring** uses `{colors.ring}` at 20% opacity and 3px width across keyboard-focusable controls.
- **Secondary** (`{colors.secondary}`) and **accent** (`{colors.accent}`) cover lower-emphasis actions and grouped choices, paired with their `*-foreground` tokens.
- **Hover and persistent selection** use separate surfaces. Ordinary interactive elements hover with `{colors.accent}` at 50% opacity (a neutral gray that darkens hovered text to `{colors.foreground}`). Persistent selections and active controls use `{colors.selection-bg}` with `{colors.primary}` text (optionally stepping to `{colors.selection-bg-deep}`), keep both fill and primary text on hover, and add selected semantics, an edge, a checkmark, or another lasting indicator. `aria-expanded` disclosure triggers are not persistent selections and keep normal hover styling while open. Two exceptions apply. Card elements (resource cards, icon tiles) use a 5% `{colors.primary}` fill and 1px primary ring for both hover and selection, with selected semantics or a checkmark persisting the state. Drag and resize handles (splitter strips, reorder grips) use a `{colors.primary}` hover tint (around 40%) because neutral 50% accent is too faint on thin handles.
- **Transparency mixing.** When mixing one semantic color token with `transparent`, state the target alpha (such as primary at 80%). Both `color-mix(in oklch, ...)` and Tailwind opacity utilities compiled to `color-mix(in oklab, ...)` are valid for single-color transparency. When mixing two visible colors, declare the interpolation space explicitly, and include the hue interpolation method for OKLCH mixes.
- **Destructive**, **warning**, and **info** carry semantic meaning only. Always pair them with text or an icon. Keep destructive buttons tinted rather than solid red.

### Surfaces, borders, and dark theme

- **Background** (`{colors.background}`) is the application floor. **Card** and **popover** are elevated surfaces with matching foreground tokens.
- **Muted** styles table headers, metadata bands, and empty-state placeholders. Do not use it as a default hover fill, and do not use `{colors.muted-foreground}` for essential small text.
- **Border** defines standard 1px boundaries. **Border-strong** marks emphasized boundaries and active drop targets.
- Text inputs and selection controls use `{colors.input}` for borders and `{colors.input-surface}` for fills. Light mode keeps input fills transparent.
- Dark mode keeps the same semantic token names with `.dark` runtime values rather than mechanical color inversion. Dark panels stay slightly lighter than the floor, and editable inputs use a quiet translucent fill.
- **Dark-mode emphasis foregrounds invert to dark text.** In dark mode, `{colors.primary}`, `{colors.destructive}`, and sidebar-primary keep slightly brightened brand hues while their foregrounds switch to dark text (`oklch(0.1500 0.0100 149)` or `oklch(0.1000 0 0)`). White text on those brightened fills drops below 3:1 contrast, while dark text reaches roughly 7:1. Do not change those foregrounds back to white without darkening the fill.
- **Light-mode contrast.** In light mode, `{colors.primary}` (`oklch(0.5350 0.1680 149)`) achieves 4.72:1 against `{colors.primary-foreground}` and `{colors.card}`, passing WCAG AA (4.5:1). `{colors.warning}`, `{colors.info}`, and `{colors.destructive}` also meet WCAG AA on light surfaces.

### Data palettes

Chart and category palettes are runtime extensions. Keep their declared order in `registry/theme/registry.json` unless domain data defines a fixed semantic mapping. Color ramps, satellite imagery, and map symbology are content palettes and never override interface colors.

## Typography

Mapseek pairs **Geist Variable** (with system CJK sans-serif fallbacks) for UI prose and headings with **Geist Mono Variable** for coordinates, filenames, field names, timestamps, storage counts, and code.

### Type scale

| Token | Size | Weight | Line height | Letter spacing | Use |
|---|---:|---:|---:|---:|---|
| `{typography.headline-lg}` | 18px | 600 | 1.2 | -0.02em | Page and major panel titles |
| `{typography.headline-md}` | 15px | 600 | 1.25 | -0.02em | Dialog and section titles |
| `{typography.headline-sm}` | 14px | 500 | 1.3 | -0.01em | Card titles and grouped controls |
| `{typography.body-base}` | 16px | 400 | 1.5 | 0 | Root document scale and long prose |
| `{typography.body-lg}` | 14px | 400 | 1.5 | 0 | Prominent interface copy and resource names |
| `{typography.body-lg-medium}` | 14px | 500 | 1.5 | 0 | Emphasized resource names and identifiers |
| `{typography.body-md}` | 14px | 400 | 1.3333 | 0 | Table cells, fields, panels, and `xs` button labels |
| `{typography.body-md-medium}` | 14px | 500 | 1.3333 | 0 | Interactive controls, tabs, badges, and table headers |
| `{typography.body-md-strong}` | 14px | 600 | 1.3333 | 0 | Panel and section titles in dense areas |
| `{typography.body-sm}` | 12px | 400 | 1.5 | 0 | Metadata, counts, and compact status text |
| `{typography.body-sm-medium}` | 12px | 500 | 1.5 | 0 | Emphasized metadata and compact table headers |
| `{typography.label-sm}` | 11px | 500 | 1.2 | 0.04em | Compact taxonomy and eyebrow labels |
| `{typography.label-md}` | 10px | 500 | 1.2 | 0.04em | Short taxonomy and section labels |
| `{typography.data-display}` | 42px | 600 | 1 | -0.02em | Exceptional data or specimen previews |

### Type rules

- Stick to font weights 400, 500, and 600. Do not use `{typography.data-display}` for regular page headings.
- **Legacy naming.** `label-sm` (11px) is intentionally larger than `label-md` (10px) for backward compatibility. Do not swap their names. `body-lg` and `body-md` are both 14px and differ only in line height (1.5 versus 1.3333). Choose by content density.
- Use uppercase with tracking only on short taxonomy or eyebrow labels, never on sentences or buttons.
- Enable tabular numerals for coordinates, statistics, storage figures, timestamps, and counts.
- Truncate long identifiers with a discoverable full value or let them scroll horizontally. Never shrink font size until text becomes illegible.
- Do not add a separate display font. Build hierarchy with size, weight, spacing, and borders.

## Layout

Layouts are desktop-first on a 4px grid, with 2px and 6px intermediate steps for tight alignment. Group related controls closely and separate unrelated groups clearly.

### Spacing scale

- `{spacing.hairline}` (1px): rules and borders.
- `{spacing.micro}` (2px): icon alignment and tight state indicators.
- `{spacing.xs}` (4px) and `{spacing.sm}` (6px): compact toolbar and control gaps.
- `{spacing.md}` (8px) and `{spacing.lg}` (12px): field groups, row padding, and small containers.
- `{spacing.xl}` (16px): standard card, dialog, and panel padding.
- `{spacing.2xl}` (24px) and `{spacing.3xl}` (32px): major separations and spacious empty states.

### Application shell

- The standard layout stacks a top bar over a horizontal sequence of navigation or resource rail, working canvas, and contextual panel or overlay.
- Keep every control in a toolbar cluster at one height. Put persistent actions in the top bar or a panel footer. Reserve a center column for centered `xl` icon-tool clusters, and collapse secondary context at intermediate widths before it overlaps the center controls.
- Give sidebars and editors fixed widths, 1px borders, and independent scroll containers. Give the primary working canvas remaining width with `min-width: 0`.
- Use `auto-fill` with domain-specific minimum card widths for resource grids. Give tables a bounded container with horizontal overflow instead of squashing columns.
- Field rows can be vertical, inline, or responsive. When space allows, keep a fixed label column beside a flexible content column.
- Mark required fields with `FieldLabel required` or `FieldLegend required`, which append a destructive-red `*` after the label. Keep native `required` or `aria-required` attributes on the control itself.

### Responsive behavior

- Below 640px, stack dialog footer actions, keep 16px viewport margins, collapse multi-column grids, and move secondary panels behind explicit triggers.
- From 640px to 1023px, protect the working canvas first. Collapse or overlay secondary rails before they squeeze the map, table, or editor.
- At 1024px and wider, render the full desktop shell with persistent sidebars, toolbars, canvas, and contextual panels.
- Wrap toolbars only at action-group boundaries. Move low-frequency actions into an overflow menu.

## Elevation and depth

Borders and surface contrast establish hierarchy first. Single-layer shadows reinforce depth on cards, emphasized panels, map controls, and floating overlays without replacing 1px borders.

| Level | Treatment | Use |
|---|---|---|
| Flat | Background only | App shell, map canvas, content regions |
| Structured | 1px `{colors.border}`, optional single-layer shadow (`--shadow-xs` or `--shadow-sm`) | Panels, tables, cards, grouped controls, emphasized containers |
| Selected | Selection fill plus primary edge or indicator | Current row, resource, layer, or navigation item |
| Floating | Popover surface with 1px border or ring plus `--elevation-popup` (menus, popovers) or `--elevation-modal` (dialogs, sheets) | Menus, popovers, dialogs, sheets, toasts |
| Map floating | Bordered surface with clear contrast plus `--shadow-map-float` | Controls directly above map content |

- Tooltips are an explicit exception. They use an inverted surface (`{colors.foreground}` fill with `{colors.background}` text and no border) so hints stay distinct from interactive popovers and menus.
- **Shadows.** Single-layer shadows (`--shadow-2xs` through `--shadow-md`, `--shadow-map-float`, `--elevation-popup`, and `--elevation-modal`) are allowed on cards, emphasized containers, map controls, and overlays. In dark mode, `--shadow-color` darkens automatically alongside `--elevation-popup` and `--elevation-modal`. Avoid heavy blurred drop shadows, colored glows, and nested shadow stacks.
- Dialog backdrops stay light (`black/10`) and may apply a subtle blur so spatial context stays visible.
- Keep transitions short and functional (opacity, color, small transforms). Respect reduced-motion preferences and avoid long animations on routine interactions.
- Use these `z-index` tiers instead of arbitrary values:

| Tier | Use |
|---|---|
| `z-[1]` / `z-10` | Local stacking (sticky headers, group headers, focused button-group or tab items) |
| `z-20` | App top bar, panel headers, and local action badges |
| `z-30` | In-workspace embedded sheets (such as `AttrTableSheet`) |
| `z-50` | Standalone popovers and modals (Popover, Dropdown, ContextMenu, Select, Dialog, AlertDialog, Tooltip) |
| `z-[1060]` | Global slide-over drawer (`Sheet`) |

## Shapes

All radii derive from `--radius` (default `0.25rem`, or 4px). Setting `--radius: 0rem` switches every primitive to square corners without editing component code.

| Token | Formula | Default | Use |
|---|---|---:|---|
| `{rounded.none}` | `0px` | 0px | Edge-flush panels, drawers (`Sheet`), scrollbars, row or grid buttons |
| `{rounded.sm}` | `calc(var(--radius) * 0.5)` | 2px | Checkboxes, badges, tags, kbd, sliders, progress, skeletons, `xs` buttons, menu items |
| `{rounded.md}` | `var(--radius)` | 4px | Standard buttons, inputs, selects, toggles, tooltips, bubbles, toasts |
| `{rounded.lg}` | `calc(var(--radius) * 1.5)` | 6px | Cards, tables, popovers, dropdown and context menus, command panels, alerts, artifacts |
| `{rounded.xl}` | `calc(var(--radius) * 2)` | 8px | Dialogs and alert dialogs |
| `{rounded.full}` | `9999px` | 9999px | Circular status dots, avatars, radio controls, pill switches, dismiss buttons |

- Keep corner radii at or below 8px at the default scale. Do not add large pill buttons or card radii of 12px or more.
- Icon-only controls are square in 24px, 28px, 32px, 36px, and 40px (`xl`) sizes. The `xl` tier holds a 20px icon and belongs only in toolbars with at least a 40px inner row.
- Use Tabler Icons consistently, matching icon size and stroke weight within each row or toolbar.
- Use 1px separators. Do not stack outlines, use thick strokes, or add decorative frames.
- Keep upstream Mapseek UI's `public/img/mapseek.png` unmodified. This workbench uses `src/workbench/assets/mapseek-mark.svg`.
- Restrict checkerboards, color ramps, glyph samples, and map thumbnails to bounded data-preview regions.

## Components

Ownership flows in four layers: theme tokens define semantic values, primitives define reusable behavior, domain blocks compose GIS patterns, and product screens supply data and business actions.

### Styling ownership and lint

In this repository, run `bun run lint` (Oxlint and Knip), `bun run typecheck`, and `bun run test`. Verify the standalone build with `bun run build:demo --base=/mapseek-design/`.

The rules below also apply in the upstream Mapseek UI checkout (checked via `pnpm lint:all`). Oxlint enforces `shadcn/no-restyle`, `shadcn/no-raw-colors`, `shadcn/no-unknown-classes`, and `shadcn/require-static-classes` via `.oxlintrc.json`. Upstream `packages/docs/src/showcases` and `examples` also enforce `shadcn/no-inline-styles`. `shadcn/no-restyle` checks primitive consumers while `registry/ui` owns primitive implementations. Reserve `className` on consumers for placement, width, overflow, and responsive layout, and put reusable appearance and state in primitive props:

- `Button`: use `variant="plain"` for background-free text actions, `field` for input-like triggers, `card` for resource previews, `menu` for selectable options, `nav` and `nav-leaf` for sidebar navigation rows, `row` for interactive data rows, and `map` for opaque map controls. Use `selected` for persistent selection and `tone` for muted, primary, or destructive text. Keep `aria-pressed`, `aria-current`, or the matching selection attribute at the call site.
- `Button` content, tile, card, and menu sizes own their padding and gaps. `motion="none"` disables press translation on row actions. `reveal` keeps hover actions visible on focus and touch. The tiny `dismiss` variant is the circular overlay exception for removing color stops.
- `FieldGroup`, `Field`, and `FieldSet` use `density` for compact spacing. `FieldGroup` panel, section, and options variants own their borders and padding.
- `Input` uses `controlSize`, `leadingIcon`, and `numeric`. `InputNumber` uses `reserveControls` to hold steady control width. Avoid descendant-selector overrides.
- `PopoverContent` (`flush`, `bare`, `compact`) and `DialogContent` (`flush`, `panel`) variants own content spacing. `ToggleGroupItem selection="soft" | "solid"`, category and status `Badge` variants, and `Progress tone="warning" | "destructive"` keep state colors inside primitives.

Wrap headless layout primitives in plain containers for one-off borders or padding. Do not disable lint rules or smuggle arbitrary styles through alternate props.

### Buttons and actions

- **`button-primary`** is 32px tall with 14px medium text and 10px horizontal padding. Use one dominant primary action per local task. Hover softens intensity, active press can translate by 1px, and focus adds the 3px ring. The compact 24px `button-xs` is an explicit exception using 14px regular text.
- **Outline, secondary, ghost, and link variants** express lower hierarchy without introducing new action colors. Reserve `link` for real inline navigation or minimal-chrome actions.
- **`button-destructive`** uses a tinted destructive fill, `border-destructive/10` border, and destructive text. Hover increases fill and border to `hover:bg-destructive/20` and `hover:border-destructive/20`. Ask for confirmation before irreversible or hard-to-recover actions.
- **`button-group`** joins related buttons horizontally or vertically, collapses shared inner borders, and raises a focused child above its neighbors.
- **Icon buttons** are square from 24px to 40px. The 40px `xl` size holds a 20px icon for top-level toolbars with a 40px inner row. Every icon button needs an accessible name, plus a tooltip when the icon is not self-evident.

### Forms and selection

- **`input`** is 32px tall with `{rounded.md}` corners, 14px regular text, a 1px `{colors.input}` border, 10px horizontal padding, and a transparent fill in light mode. Placeholders assist labels but never replace them.
- **Transparent input contrast contract.** `input`, `textarea`, `input-group` (including combobox inputs), `select-trigger`, `native-select`, and `combobox-chips` use `{colors.input-surface}`. Evaluate their text contrast after compositing over the host surface. Mount them only on `background`, `card`, or `popover`, meeting at least 4.5:1 text contrast in every theme. Never place them directly over `primary`, `destructive`, imagery, maps, charts, or unlisted colored fills (`muted` is not approved unless added to the contrast matrix). Select and combobox popups stay opaque `{colors.popover}`. Individual chips keep their own state fills.
- **`field`** composes label, description, control, and error. Invalid controls set `aria-invalid` and display visible error text. `FieldError` announces errors with `role="alert"`.
- **`button-radio-group`** connects radio choices in 24px, 28px, 32px, and 36px (`xs`, `sm`, `default`, `lg`) heights. Default selection uses solid `{colors.primary}` with `{colors.primary-foreground}` text. `soft` selection uses `{colors.selection-bg}` with `{colors.primary}` text and stays selected on hover.
- **Checkbox, switch, slider, select, combobox, toggle, and tabs** preserve Base UI keyboard semantics and show a persistent indicator for checked or selected states.
- **Compact selection controls separate visual size from hit area.** Checkbox and radio indicators are 16x16px and the slider thumb is 12x12px, while pseudo-elements expand their pointer targets to 40x32px, 32x32px, and 28x28px. These indicators sit outside the 24px to 36px single-line control scale. `textarea` starts at a 64px minimum height (two input rows) and grows with content, also outside that scale.
- **`switch`** tracks are 32x18px with a 16px thumb (`default`) and 24x14px with a 12px thumb (`sm`). An `after` hit area extends 8px above and below the track. Switch tracks are an explicit exception to the general control-height scale.

### Containers and overlays

- **`card`** groups related content inside a 1px `{colors.border}` boundary with `{rounded.lg}` radius, 16px default padding, and a 12px compact variant.
- **`dialog`** uses `DialogContent` containing `DialogHeader`, `DialogBody`, and `DialogFooter`, with 16px padding, a clear title, and end-aligned footer actions that stack on narrow screens.
- **`sheet`** handles long editing or detail views. Popovers, dropdowns, context menus, command panels, and tooltips handle local floating choices without blocking the main canvas.

### Data and domain blocks

- **`table`** uses a bordered, horizontally scrollable container with a 40px header. Cells keep readable 14px regular text. Headers use 14px medium text.
- **`badge`** is 20px tall with 8px horizontal padding for short, high-emphasis states or counts. Default uses primary green with primary-foreground text. `secondary`, tinted `destructive`, `outline` (primary border and text), `ghost`, and `link` variants cover lower hierarchy.
- **`tag`** is a static Badge-derived label for low-noise categories, brief metadata, and lightweight state in `xs`, `sm`, `default`, `lg`, and `xl` heights (12px, 16px, 20px, 24px, 28px). Tags use soft tinted outlines for category colors (`green`, `blue`, `yellow`, `orange`, `purple`, `cyan`, `gray`) plus semantic `info` and `destructive` tones. Every tier keeps zero radius and scales padding, gap, and direct SVG sizes together. Tags sit outside the 24px to 40px control scale. Never place long values in a Tag or make it clickable as a link or button.
- **Badge versus Tag.** Use `Badge` for short statuses or counts that need emphasis. Use `Tag` for static taxonomy, metadata, and quiet semantic labels beside dense content.
- **Feedback components** (progress, skeleton, empty state, toast, notification center) match the persistence of the state. Never store persistent state only inside a temporary toast.
- **`MapControls`, `MapCoordinateStatus`, and `MapSwitcher`** use `--shadow-map-float` and keep labels or tooltips.
- **`LayerPanel`, `AttrTable`, `AttrInspector`, and `JSONEditor`** match primitive density, injected labels, overflow behavior, and state clarity.

### Chat and AI elements

- **Chat primitives** (`MessageScroller`, `Message`, `Bubble`, `Attachment`, `Marker`) and **`registry/ai-elements/*`** (`Conversation`, `PromptInput`, `Reasoning`, `Plan`, `Tool`, `Task`, `Queue`, `Sources`, `InlineCitation`, `Confirmation`, `CodeBlock`, `Shimmer`) follow the same micro-radius, 1px-border, monospace contract. Apply `wrap-anywhere` or `wrap-break-word` to message and tool bodies so long coordinates, file paths, and JSON do not overflow.
- **Conversation structure.** Compose threads with `MessageScroller`, `Message`, and `Bubble` (using `align` and `variant` for speaker and tone), attach files with `Attachment`, and insert system notes or dividers with `Marker`.
- **Collapsible process blocks.** Keep `Reasoning`, `Tool`, `Task`, `Plan`, `Queue`, and `Sources` compact with clear status semantics and persistent expand and collapse controls.
- **Streaming shimmer.** `Shimmer` reuses `@keyframes mapseek-ai-shimmer` from `registry/theme/registry.json` and keeps `motion-safe` and `forced-colors` fallbacks.

## Do and don't

### Do

- Use semantic theme tokens and existing primitive variants before writing local styles.
- Align neighboring controls to one height and keep the 4px spacing grid.
- Reserve primary green for primary actions, focus, selection, and key progress.
- Pair state colors with text, an icon, a border, progress, or another structural cue.
- Check light mode, dark mode, keyboard navigation, RTL, narrow widths, overflow, reduced motion, and loading, empty, and error states.
- Update theme tokens, this document, its Chinese companion, and any affected showcases together when a public visual contract changes.

### Don't

- Do not add marketing-style whitespace, hero display typography, gradients, glassmorphism, or decorative blur.
- Do not use large corner radii (`>= 12px`) on controls, cards, panels, dialogs, menus, or fields. Drive every radius through `--radius`.
- Do not use heavy blurred drop shadows, colored glows, or stacked shadows on nested containers. Keep shadows secondary to 1px borders.
- Do not use primary green for unrelated categories, every chart series, or decoration.
- Do not copy raw color literals into components when a semantic token exists.
- Do not hide essential actions behind unlabeled icons, hover-only states, or color-only cues.
- Do not duplicate primitive behavior or hardcode product copy and network calls inside reusable domain blocks.
