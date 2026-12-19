export type AssetCategory = "stocks" | "crypto" | "etfs" | "commodities"

export type TrendState = "uptrend" | "downtrend" | "transition" | "chop"

export interface ScreenerAsset {
  symbol: string
  name: string
  category: AssetCategory
  industry: string
  sector: string
  subsector?: string
  theme?: string
  subtheme?: string
  themes?: string[]
  avgVolume: string
  tightness: string
  adrPercent: number
  ma10: "up" | "down"
  ma20: "up" | "down"
  ma50: "up" | "down"
  ma200: "up" | "down"
  pct1W?: number
  pct1M: number
  pct3M: number
  pct6M: number
  pct1Y: number
  price?: number
  change24h?: number
  underlyingSymbol?: string
  tokenSymbol?: string
  venue?: string
  chartSymbol?: string
  momentumRank?: number
  categoryRank?: number
  sectorRank?: number
  setupScore?: number
  riskScore?: number
  coilScore?: number
  coilTightness?: number
  distToHighPct?: number
  atrExtension?: number
  trendState?: TrendState
  rsi?: number
  conviction?: number
  mentionedBy?: string[]
  tags?: string[]
  analystRating?: {
    consensus: "strong buy" | "buy" | "hold" | "sell" | "strong sell"
    score: number
    strongBuy: number
    buy: number
    hold: number
    sell: number
    strongSell: number
    total: number
  }
}

export interface MarketRegime {
  spy200SMA: "above" | "below"
  spy50SMA: "above" | "below"
  spy20SMA: "above" | "below"
  spy10SMA: "above" | "below"
  naaim: number | null
  naaimDate: string | null
  btc200SMA?: "above" | "below"
  btc50SMA?: "above" | "below"
  gold200SMA?: "above" | "below"
  spyRegime?: "risk-on" | "risk-off"
  spyVsEma140?: number
}

export interface DashboardMeta {
  stale?: boolean
  refreshing?: boolean
  error?: string | null
  nextRefresh?: string | null
}

export interface DashboardData {
  stocks: ScreenerAsset[]
  crypto: ScreenerAsset[]
  etfs: ScreenerAsset[]
  commodities: ScreenerAsset[]
  market: MarketRegime
  lastUpdated: string
  intel?: IntelTweet[]
  intelHot?: IntelSymbol[]
  flow?: FlowEntry[]
  picks?: Pick[]
  intelStatus?: IntelStatus
  _meta?: DashboardMeta
}

export interface IntelTweet {
  author: string
  authorHandle: string
  authorTag: string
  authorUrl: string
  text: string
  date: string
  link: string
  symbols: string[]
}

// Cashtag aggregated across tracked accounts within the recency window.
// ── Unusual options / catalyst ─────────────────────────────────────────────

export interface OptionPrint {
  contract: string
  type: "call" | "put"
  strike: number
  expiry: string
  dte: number
  volume: number
  openInterest: number
  iv: number
  delta: number | null
  premium: number
  ratio: number
  otmPct: number
}

export interface OptionsFlow {
  symbol: string
  kind: "equity" | "crypto"
  source: "cboe" | "deribit"
  asOf: string
  spot: number
  iv: number | null
  ivChange: number | null
  ivRank: number | null
  callPremium: number
  putPremium: number
  tiltRatio: number | null
  tilt: "bullish" | "bearish" | "balanced"
  impliedMovePct: number | null
  impliedMoveExpiry: string | null
  skew: number | null
  unusualPremium: number
  /** Largest premium ÷ chain-median premium among the flagged prints. */
  maxNotability: number
  chainPremium: number
  flagged: number
  prints: OptionPrint[]
}

export type CatalystKind = "earnings" | "filing" | "stake" | "merger" | "offering" | "insider" | "clinical" | "squeeze" | "news"

export interface CatalystEvent {
  kind: CatalystKind
  label: string
  date?: string
  daysAway?: number
  confidence: "high" | "medium" | "low"
  source: string
  url?: string
}

export interface CatalystReport {
  symbol: string
  probable: CatalystEvent | null
  rationale: string
  events: CatalystEvent[]
  chatter: {
    accounts: string[]
    trending: boolean
    headlines: Array<{ title: string; date: string; url?: string }>
  }
}

export interface FlowEntry {
  symbol: string
  name: string
  category: AssetCategory
  sector: string
  conviction?: number
  flow: OptionsFlow
  catalyst?: CatalystReport
}

// Blended pick surfaced in the hero card strip. `breakdown` keeps each input
// visible so the score is explainable on hover/card, not a black box.
export interface PickBreakdown {
  conviction: number
  catalyst: number
  options: number
  calendar: number
  intel: number
}

export interface Pick {
  symbol: string
  category: AssetCategory
  score: number
  breakdown: PickBreakdown
  catalyst?: {
    kind: CatalystKind
    label: string
    confidence: CatalystEvent["confidence"]
    daysAway?: number
  }
  options?: {
    premium: number
    notability: number
    tilt: OptionsFlow["tilt"]
  }
  calendar?: {
    label: string
    date?: string
    daysAway?: number
  }
  intel?: string[]
}

export interface IntelSymbol {
  symbol: string
  accounts: string[]
  mentions: number
  lastMention: string
}

export interface IntelStatus {
  accountsTotal: number
  accountsOk: number
  accountsStale: string[]
  accountsFailed: string[]
  windowDays: number
}

export interface NitterTweet {
  author: string
  text: string
  date: string
  link: string
}

export interface NitterResult {
  count: number
  tweets: NitterTweet[]
}

export type ScorecardHorizonKey = "1w" | "1m" | "3m"

export interface ScorecardHorizonStats {
  n: number
  avgReturn: number | null
  medianReturn: number | null
  hitRate: number | null
  open: { n: number; avgReturn: number | null; avgExcess: number | null }
  beatRate: number | null
  avgExcess: number | null
}

export interface ScorecardSignal {
  tag: string
  entries: number
  horizons: Record<ScorecardHorizonKey, ScorecardHorizonStats>
  open: { n: number; avgReturn: number | null; avgExcess: number | null }
}

export interface ScorecardEntry {
  tag: string
  symbol: string
  category: AssetCategory
  date: string
  entryPrice: number
  lastPrice: number | null
  returnToDate: number | null
  age: number
  matured: string[]
  excessToDate: number | null
}

export interface Scorecard {
  historyStatus?: string | null
  days: number
  firstDate: string | null
  lastDate: string | null
  horizons: { key: ScorecardHorizonKey; label: string; days: number }[]
  signals: ScorecardSignal[]
  recent: ScorecardEntry[]
  oldestAge: number
  recentTotal: number
  pageSize: number
}
