import { IconArrowUpRight, IconSparkles } from "@tabler/icons-react"
import { Suggestion } from "../ui/ai-elements/suggestion"

const suggestions = [
  {
    title: "夜间底图",
    detail: "深色背景，突出道路和水系",
    prompt: "将底图调整为深色夜间风格，突出主干道和水系，保持文字清晰。",
    palette: ["#192d47", "#24475a", "#365373", "#3389be", "#f9c271"],
  },
  {
    title: "自然配色",
    detail: "用蓝绿区分水域与植被",
    prompt: "将地图调整为自然清新的配色，用柔和的蓝绿区分水域和植被，降低建筑和次要道路的视觉权重。",
    palette: ["#e6eadf", "#99d1a6", "#ffffff", "#78bed9", "#fffef2"],
  },
  {
    title: "标注检查",
    detail: "检查文字对比度和层级",
    prompt: "请检查当前地图的标注层级、字号和文字对比度，先给出优化建议，不修改样式。",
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
        <h3 className="m-0! text-headline-lg">想怎样调整地图？</h3>
        <p className="text-body-sm text-muted-foreground">选择一个起点，或直接描述你的想法</p>
      </div>
      {suggestions.map(({ title, detail, prompt }, i) => (
        <Suggestion
          key={title}
          variant="outline"
          size="item"
          className="group w-full sm:justify-start sm:text-start"
          suggestion={prompt}
          onClick={onSelect}
        >
          <span className="hidden h-12 w-16 shrink-0 sm:block">
            <SampleMap index={i} />
          </span>
          <span className="grid min-w-0 flex-1 gap-1">
            <span className="text-body-md-strong">{title}</span>
            <span className="hidden text-body-sm text-muted-foreground sm:block">{detail}</span>
          </span>
          <IconArrowUpRight className="me-1 hidden size-4 text-muted-foreground group-hover:text-primary sm:block" />
        </Suggestion>
      ))}
    </div>
  )
}
