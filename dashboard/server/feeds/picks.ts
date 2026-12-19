// Blended pick score for the hero card strip. Conviction is the backbone;
// measured confirmations — a dated catalyst, unusual options flow, the
// scheduled-event calendar, tracked-account chatter — lift it. The breakdown
// travels with each pick so cards explain themselves instead of hiding a
// black-box number.
import type {
  CatalystReport,
  FlowEntry,
  IntelTweet,
  MarketRegime,
  OptionsFlow,
  Pick,
  PickBreakdown,
  ScreenerAsset,
} from "../types.js"
import { buildCatalystReport, catalystEventScore, earningsEvent, MAX_CATALYST_SCORE } from "./catalysts.js"
import { mapLimit } from "./http.js"

// Weights sum to 1.
export const PICK_WEIGHTS = {
  conviction: 0.55,
  catalyst: 0.15,
  options: 0.15,
  calendar: 0.1,
  intel: 0.05,
} as const

const NEUTRAL = 50
export const MIN_PICK_SCORE = 62
const MAX_CANDIDATES = 16
const CATALYST_CONCURRENCY = 3

export function catalystComponent(report?: CatalystReport | null): number {
  if (!report) return NEUTRAL
  const probable = report.probable
  if (!probable) return 25 // dated sources were checked; nothing found
  return Math.max(0, Math.min(100, Math.round((catalystEventScore(probable) / MAX_CATALYST_SCORE) * 100)))
}

export function optionsComponent(flow?: OptionsFlow | null): number {
  if (!flow) return NEUTRAL
  const notability = Math.min(1, Math.log10(1 + Math.max(0, flow.maxNotability)) / 2.5)
  if (flow.tilt === "bullish") return Math.round(65 + 35 * notability)
  if (flow.tilt === "balanced") return Math.round(45 + 25 * notability)
  return Math.round(15 + 25 * notability)
}

export function calendarComponent(earnings?: { daysAway?: number } | null): number {
  if (!earnings || earnings.daysAway === undefined) return NEUTRAL
  const d = earnings.daysAway
  if (d < 0) return d >= -5 ? 65 : NEUTRAL // just reported — post-event drift window
  if (d <= 1) return 40 // binary print too close to size
  if (d <= 7) return 85 // pre-event drift window
  if (d <= 14) return 75
  if (d <= 21) return 60
  if (d <= 45) return 45
  return 30
}

export function intelComponent(asset: ScreenerAsset): number {
  const n = asset.mentionedBy?.length ?? 0
  return n >= 2 ? 100 : n === 1 ? 65 : NEUTRAL
}

export function blendPick(
  asset: ScreenerAsset,
  report: CatalystReport | null | undefined,
  flow: FlowEntry | undefined,
  earnings: { label: string; date?: string; daysAway?: number } | null | undefined,
): Pick {
  const breakdown: PickBreakdown = {
    conviction: asset.conviction ?? 0,
    catalyst: catalystComponent(report),
    options: optionsComponent(flow?.flow),
    calendar: calendarComponent(earnings),
    intel: intelComponent(asset),
  }
  const score = Math.round(
    breakdown.conviction * PICK_WEIGHTS.conviction +
      breakdown.catalyst * PICK_WEIGHTS.catalyst +
      breakdown.options * PICK_WEIGHTS.options +
      breakdown.calendar * PICK_WEIGHTS.calendar +
      breakdown.intel * PICK_WEIGHTS.intel,
  )
  const probable = report?.probable
  return {
    symbol: asset.symbol,
    category: asset.category,
    score,
    breakdown,
    catalyst: probable
      ? { kind: probable.kind, label: probable.label, confidence: probable.confidence, daysAway: probable.daysAway }
      : undefined,
    options: flow
      ? { premium: flow.flow.unusualPremium, notability: flow.flow.maxNotability, tilt: flow.flow.tilt }
      : undefined,
    calendar: earnings ? { label: earnings.label, date: earnings.date, daysAway: earnings.daysAway } : undefined,
    intel: asset.mentionedBy?.length ? asset.mentionedBy : undefined,
  }
}

const keyOf = (a: { category: string; symbol: string }) => `${a.category}:${a.symbol.toUpperCase()}`

function pickCandidates(assets: ScreenerAsset[], flow: FlowEntry[], market: MarketRegime): ScreenerAsset[] {
  const riskOn = (market.spyRegime ?? "risk-on") === "risk-on"
  const eligible = (a: ScreenerAsset) =>
    a.category !== "etfs" &&
    a.subsector !== "Unclassified" &&
    (a.conviction ?? 0) > 0 &&
    (a.riskScore ?? 100) <= (riskOn ? 60 : 50) &&
    (riskOn ? a.trendState !== "downtrend" : a.trendState === "uptrend")

  const byKey = new Map(assets.map((a) => [keyOf(a), a]))
  const picked = new Map<string, ScreenerAsset>()
  const add = (a?: ScreenerAsset) => {
    if (!a || !eligible(a) || picked.has(keyOf(a)) || picked.size >= MAX_CANDIDATES) return
    picked.set(keyOf(a), a)
  }

  // Anything with unusual options or a full COIL/intel signal must be
  // considered; the highest-conviction names fill the rest of the shortlist.
  for (const f of flow) add(byKey.get(keyOf(f)))
  const ranked = [...assets].sort((x, y) => (y.conviction ?? 0) - (x.conviction ?? 0))
  for (const a of ranked) {
    if ((a.tags ?? []).includes("coil") || (a.tags ?? []).includes("intel-consensus")) add(a)
  }
  for (const a of ranked) add(a)
  return [...picked.values()]
}

export async function buildPicks(opts: {
  assets: ScreenerAsset[]
  flow: FlowEntry[]
  market: MarketRegime
  intel: IntelTweet[]
  trending: Set<string>
}): Promise<Pick[]> {
  const { assets, flow, market, intel, trending } = opts
  if (assets.length === 0) return []

  const flowByKey = new Map(flow.map((f) => [keyOf(f), f]))
  const candidates = pickCandidates(assets, flow, market)
  if (candidates.length === 0) return []

  const reports = new Map<string, CatalystReport | null>()
  const earningsByKey = new Map<string, { label: string; date?: string; daysAway?: number }>()
  await mapLimit(candidates, CATALYST_CONCURRENCY, async (a) => {
    const key = keyOf(a)
    const flowEntry = flowByKey.get(key)
    const report =
      flowEntry?.catalyst ??
      (await buildCatalystReport(a.symbol, {
        category: a.category,
        name: a.name,
        sector: a.sector,
        subsector: a.subsector,
        intel,
        toSymbol: a.underlyingSymbol || a.symbol,
        trending: trending.has(a.symbol.toUpperCase()),
        flowPremium: flowEntry?.flow.unusualPremium ?? 0,
      }).catch(() => null))
    reports.set(key, report ?? null)
    const earnings = await earningsEvent(a.underlyingSymbol || a.symbol).catch(() => null)
    if (earnings) earningsByKey.set(key, earnings)
  })

  const picks = candidates.map((a) => {
    const key = keyOf(a)
    return blendPick(a, reports.get(key), flowByKey.get(key), earningsByKey.get(key))
  })
  const riskOn = (market.spyRegime ?? "risk-on") === "risk-on"
  return picks
    .filter((p) => p.score >= MIN_PICK_SCORE)
    .sort((a, b) => b.score - a.score || b.breakdown.conviction - a.breakdown.conviction)
    .slice(0, riskOn ? 6 : 4)
}
