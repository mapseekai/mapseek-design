import { IconArrowUpRight, IconSparkles } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Suggestion } from "../ui/ai-elements/suggestion"

const suggestions = [
  {
    title: "Night basemap",
    detail: "Dark background highlighting roads and water",
    prompt: "Adjust the basemap to a dark night style, highlighting major roads and water features while keeping labels legible.",
    palette: ["#192d47", "#24475a", "#365373", "#3389be", "#f9c271"],
  },
  {
    title: "Natural palette",
    detail: "Use blues and greens to separate water and vegetation",
    prompt: "Adjust the map to a fresh natural palette using soft blues and greens to distinguish water and vegetation, reducing the visual weight of buildings and minor roads.",
    palette: ["#e6eadf", "#99d1a6", "#ffffff", "#78bed9", "#fffef2"],
  },
  {
    title: "Label check",
    detail: "Review text contrast and visual hierarchy",
    prompt: "Review the current map's label hierarchy, font sizes, and text contrast. Suggest improvements first without modifying the style.",
    palette: ["#f3eee6", "#e6dccc", "#fff", "#bfd8e4", "#ffffff"],
  },
]

// Illustrative swatches only. No map instances or tile requests in the sidebar.
function SampleMap({ index }: { index: number }) {
  const [land, park, road, river, major] = suggestions[index].palette
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 76 54"
      className="size-full rounded-md"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="76" height="54" fill={land} />
      <path d="M-2 0H33L27 12L9 21L-2 14ZM48 54L57 36L78 31V54Z" fill={park} />
      <g fill="none">
        <path
          d="M0 3L76 40M0 13L76 50M0 23L76 60M0 34L45 56M24 -2L76 23M43 -2L76 14M17 -2L-5 43M31 -2L1 57M45 -2L15 57M59 -2L29 57M73 -2L43 57M87 -2L57 57"
          stroke={road}
          strokeWidth="1.3"
        />
        <path d="M64 -6C41 9 65 23 33 30S14 43 5 60" stroke={river} strokeWidth={index === 1 ? 12 : 7} />
        <path
          d="M-4 45L28 18L78 6M9 -4L31 17Q38 25 42 39L53 58"
          stroke={major}
          strokeWidth={index === 0 ? 1.8 : 3}
        />
      </g>
      {index === 2 && (
        <text
          x="38"
          y="36"
          fontSize="25"
          fontFamily="Georgia,serif"
          fontWeight="bold"
          textAnchor="middle"
          fill="currentColor"
          className="text-sidebar-foreground"
          stroke={land}
          strokeWidth="3"
          paintOrder="stroke"
        >
          Aa
        </text>
      )}
    </svg>
  )
}

export function CartographySuggestions({ onSelect }: { onSelect: (text: string) => void }) {
  const { t } = useTranslation()
  return (
    <div className="my-auto grid shrink-0 grid-cols-3 gap-2 sm:grid-cols-1 sm:py-4">
      <div className="mb-3 hidden flex-col sm:flex items-center gap-2 text-center">
        <div className="relative grid h-16 w-full place-items-center overflow-hidden text-primary">
          <svg
            aria-hidden="true"
            viewBox="0 0 280 66"
            className="absolute h-full w-full"
            fill="none"
            stroke="currentColor"
            strokeWidth=".8"
          >
            {Array.from({ length: 10 }, (_, i) => (
              <path
                key={i}
                opacity={0.26 - i * 0.023}
                d="M-2 52C40 52 41 14 84 29S143 70 183 29S247 26 282 10"
                transform={`translate(0 ${i * 4 - 17})`}
              />
            ))}
          </svg>
          <span className="relative grid size-12 place-items-center rounded-full bg-selection-bg ring-4 ring-card">
            <IconSparkles className="size-6" stroke={1.6} />
          </span>
        </div>
        <h3 className="m-0! text-headline-lg">{t("How would you like to style the map?")}</h3>
        <p className="text-body-sm text-muted-foreground">{t("Choose a starting point or describe what you have in mind")}</p>
      </div>
      {suggestions.map(({ title, detail, prompt }, i) => (
        <Suggestion
          key={title}
          variant="outline"
          size="item"
          className="group w-full sm:justify-start sm:text-start"
          suggestion={t(prompt)}
          onClick={onSelect}
        >
          <span className="hidden h-12 w-16 shrink-0 sm:block">
            <SampleMap index={i} />
          </span>
          <span className="grid min-w-0 flex-1 gap-1">
            <span className="text-body-md-strong">{t(title)}</span>
            <span className="hidden text-body-sm text-muted-foreground sm:block">{t(detail)}</span>
          </span>
          <IconArrowUpRight className="me-1 hidden size-4 text-muted-foreground group-hover:text-primary sm:block" />
        </Suggestion>
      ))}
    </div>
  )
}
