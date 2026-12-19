import { useMemo } from "react"
import type { MarketRegime, Pick, ScreenerAsset } from "../types"
import { TrendingUp, TrendingDown, Flame, ShieldAlert } from "lucide-react"

interface Props {
  picks: Pick[]
  assets: ScreenerAsset[]
  market: MarketRegime
  onPick: (asset: ScreenerAsset) => void
}

const PICK_TITLE =
  "Blended pick score — 55% conviction + 15% dated catalyst + 15% unusual options + 10% earnings calendar + 5% tracked-account intel. High conviction alone can surface a card; confirmations lift it."

const ISO_DATE = /\b(\d{4})-(\d{2})-(\d{2})\b/

// "Why" line: pick the single most explanatory signal for display under the
// score. Order matters — coil > actionable > loaded-spring > quiet-coil >
// accelerating > breakout > momentum-leader > all-ma-up.
function why(asset: ScreenerAsset): string {
  const tags = asset.tags ?? []
  if (tags.includes("coil")) return "Full COIL setup"
  if (tags.includes("intel-consensus")) return `Flagged by ${asset.mentionedBy?.length ?? 2} tracked accounts`
  if (tags.includes("loaded-spring")) return "Loaded spring — coiled, hasn't run"
  if (tags.includes("quiet-coil")) return "Quiet coil — ADR contracting at highs"
  if (tags.includes("accelerating")) return "Accelerating momentum"
  if (tags.includes("breakout")) return "Breaking out"
  if (tags.includes("momentum-leader")) return "Top 5% momentum"
  if (tags.includes("all-ma-up")) return "Full MA alignment"
  if ((asset.conviction ?? 0) >= 70) return "High conviction"
  return "Setup"
}

// Compact "2026-12-15" → "Dec 15" and drop "(in 53d)" so reasons stay on one
// or two lines inside a narrow card.
function formatReason(text: string): string {
  return text
    .replace(ISO_DATE, (_m, y: string, mo: string, d: string) =>
      new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d))).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }),
    )
    .replace(/\s*\(in \d+d\)$/, "")
}

function reasonFor(asset: ScreenerAsset, pick: Pick): string {
  if (pick.catalyst) return formatReason(pick.catalyst.label)
  if (pick.options) {
    const p = pick.options
    return `Unusual options $${(p.premium / 1e6).toFixed(1)}M · ${p.notability}× · ${p.tilt}`
  }
  if (pick.calendar?.daysAway !== undefined && pick.calendar.daysAway >= 0 && pick.calendar.daysAway <= 21) {
    return pick.calendar.daysAway === 0 ? "Earnings today" : `Earnings in ${pick.calendar.daysAway}d`
  }
  return why(asset)
}

