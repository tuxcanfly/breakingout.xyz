import { useMemo, useState } from "react"
import type { ScreenerAsset } from "../types"
import type { CustomTheme } from "../lib/useLocalStore"
import {
  Search,
  ChevronRight,
  ChevronDown,
  TrendingUp,
  Plus,
  Trash2,
  ArrowUpRight,
  Layers,
  X,
} from "lucide-react"

interface Props {
  assets: ScreenerAsset[]
  allAssets: ScreenerAsset[]
  customThemes: CustomTheme[]
  onAddCustomTheme: (name: string, parentTheme: string, tickers: string) => boolean
  onRemoveCustomTheme: (id: string) => void
  onPickAsset: (asset: ScreenerAsset) => void
  onFilterScreener: (filter: { theme?: string; subtheme?: string; customTickers?: string[] }) => void
}

type Mode = "subthemes" | "themes"
type HorizonKey = "change24h" | "pct1W" | "pct1M" | "pct3M" | "pct6M" | "pct1Y" | "adrPercent"
type SortMode = "short" | "climbers" | "conviction" | "breadth" | "count"

const SHORT_OPTIONS: Array<{ key: HorizonKey; label: string }> = [
  { key: "change24h", label: "24h" },
  { key: "pct1W", label: "5D / 1W" },
  { key: "pct1M", label: "1M" },
  { key: "pct3M", label: "3M" },
]

const LONG_OPTIONS: Array<{ key: HorizonKey; label: string }> = [
  { key: "pct1M", label: "1M" },
  { key: "pct3M", label: "3M" },
  { key: "pct6M", label: "6M" },
  { key: "pct1Y", label: "1Y" },
  { key: "adrPercent", label: "ADR %" },
]

interface ClusterNode {
  id: string
  name: string
  parent: string
  isCustom?: boolean
  customId?: string
  items: ScreenerAsset[]
  count: number
  subthemeCount: number
  shortVal: number
  longVal: number
  breadthPct: number
  avgConviction: number
  avgRS: number
  shortRank: number
  longRank: number
  rankDelta: number
  isClimber: boolean
}

function metricOf(a: ScreenerAsset, key: HorizonKey): number {
  switch (key) {
    case "change24h":
      return a.change24h ?? 0
    case "pct1W":
      return a.pct1W ?? a.change24h ?? 0
    case "pct1M":
      return a.pct1M ?? 0
    case "pct3M":
      return a.pct3M ?? 0
    case "pct6M":
      return a.pct6M ?? 0
    case "pct1Y":
      return a.pct1Y ?? 0
    case "adrPercent":
      return a.adrPercent ?? 0
  }
}

function trimmedMean(nums: number[]): number {
  if (nums.length === 0) return 0
  if (nums.length <= 3) return nums.reduce((s, n) => s + n, 0) / nums.length
  const sorted = [...nums].sort((a, b) => a - b)
  const trim = Math.max(1, Math.floor(sorted.length * 0.1))
  const core = sorted.slice(trim, sorted.length - trim)
  return core.reduce((s, n) => s + n, 0) / core.length
}

const signPct = (v: number, digits = 1) => `${v >= 0 ? "+" : ""}${v.toFixed(digits)}%`

const W = 760
const H = 450
const PAD = { top: 28, right: 28, bottom: 42, left: 54 }
const INNER_W = W - PAD.left - PAD.right
const INNER_H = H - PAD.top - PAD.bottom

