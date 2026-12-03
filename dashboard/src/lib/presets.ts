import type { ScreenerAsset } from "../types"

export interface Preset {
  id: string
  label: string
  title: string
  test: (asset: ScreenerAsset) => boolean
}

export const PRESETS: Preset[] = [
  {
    id: "actionable",
    label: "Actionable",
    title: "Conviction ≥ 70 and risk ≤ 55 — regime-aware top trades",
    test: (a) => (a.conviction ?? 0) >= 70 && (a.riskScore ?? 100) <= 55,
  },
  {
    id: "quality-setup",
    label: "Quality setup",
    title:
      "Gated funnel: uptrend + MA50 up, risk ≤ 55, not extended, RSI < 70, within 5% of the 3M high, tight base < 4 ADR units — then sort by COIL",
    test: (a) =>
      a.category !== "etfs" &&
      a.trendState !== "downtrend" &&
      a.ma50 === "up" &&
      (a.riskScore ?? 100) <= 55 &&
      !(a.tags?.includes("extended-up") ?? false) &&
      (a.rsi ?? 0) < 70 &&
      a.distToHighPct !== undefined &&
      a.distToHighPct >= -5 &&
      a.coilTightness !== undefined &&
      a.coilTightness < 4,
  },
  {
    id: "intel",
    label: "Intel picks",
    title: "Mentioned by a tracked X account in the last 14 days (2+ accounts ranks first)",
    test: (a) => (a.mentionedBy?.length ?? 0) > 0,
  },
  {
    id: "unusual-options",
    label: "Unusual options",
    title: "Fresh out-of-the-money option positioning large versus the name's own chain",
    test: (a) => a.tags?.includes("unusual-options") ?? false,
  },
  {
    id: "coil",
    label: "COIL setups",
    title: "Full COIL setup: trigger + tight base + momentum leadership",
    test: (a) => a.tags?.includes("coil") ?? false,
  },
  {
    id: "loaded-spring",
    label: "Loaded spring",
    title: "Tight base near 3M high, MA10 up, hasn't broken out yet",
    test: (a) => a.tags?.includes("loaded-spring") ?? false,
  },
  {
    id: "accelerating",
    label: "Accelerating",
    title: "1M return beating the 3M pace — momentum speeding up",
    test: (a) => a.tags?.includes("accelerating") ?? false,
  },
  {
    id: "quiet-coil",
    label: "Quiet coil",
    title: "Low ADR + near 3M high — volatility contraction before breakout",
    test: (a) => a.tags?.includes("quiet-coil") ?? false,
  },
  {
    id: "regime-aligned",
    label: "Regime-aligned",
    title: "Trend matches the SPY risk-on/off exposure dial",
    test: (a) => a.tags?.includes("regime-aligned") ?? false,
  },
  {
    id: "risk-off-defensive",
    label: "Risk-off defensive",
    title:
      "For SPY below its 140EMA: uptrend, MA50 up, risk < 45, tight < 3.5 ADR units, within 3% of the 3M high",
    test: (a) =>
      a.category !== "etfs" &&
      a.trendState === "uptrend" &&
      a.ma50 === "up" &&
      (a.riskScore ?? 100) < 45 &&
      a.coilTightness !== undefined &&
      a.coilTightness < 3.5 &&
      a.distToHighPct !== undefined &&
      a.distToHighPct >= -3,
  },
  {
    id: "reversal-watch",
    label: "Reversal watch",
    title: "Weak momentum but MA10 turning up off oversold RSI",
    test: (a) => a.tags?.includes("reversal-watch") ?? false,
  },
  {
    id: "extended-up",
    label: "Extended up",
    title: "Price stretched ≥ 2.5 ATR above the 50 SMA — short-term overbought",
    test: (a) => a.tags?.includes("extended-up") ?? false,
  },
  {
    id: "extended-down",
    label: "Extended down",
    title: "Price stretched ≥ 2.5 ATR below the 50 SMA — short-term oversold",
    test: (a) => a.tags?.includes("extended-down") ?? false,
  },
  {
    id: "rsi-oversold",
    label: "RSI oversold",
    title: "RSI ≤ 30",
    test: (a) => a.tags?.includes("rsi-oversold") ?? false,
  },
  {
    id: "analyst-strong-buy",
    label: "Strong Buy",
    title: "Stocks with Finnhub strong-buy analyst consensus",
    test: (a) => a.analystRating?.consensus === "strong buy",
  },
  {
    id: "analyst-buy",
    label: "Analyst Buy+",
    title: "Stocks with Finnhub buy or strong-buy analyst consensus",
    test: (a) => a.analystRating?.consensus === "buy" || a.analystRating?.consensus === "strong buy",
  },
  {
    id: "trending",
    label: "Trending",
    title: "Stocks trending on Yahoo Finance and ApeWisdom",
    test: (a) => a.tags?.includes("trending") ?? false,
  },
  {
    id: "all-ma-up",
    label: "All MA up",
    title: "All 10/20/50/200 SMAs aligned bullish",
    test: (a) => a.tags?.includes("all-ma-up") ?? false,
  },
  {
    id: "momentum-leader",
    label: "Momentum leaders",
    title: "Blended 1M/3M/6M/1Y RS ≥ 95",
    test: (a) => a.tags?.includes("momentum-leader") ?? false,
  },
  {
    id: "top-setup",
    label: "Top setups",
    title: "Setup score 80+",
    test: (a) => (a.setupScore ?? 0) >= 80,
  },
  {
    id: "tight-base",
    label: "Tight base",
    title: "Consolidation / tight range",
    test: (a) => a.tags?.includes("tight-base") ?? false,
  },
  {
    id: "breakout",
    label: "Breakouts",
    title: "Strong momentum + MA aligned",
    test: (a) => a.tags?.includes("breakout") ?? false,
  },
]