export function PickCards({ picks, assets, market, onPick }: Props) {
  const byKey = useMemo(() => new Map(assets.map((a) => [`${a.category}:${a.symbol}`, a])), [assets])
  const rows = useMemo(
    () =>
      picks
        .map((pick) => ({ pick, asset: byKey.get(`${pick.category}:${pick.symbol}`) }))
        .filter((r): r is { pick: Pick; asset: ScreenerAsset } => !!r.asset),
    [picks, byKey],
  )

  if (rows.length === 0) return null

  const riskOn = (market.spyRegime ?? "risk-on") === "risk-on"

  return (
    <div className="mb-3">
      <div
        className="flex items-center gap-1.5 mb-2"
        style={{ fontSize: "10px", fontWeight: 600, color: "var(--sol-base01)", textTransform: "uppercase", letterSpacing: "0.04em" }}
      >
        <Flame size={11} style={{ color: "var(--sol-orange)" }} />
        <span title={PICK_TITLE}>Top picks</span>
        <span
          style={{ textTransform: "none", letterSpacing: 0, fontWeight: 500, color: "var(--sol-base1)" }}
          title={PICK_TITLE}
        >
          blended conviction + catalyst + options + calendar
        </span>
        {!riskOn && (
          <span
            className="inline-flex items-center gap-1 ml-1 px-1.5 py-0 rounded-full font-semibold"
            style={{ fontSize: "9px", textTransform: "none", letterSpacing: 0, backgroundColor: "rgba(220,50,47,0.10)", color: "var(--sol-red)" }}
            title="SPY is below its 140-day EMA. Picks are throttled to uptrending, lower-risk names — exposure dial, not entry filter."
          >
            <ShieldAlert size={9} /> Risk-Off — throttled
          </span>
        )}
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
        {rows.map(({ pick, asset }) => {
          const color =
            pick.score >= 80 ? "var(--sol-green)" :
            pick.score >= 65 ? "var(--sol-blue)" :
            "var(--sol-yellow)"
          const isCoil = asset.tags?.includes("coil")
          const change = asset.change24h ?? 0
          const b = pick.breakdown
          const metrics: Array<[string, string, number]> = [
            ["Conv", "Conviction", b.conviction],
            ["Cat", "Catalyst", b.catalyst],
            ["Opt", "Options", b.options],
            ["Cal", "Calendar", b.calendar],
          ]
          if (b.intel > 50) metrics.push(["Int", "Intel", b.intel])
          const showMention = asset.mentionedBy && asset.mentionedBy.length > 0 && !asset.tags?.includes("intel-consensus")
          return (
            <button
              key={`${pick.category}-${pick.symbol}`}
              onClick={() => onPick(asset)}
              className="text-left rounded-lg border px-3.5 py-3 transition-all cursor-pointer hover:-translate-y-0.5 flex flex-col"
              style={{
                backgroundColor: "var(--sol-base2)",
                borderColor: isCoil ? "rgba(133,153,0,0.35)" : "var(--sol-base1)",
                boxShadow: isCoil ? "0 1px 4px rgba(133,153,0,0.12)" : "none",
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="font-bold truncate"
                    style={{ color: "var(--sol-base02)", fontSize: "13px", fontFamily: "ui-monospace, SFMono-Regular, monospace" }}
                  >
                    {asset.symbol}
                  </span>
                  {asset.tokenSymbol && (
                    <span
                      className="px-1 rounded font-medium shrink-0"
                      style={{ backgroundColor: "rgba(108,113,196,0.12)", color: "var(--sol-violet)", fontSize: "8px" }}
                    >
                      {asset.tokenSymbol}
                    </span>
                  )}
                </div>
                <span
                  className="inline-flex items-center justify-center rounded tabular-nums font-bold shrink-0"
                  title={`Pick ${pick.score}/100 — ${PICK_TITLE} Breakdown: conviction ${b.conviction}, catalyst ${b.catalyst}, options ${b.options}, calendar ${b.calendar}, intel ${b.intel}.`}
                  style={{
                    minWidth: 28,
                    height: 18,
                    fontSize: "10px",
                    color,
                    backgroundColor: "var(--sol-base3)",
                    border: `1px solid ${color}`,
                  }}
                >
                  {pick.score}
                </span>
              </div>

              <div className="flex items-baseline gap-2 mt-1.5">
                <span className="font-bold tabular-nums" style={{ color: "var(--sol-base02)", fontSize: "13px" }}>
                  {asset.price?.toFixed(2) ?? "—"}
                </span>
                <span
                  className="inline-flex items-center gap-0.5 font-medium tabular-nums"
                  style={{ fontSize: "10px", color: change >= 0 ? "var(--sol-green)" : "var(--sol-red)" }}
                >
                  {change >= 0 ? <TrendingUp size={9} /> : <TrendingDown size={9} />}
                  {change >= 0 ? "+" : ""}{change.toFixed(1)}%
                </span>
              </div>

              <div className="mt-2 flex flex-col gap-1.5" style={{ paddingLeft: 9, borderLeft: "2px solid rgba(147,161,161,0.35)" }}>
                <div
                  className="line-clamp-2"
                  style={{ fontSize: "10px", lineHeight: 1.35, color: "var(--sol-base01)" }}
                  title={pick.catalyst ? pick.catalyst.label : undefined}
                >
                  {reasonFor(asset, pick)}
                  {showMention && (
                    <span style={{ color: "var(--sol-magenta)" }} title={asset.mentionedBy!.map((x) => `@${x}`).join(", ")}>
                      {" "}· @{asset.mentionedBy![0]}
                    </span>
                  )}
                </div>
                <div
                  style={{ display: "grid", gridTemplateColumns: `repeat(${metrics.length}, minmax(0, 1fr))`, columnGap: 6 }}
                  title={`Conviction ${b.conviction} · Catalyst ${b.catalyst} · Options ${b.options} · Calendar ${b.calendar} · Intel ${b.intel}`}
                >
                  {metrics.map(([short, full, value]) => (
                    <div key={short} title={`${full} ${value}/100`}>
                      <div
                        style={{
                          fontSize: 7.5,
                          textTransform: "uppercase",
                          letterSpacing: "0.03em",
                          color: "var(--sol-base1)",
                          lineHeight: 1.2,
                        }}
                      >
                        {short}
                      </div>
                      <div
                        className="tabular-nums"
                        style={{
                          fontSize: 10.5,
                          fontWeight: value >= 70 ? 700 : 500,
                          color: value >= 70 ? "var(--sol-base01)" : "var(--sol-base1)",
                          lineHeight: 1.15,
                        }}
                      >
                        {value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className="mt-auto flex items-center justify-between gap-2"
                style={{ marginTop: "auto", paddingTop: 8, borderTop: "1px solid rgba(147,161,161,0.25)" }}
              >
                <span className="truncate" style={{ fontSize: "9px", color: "var(--sol-base1)" }}>
                  {asset.sector}
                </span>
                <span className="shrink-0 whitespace-nowrap tabular-nums" style={{ fontSize: "9px", color: "var(--sol-base1)" }}>
                  RS {asset.momentumRank ?? "—"}{(asset.rsi ?? 0) > 0 ? ` · RSI ${Math.round(asset.rsi!)}` : ""}
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