export function ThemeClassifier({
  assets,
  allAssets,
  customThemes,
  onAddCustomTheme,
  onRemoveCustomTheme,
  onPickAsset,
  onFilterScreener,
}: Props) {
  const hasWeekly = useMemo(() => assets.some((a) => a.pct1W !== undefined), [assets])
  const [mode, setMode] = useState<Mode>("subthemes")
  const [shortKey, setShortKey] = useState<HorizonKey>(() => (hasWeekly ? "pct1W" : "pct1M"))
  const [longKey, setLongKey] = useState<HorizonKey>("pct3M")
  const [benchmarkSym, setBenchmarkSym] = useState<"SPY" | "QQQ" | "BTC">("SPY")
  const [query, setQuery] = useState("")
  const [sortMode, setSortMode] = useState<SortMode>("short")
  const [climbersOnly, setClimbersOnly] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [addingCustom, setAddingCustom] = useState(false)
  const [customName, setCustomName] = useState("")
  const [customTickers, setCustomTickers] = useState("")

  // Benchmark reference point (SPY, QQQ, or BTC)
  const benchmark = useMemo(() => {
    const found =
      allAssets.find((a) => a.symbol.toUpperCase() === benchmarkSym) ??
      allAssets.find((a) => a.symbol === "SPY")
    if (!found) return { symbol: benchmarkSym, x: 0, y: 0 }
    return {
      symbol: found.symbol,
      x: metricOf(found, longKey),
      y: metricOf(found, shortKey),
    }
  }, [allAssets, benchmarkSym, longKey, shortKey])

  // Build clusters dynamically from assets + user's local-first custom themes
  const clusters = useMemo<ClusterNode[]>(() => {
    const map = new Map<string, { name: string; parent: string; items: ScreenerAsset[]; subs: Set<string>; isCustom?: boolean; customId?: string }>()

    for (const a of assets) {
      if (a.category === "etfs" && assets.some((x) => x.category === "stocks")) continue
      const themeName = a.theme || a.sector || "Other"
      const subName = a.subtheme || a.subsector || themeName
      const key = mode === "themes" ? themeName : `${themeName}::${subName}`
      let entry = map.get(key)
      if (!entry) {
        entry = {
          name: mode === "themes" ? themeName : subName,
          parent: themeName,
          items: [],
          subs: new Set(),
        }
        map.set(key, entry)
      }
      entry.items.push(a)
      entry.subs.add(subName)
    }

    // Merge user-defined custom themes from localStorage
    const bySym = new Map(allAssets.map((a) => [a.symbol.toUpperCase(), a]))
    for (const ct of customThemes) {
      const matched = ct.tickers.map((t) => bySym.get(t)).filter((x): x is ScreenerAsset => !!x)
      if (matched.length === 0) continue
      map.set(`custom::${ct.id}`, {
        name: ct.name,
        parent: ct.parentTheme || "Custom",
        items: matched,
        subs: new Set([ct.name]),
        isCustom: true,
        customId: ct.id,
      })
    }

    const minSize = mode === "themes" ? 2 : 2
    const raw: ClusterNode[] = []
    for (const [id, g] of map) {
      if (!g.isCustom && g.items.length < minSize) continue
      const shortVal = trimmedMean(g.items.map((a) => metricOf(a, shortKey)))
      const longVal = trimmedMean(g.items.map((a) => metricOf(a, longKey)))
      const above50 = g.items.filter((a) => a.ma50 === "up").length
      const avgConv = g.items.reduce((s, a) => s + (a.conviction ?? 0), 0) / g.items.length
      const avgRS = g.items.reduce((s, a) => s + (a.momentumRank ?? 50), 0) / g.items.length

      raw.push({
        id,
        name: g.name,
        parent: g.parent,
        isCustom: g.isCustom,
        customId: g.customId,
        items: [...g.items].sort((a, b) => metricOf(b, shortKey) - metricOf(a, shortKey)),
        count: g.items.length,
        subthemeCount: g.subs.size,
        shortVal,
        longVal,
        breadthPct: Math.round((above50 / g.items.length) * 100),
        avgConviction: Math.round(avgConv),
        avgRS: Math.round(avgRS),
        shortRank: 0,
        longRank: 0,
        rankDelta: 0,
        isClimber: false,
      })
    }

    // Rank on Short vs Long to identify "Climbers" (fast-emerging rotation themes)
    const byShort = [...raw].sort((a, b) => b.shortVal - a.shortVal)
    byShort.forEach((n, idx) => { n.shortRank = idx + 1 })
    const byLong = [...raw].sort((a, b) => b.longVal - a.longVal)
    byLong.forEach((n, idx) => { n.longRank = idx + 1 })

    const climberThreshold = Math.max(4, Math.floor(raw.length * 0.18))
    for (const n of raw) {
      n.rankDelta = n.longRank - n.shortRank
      n.isClimber = n.shortVal > benchmark.y && n.rankDelta >= climberThreshold
    }

    return raw
  }, [assets, allAssets, customThemes, mode, shortKey, longKey, benchmark.y])

  const climberCount = useMemo(() => clusters.filter((c) => c.isClimber).length, [clusters])

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = clusters
    if (climbersOnly) list = list.filter((c) => c.isClimber)
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.parent.toLowerCase().includes(q) ||
          c.items.some((a) => a.symbol.toLowerCase().includes(q)),
      )
    }
    return [...list].sort((a, b) => {
      switch (sortMode) {
        case "climbers":
          return b.rankDelta - a.rankDelta || b.shortVal - a.shortVal
        case "conviction":
          return b.avgConviction - a.avgConviction
        case "breadth":
          return b.breadthPct - a.breadthPct || b.shortVal - a.shortVal
        case "count":
          return b.count - a.count
        default:
          return b.shortVal - a.shortVal
      }
    })
  }, [clusters, climbersOnly, query, sortMode])

  // Compute robust axis domains (clamped to 2nd–98th percentile + benchmark so one meme outlier doesn't squash the plot)
  const domains = useMemo(() => {
    const xs = clusters.map((c) => c.longVal).concat(benchmark.x).sort((a, b) => a - b)
    const ys = clusters.map((c) => c.shortVal).concat(benchmark.y).sort((a, b) => a - b)
    if (xs.length < 2) return { xMin: -20, xMax: 40, yMin: -10, yMax: 20 }
    const p = (arr: number[], q: number) => arr[Math.max(0, Math.min(arr.length - 1, Math.floor(arr.length * q)))]
    let xMin = Math.min(p(xs, 0.02), benchmark.x)
    let xMax = Math.max(p(xs, 0.98), benchmark.x)
    let yMin = Math.min(p(ys, 0.02), benchmark.y)
    let yMax = Math.max(p(ys, 0.98), benchmark.y)
    const xPad = Math.max(4, (xMax - xMin) * 0.14)
    const yPad = Math.max(2, (yMax - yMin) * 0.16)
    xMin -= xPad
    xMax += xPad
    yMin -= yPad
    yMax += yPad
    return { xMin, xMax, yMin, yMax }
  }, [clusters, benchmark])

  const xScale = (v: number) => {
    const clamped = Math.max(domains.xMin, Math.min(domains.xMax, v))
    return PAD.left + ((clamped - domains.xMin) / Math.max(1e-6, domains.xMax - domains.xMin)) * INNER_W
  }
  const yScale = (v: number) => {
    const clamped = Math.max(domains.yMin, Math.min(domains.yMax, v))
    return PAD.top + INNER_H - ((clamped - domains.yMin) / Math.max(1e-6, domains.yMax - domains.yMin)) * INNER_H
  }
  const rScale = (count: number) => Math.max(4.5, Math.min(14, 3.5 + Math.sqrt(count) * 1.7))

  // Collision-aware auto-labels for top performers, biggest climbers, and active/selected node
  const labeledIds = useMemo(() => {
    const candidates = [
      ...clusters.filter((c) => c.id === selectedId || c.id === hoveredId),
      ...[...clusters].sort((a, b) => b.shortVal - a.shortVal).slice(0, 8),
      ...[...clusters].filter((c) => c.isClimber).sort((a, b) => b.rankDelta - a.rankDelta).slice(0, 5),
    ]
    const picked = new Set<string>()
    const boxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = []
    for (const c of candidates) {
      if (picked.has(c.id)) continue
      const cx = xScale(c.longVal)
      const cy = yScale(c.shortVal)
      const labelW = Math.min(140, c.name.length * 5.8 + 14)
      const placeLeft = cx > W - PAD.right - labelW - 16
      const x1 = placeLeft ? cx - labelW - 8 : cx + 8
      const x2 = x1 + labelW
      const y1 = cy - 9
      const y2 = cy + 9
      const collides = boxes.some((b) => !(x2 < b.x1 || x1 > b.x2 || y2 < b.y1 || y1 > b.y2))
      if (!collides || c.id === selectedId || c.id === hoveredId) {
        picked.add(c.id)
        boxes.push({ x1, y1, x2, y2 })
      }
    }
    return picked
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clusters, domains, selectedId, hoveredId])

  const hoveredNode = useMemo(
    () => clusters.find((c) => c.id === hoveredId) ?? null,
    [clusters, hoveredId],
  )

  const benchX = xScale(benchmark.x)
  const benchY = yScale(benchmark.y)

  const xTicks = Array.from({ length: 5 }, (_, i) => domains.xMin + ((domains.xMax - domains.xMin) * i) / 4)
  const yTicks = Array.from({ length: 5 }, (_, i) => domains.yMin + ((domains.yMax - domains.yMin) * i) / 4)

  const shortLabel = SHORT_OPTIONS.find((o) => o.key === shortKey)?.label ?? shortKey
  const longLabel = LONG_OPTIONS.find((o) => o.key === longKey)?.label ?? longKey

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault()
    if (onAddCustomTheme(customName, "Custom Themes", customTickers)) {
      setCustomName("")
      setCustomTickers("")
      setAddingCustom(false)
    }
  }

  return (
    <div className="space-y-3 animate-fadeIn">
      {/* Top Control Strip */}
      <div
        className="rounded-lg border px-3 py-2.5 flex items-center justify-between flex-wrap gap-2"
        style={{ backgroundColor: "var(--sol-base2)", borderColor: "var(--sol-base1)" }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="inline-flex items-center gap-1.5 font-bold"
            style={{ color: "var(--sol-base02)", fontSize: "12px" }}
          >
            <Layers size={14} style={{ color: "var(--sol-blue)" }} />
            Theme Classifier
          </span>

          {/* Themes / Sub-themes toggle */}
          <div
            className="inline-flex rounded-md p-0.5 border"
            style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)" }}
          >
            {(["themes", "subthemes"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m)
                  setSelectedId(null)
                }}
                className="px-2.5 py-0.5 rounded font-semibold uppercase cursor-pointer transition-colors"
                style={{
                  fontSize: "10px",
                  letterSpacing: "0.04em",
                  backgroundColor: mode === m ? "var(--sol-blue)" : "transparent",
                  color: mode === m ? "#fff" : "var(--sol-base01)",
                }}
              >
                {m === "themes" ? "Themes" : "Sub-themes"}
              </button>
            ))}
          </div>

          {/* Short (Y) & Long (X) selectors */}
          <label className="inline-flex items-center gap-1" style={{ fontSize: "11px", color: "var(--sol-base01)" }}>
            <span>Short (Y)</span>
            <select
              value={shortKey}
              onChange={(e) => setShortKey(e.target.value as HorizonKey)}
              className="rounded px-1.5 py-0.5 border cursor-pointer font-semibold"
              style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)", color: "var(--sol-base02)", fontSize: "11px" }}
            >
              {SHORT_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-1" style={{ fontSize: "11px", color: "var(--sol-base01)" }}>
            <span>Long (X)</span>
            <select
              value={longKey}
              onChange={(e) => setLongKey(e.target.value as HorizonKey)}
              className="rounded px-1.5 py-0.5 border cursor-pointer font-semibold"
              style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)", color: "var(--sol-base02)", fontSize: "11px" }}
            >
              {LONG_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-1" style={{ fontSize: "11px", color: "var(--sol-base01)" }}>
            <span>vs</span>
            <select
              value={benchmarkSym}
              onChange={(e) => setBenchmarkSym(e.target.value as "SPY" | "QQQ" | "BTC")}
              className="rounded px-1.5 py-0.5 border cursor-pointer font-semibold"
              style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)", color: "var(--sol-base02)", fontSize: "11px" }}
            >
              <option value="SPY">SPY</option>
              <option value="QQQ">QQQ</option>
              <option value="BTC">BTC</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <span className="tabular-nums" style={{ fontSize: "10px", color: "var(--sol-base01)" }}>
            {clusters.length} {mode === "themes" ? "themes" : "sub-themes"} · {benchmark.symbol}{" "}
            {signPct(benchmark.y)} ({shortLabel})
          </span>
          <button
            type="button"
            onClick={() => setAddingCustom((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold cursor-pointer"
            style={{
              fontSize: "10px",
              backgroundColor: addingCustom ? "var(--sol-blue)" : "var(--sol-base3)",
              color: addingCustom ? "#fff" : "var(--sol-base02)",
              border: "1px solid var(--sol-base1)",
            }}
            title="Create a local custom theme basket plotted live on the scatter plot"
          >
            <Plus size={11} /> Custom theme
          </button>
        </div>
      </div>

      {/* Inline Custom Theme Builder (local-first) */}
      {addingCustom && (
        <form
          onSubmit={handleAddCustom}
          className="rounded-lg border px-3 py-2.5 flex items-center gap-2 flex-wrap"
          style={{ backgroundColor: "var(--sol-base2)", borderColor: "var(--sol-blue)" }}
        >
          <input
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Theme name (e.g. Post-Quantum Basket)"
            className="px-2 py-1 rounded border text-xs flex-1 min-w-[180px]"
            style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)", color: "var(--sol-base02)" }}
            required
          />
          <input
            value={customTickers}
            onChange={(e) => setCustomTickers(e.target.value)}
            placeholder="Tickers: LAES, IONQ, RGTI, QBTS, CRWD"
            className="px-2 py-1 rounded border text-xs flex-[2] min-w-[220px]"
            style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)", color: "var(--sol-base02)" }}
            required
          />
          <button
            type="submit"
            className="px-3 py-1 rounded text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: "var(--sol-blue)", color: "#fff" }}
          >
            Add
          </button>
          <button
            type="button"
            onClick={() => setAddingCustom(false)}
            className="p-1 rounded cursor-pointer"
            style={{ color: "var(--sol-base01)" }}
          >
            <X size={14} />
          </button>
        </form>
      )}

      {/* Main Split: Scatter Plot (Left) + Ranked Expandable List (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Scatter Plot */}
        <div
          className="lg:col-span-8 rounded-lg border relative overflow-hidden"
          style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)" }}
        >
          <div className="flex items-center justify-between px-3 py-1.5 border-b" style={{ borderColor: "var(--sol-base2)", backgroundColor: "var(--sol-base2)" }}>
            <span style={{ fontSize: "10px", fontWeight: 600, color: "var(--sol-base01)" }}>
              ↑ {shortLabel} return vs → {longLabel} {longKey === "adrPercent" ? "volatility" : "return"}
            </span>
            <div className="flex items-center gap-3" style={{ fontSize: "10px", color: "var(--sol-base01)" }}>
              <span className="inline-flex items-center gap-1">
                <span style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: "#859900", display: "inline-block" }} />
                Outperforming
              </span>
              <span className="inline-flex items-center gap-1">
                <span style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: "#cb4b16", display: "inline-block" }} />
                Climber
              </span>
              <span className="inline-flex items-center gap-1">
                <span style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: "#dc322f", display: "inline-block" }} />
                Lagging
              </span>
            </div>
          </div>

          <div className="relative p-1">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-auto block select-none"
              style={{ maxHeight: 500 }}
            >
              {/* Grid lines */}
              {xTicks.map((t, i) => {
                const x = xScale(t)
                return (
                  <g key={`x-${i}`}>
                    <line x1={x} y1={PAD.top} x2={x} y2={H - PAD.bottom} stroke="rgba(147,161,161,0.22)" strokeWidth={1} />
                    <text x={x} y={H - PAD.bottom + 15} textAnchor="middle" fill="#657b83" fontSize={10}>
                      {longKey === "adrPercent" ? `${t.toFixed(1)}%` : signPct(t, 0)}
                    </text>
                  </g>
                )
              })}
              {yTicks.map((t, i) => {
                const y = yScale(t)
                return (
                  <g key={`y-${i}`}>
                    <line x1={PAD.left} y1={y} x2={W - PAD.right} y2={y} stroke="rgba(147,161,161,0.22)" strokeWidth={1} />
                    <text x={PAD.left - 8} y={y + 3} textAnchor="end" fill="#657b83" fontSize={10}>
                      {signPct(t, 0)}
                    </text>
                  </g>
                )
              })}

              {/* Quadrant hints */}
              <text x={PAD.left + 6} y={PAD.top + 12} fill="rgba(88,110,117,0.5)" fontSize={9} fontWeight={600}>
                EMERGING / ROTATING IN
              </text>
              <text x={W - PAD.right - 6} y={PAD.top + 12} textAnchor="end" fill="rgba(133,153,0,0.65)" fontSize={9} fontWeight={600}>
                LEADERS
              </text>
              <text x={PAD.left + 6} y={H - PAD.bottom - 6} fill="rgba(220,50,47,0.5)" fontSize={9} fontWeight={600}>
                LAGGARDS
              </text>
              <text x={W - PAD.right - 6} y={H - PAD.bottom - 6} textAnchor="end" fill="rgba(181,137,0,0.6)" fontSize={9} fontWeight={600}>
                EXTENDED / FADING
              </text>

              {/* Benchmark dashed crosshair */}
              <line x1={benchX} y1={PAD.top} x2={benchX} y2={H - PAD.bottom} stroke="#586e75" strokeDasharray="4 4" strokeOpacity={0.55} />
              <line x1={PAD.left} y1={benchY} x2={W - PAD.right} y2={benchY} stroke="#586e75" strokeDasharray="4 4" strokeOpacity={0.55} />

              {/* Bubbles */}
              {clusters.map((c) => {
                const cx = xScale(c.longVal)
                const cy = yScale(c.shortVal)
                const r = rScale(c.count)
                const isSelected = c.id === selectedId
                const isHovered = c.id === hoveredId
                const beatsBench = c.shortVal >= benchmark.y
                const fill = c.isCustom
                  ? "#6c71c4"
                  : c.isClimber
                    ? "#cb4b16"
                    : beatsBench
                      ? "#859900"
                      : "#dc322f"
                const dimmed = selectedId !== null && !isSelected && !isHovered

                return (
                  <g
                    key={c.id}
                    style={{ cursor: "pointer" }}
                    onMouseEnter={() => setHoveredId(c.id)}
                    onMouseLeave={() => setHoveredId((prev) => (prev === c.id ? null : prev))}
                    onClick={() => setSelectedId((prev) => (prev === c.id ? null : c.id))}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected || isHovered ? r + 2.5 : r}
                      fill={fill}
                      fillOpacity={dimmed ? 0.25 : isSelected || isHovered ? 0.95 : 0.72}
                      stroke={isSelected || isHovered ? "#073642" : "#fdf6e3"}
                      strokeWidth={isSelected || isHovered ? 2 : 1}
                    />
                  </g>
                )
              })}

              {/* Benchmark Diamond */}
              <g transform={`translate(${benchX}, ${benchY})`}>
                <polygon points="0,-7 7,0 0,7 -7,0" fill="#fdf6e3" stroke="#073642" strokeWidth={2} />
                <text x={11} y={3.5} fill="#073642" fontSize={10} fontWeight={700}>
                  {benchmark.symbol}
                </text>
              </g>

              {/* Non-overlapping Outlier & Climber Labels */}
              {clusters
                .filter((c) => labeledIds.has(c.id))
                .map((c) => {
                  const cx = xScale(c.longVal)
                  const cy = yScale(c.shortVal)
                  const r = rScale(c.count)
                  const placeLeft = cx > W - PAD.right - 135
                  const isActive = c.id === selectedId || c.id === hoveredId
                  const text = c.name.length > 26 ? `${c.name.slice(0, 25)}…` : c.name
                  return (
                    <text
                      key={`lbl-${c.id}`}
                      x={placeLeft ? cx - r - 5 : cx + r + 5}
                      y={cy + 3}
                      textAnchor={placeLeft ? "end" : "start"}
                      fill={isActive ? "#002b36" : c.isClimber ? "#cb4b16" : "#073642"}
                      fontSize={isActive ? 11 : 10}
                      fontWeight={isActive || c.isClimber ? 700 : 600}
                      style={{ pointerEvents: "none" }}
                    >
                      {c.isClimber ? `▲ ${text}` : text}
                    </text>
                  )
                })}

              {/* Axis captions */}
              <text x={W / 2} y={H - 8} textAnchor="middle" fill="#586e75" fontSize={10} fontWeight={600}>
                {longLabel} {longKey === "adrPercent" ? "ADR %" : "Return %"} →
              </text>
            </svg>

            {/* Floating Hover Tooltip */}
            {hoveredNode && (
              <div
                className="pointer-events-none absolute top-3 right-3 rounded-lg border px-3 py-2 shadow-md max-w-[240px]"
                style={{
                  backgroundColor: "var(--sol-base3)",
                  borderColor: "var(--sol-base1)",
                  fontSize: "11px",
                }}
              >
                <div className="font-bold flex items-center justify-between gap-2" style={{ color: "var(--sol-base02)" }}>
                  <span className="truncate">{hoveredNode.name}</span>
                  {hoveredNode.isClimber && (
                    <span className="px-1 rounded text-[9px] font-bold" style={{ backgroundColor: "rgba(203,75,22,0.14)", color: "var(--sol-orange)" }}>
                      ↑{hoveredNode.rankDelta}
                    </span>
                  )}
                </div>
                {mode === "subthemes" && (
                  <div style={{ fontSize: "10px", color: "var(--sol-base1)" }}>{hoveredNode.parent}</div>
                )}
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 mt-1.5 tabular-nums" style={{ fontSize: "10px" }}>
                  <span style={{ color: "var(--sol-base01)" }}>{shortLabel}:</span>
                  <strong style={{ color: hoveredNode.shortVal >= 0 ? "var(--sol-green)" : "var(--sol-red)" }}>
                    {signPct(hoveredNode.shortVal)}
                  </strong>
                  <span style={{ color: "var(--sol-base01)" }}>{longLabel}:</span>
                  <strong style={{ color: "var(--sol-base02)" }}>
                    {longKey === "adrPercent" ? `${hoveredNode.longVal.toFixed(1)}%` : signPct(hoveredNode.longVal)}
                  </strong>
                  <span style={{ color: "var(--sol-base01)" }}>Breadth (&gt;50MA):</span>
                  <strong style={{ color: "var(--sol-base02)" }}>{hoveredNode.breadthPct}%</strong>
                  <span style={{ color: "var(--sol-base01)" }}>Avg Conv / Count:</span>
                  <strong style={{ color: "var(--sol-base02)" }}>
                    {hoveredNode.avgConviction} · {hoveredNode.count}
                  </strong>
                </div>
                <div className="mt-1.5 pt-1 border-t truncate" style={{ borderColor: "var(--sol-base2)", fontSize: "10px", color: "var(--sol-blue)" }}>
                  {hoveredNode.items.slice(0, 5).map((a) => a.symbol).join(" · ")}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Ranked Expandable Sidebar */}
        <div
          className="lg:col-span-4 rounded-lg border flex flex-col overflow-hidden"
          style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)", maxHeight: 540 }}
        >
          <div className="p-2.5 border-b space-y-2" style={{ backgroundColor: "var(--sol-base2)", borderColor: "var(--sol-base1)" }}>
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: "var(--sol-base01)" }} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${mode === "themes" ? "themes" : "sub-themes"} or tickers...`}
                className="w-full pl-7 pr-2 py-1 rounded border text-xs"
                style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)", color: "var(--sol-base02)" }}
              />
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="rounded px-1.5 py-0.5 border text-[11px] font-medium cursor-pointer"
                style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)", color: "var(--sol-base02)" }}
              >
                <option value="short">Sort: {shortLabel} return</option>
                <option value="climbers">Sort: Biggest climbers</option>
                <option value="conviction">Sort: Avg conviction</option>
                <option value="breadth">Sort: Breadth (&gt;50 SMA)</option>
                <option value="count">Sort: Constituents</option>
              </select>

              <button
                type="button"
                onClick={() => setClimbersOnly((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: climbersOnly ? "var(--sol-orange)" : "var(--sol-base3)",
                  color: climbersOnly ? "#fff" : "var(--sol-orange)",
                  border: "1px solid rgba(203,75,22,0.4)",
                }}
                title="Show themes whose short-term rank surged vs long-term rank"
              >
                <TrendingUp size={10} /> Climbers ({climberCount})
              </button>
            </div>
          </div>

          <div className="overflow-y-auto divide-y flex-1" style={{ borderColor: "var(--sol-base2)" }}>
            {filteredList.length === 0 && (
              <div className="p-6 text-center" style={{ fontSize: "12px", color: "var(--sol-base01)" }}>
                No matching {mode === "themes" ? "themes" : "sub-themes"}.
              </div>
            )}
            {filteredList.map((c, idx) => {
              const expanded = selectedId === c.id
              const beats = c.shortVal >= benchmark.y
              return (
                <div
                  key={c.id}
                  style={{
                    backgroundColor: expanded ? "rgba(38,139,210,0.06)" : "transparent",
                    borderLeft: `3px solid ${c.isCustom ? "var(--sol-violet)" : c.isClimber ? "var(--sol-orange)" : beats ? "var(--sol-green)" : "var(--sol-red)"}`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(expanded ? null : c.id)}
                    onMouseEnter={() => setHoveredId(c.id)}
                    onMouseLeave={() => setHoveredId((prev) => (prev === c.id ? null : prev))}
                    className="w-full text-left px-2.5 py-2 cursor-pointer flex items-center gap-2 transition-colors hover:bg-black/[0.02]"
                  >
                    <span style={{ color: "var(--sol-base1)", width: 14, flexShrink: 0 }}>
                      {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </span>
                    <span className="tabular-nums font-medium" style={{ fontSize: "10px", color: "var(--sol-base1)", width: 18 }}>
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold truncate" style={{ fontSize: "11px", color: "var(--sol-base02)" }}>
                          {c.name}
                        </span>
                        {c.isClimber && (
                          <span
                            className="px-1 rounded font-bold shrink-0"
                            style={{ fontSize: "8px", backgroundColor: "rgba(203,75,22,0.14)", color: "var(--sol-orange)" }}
                            title={`Climbed ${c.rankDelta} ranks on ${shortLabel} vs ${longLabel}`}
                          >
                            ↑{c.rankDelta}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5" style={{ fontSize: "9px", color: "var(--sol-base1)" }}>
                        {mode === "subthemes" ? (
                          <span className="truncate">{c.parent}</span>
                        ) : (
                          <span>{c.subthemeCount} sub-themes</span>
                        )}
                        <span>· {c.count} stocks</span>
                        {/* Breadth bar */}
                        <span
                          className="inline-block rounded-full overflow-hidden"
                          style={{ width: 28, height: 4, backgroundColor: "var(--sol-base2)" }}
                          title={`${c.breadthPct}% above 50 SMA`}
                        >
                          <span
                            className="block h-full"
                            style={{
                              width: `${c.breadthPct}%`,
                              backgroundColor: c.breadthPct >= 60 ? "var(--sol-green)" : c.breadthPct >= 40 ? "var(--sol-yellow)" : "var(--sol-red)",
                            }}
                          />
                        </span>
                      </div>
                    </div>
                    <span
                      className="font-bold tabular-nums shrink-0"
                      style={{
                        fontSize: "11px",
                        color: c.shortVal >= 0 ? "var(--sol-green)" : "var(--sol-red)",
                      }}
                    >
                      {signPct(c.shortVal)}
                    </span>
                  </button>

                  {/* Expanded constituent drawer */}
                  {expanded && (
                    <div className="px-3 pb-2.5 pt-1 border-t" style={{ borderColor: "var(--sol-base2)" }}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span style={{ fontSize: "10px", color: "var(--sol-base01)" }}>
                          Avg Conv <strong>{c.avgConviction}</strong> · Breadth <strong>{c.breadthPct}%</strong>
                        </span>
                        <div className="flex items-center gap-1.5">
                          {c.isCustom && c.customId && (
                            <button
                              type="button"
                              onClick={() => {
                                onRemoveCustomTheme(c.customId!)
                                setSelectedId(null)
                              }}
                              className="p-1 rounded cursor-pointer"
                              style={{ color: "var(--sol-red)" }}
                              title="Delete custom theme"
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              c.isCustom
                                ? onFilterScreener({ customTickers: c.items.map((x) => x.symbol) })
                                : mode === "themes"
                                  ? onFilterScreener({ theme: c.name })
                                  : onFilterScreener({ subtheme: c.name })
                            }
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-semibold cursor-pointer"
                            style={{
                              fontSize: "10px",
                              backgroundColor: "var(--sol-blue)",
                              color: "#fff",
                            }}
                          >
                            Screener <ArrowUpRight size={10} />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-0.5 max-h-[210px] overflow-y-auto">
                        {c.items.map((a) => {
                          const sv = metricOf(a, shortKey)
                          const lv = metricOf(a, longKey)
                          return (
                            <button
                              key={`${a.category}-${a.symbol}`}
                              type="button"
                              onClick={() => onPickAsset(a)}
                              className="w-full flex items-center justify-between px-1.5 py-1 rounded text-left cursor-pointer hover:bg-black/[0.04]"
                              style={{ fontSize: "10px" }}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="font-bold"
                                  style={{
                                    fontFamily: "ui-monospace, SFMono-Regular, monospace",
                                    color: "var(--sol-base02)",
                                    width: 48,
                                    flexShrink: 0,
                                  }}
                                >
                                  {a.symbol}
                                </span>
                                <span className="truncate" style={{ color: "var(--sol-base01)" }}>
                                  {a.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 tabular-nums shrink-0">
                                <span style={{ color: sv >= 0 ? "var(--sol-green)" : "var(--sol-red)", fontWeight: 600 }}>
                                  {signPct(sv)}
                                </span>
                                <span style={{ color: "var(--sol-base1)" }}>
                                  {longKey === "adrPercent" ? `${lv.toFixed(1)}%` : signPct(lv, 0)}
                                </span>
                                {a.conviction !== undefined && a.conviction > 0 && (
                                  <span
                                    className="px-1 rounded font-bold"
                                    style={{
                                      fontSize: "9px",
                                      color: a.conviction >= 75 ? "var(--sol-green)" : "var(--sol-blue)",
                                      backgroundColor: "var(--sol-base2)",
                                    }}
                                  >
                                    {a.conviction}
                                  </span>
                                )}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
