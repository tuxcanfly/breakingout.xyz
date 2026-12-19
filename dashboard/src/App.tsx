import { useEffect, useState, useCallback, useRef, useMemo, useDeferredValue } from "react"
import { fetchDashboard, loadCachedDashboard } from "./lib/api"
import type { DashboardData, AssetCategory, FlowEntry, ScreenerAsset } from "./types"
import { AssetTable } from "./components/AssetTable"
import { AssetDetail } from "./components/AssetDetail"
import { SectorHeatmap } from "./components/SectorHeatmap"
import { MarketBar } from "./components/MarketBar"
import { PresetFilters } from "./components/PresetFilters"
import { PickCards } from "./components/PickCards"
import { IntelFeed } from "./components/IntelFeed"
import { FlowStrip } from "./components/FlowStrip"
import { ThemeClassifier } from "./components/ThemeClassifier"
import { SignalScorecard } from "./components/SignalScorecard"
import { CommandPalette } from "./components/CommandPalette"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "./components/ui/sheet"
import { PRESETS } from "./lib/presets"
import { useNewSymbols } from "./lib/useNewSymbols"
import { useStarredSymbols } from "./lib/useStarredSymbols"
import { useCustomThemes } from "./lib/useLocalStore"
import { Input } from "./components/ui/input"
import {
  Search,
  HelpCircle,
  X,
  RefreshCw,
  LayoutList,
  LayoutGrid,
  Radio,
  Star,
  Layers,
  Command,
  Target,
} from "lucide-react"

function tightnessScore(a: ScreenerAsset): number {
  const mas = [a.ma10, a.ma20, a.ma50, a.ma200]
  const aligned = mas.every((m) => m === "up") || mas.every((m) => m === "down")
  const alignPts = aligned ? 50 : 0
  const adr = a.adrPercent ?? 0
  const adrPts = Math.max(0, 50 - (adr / 20) * 50)
  return alignPts + adrPts
}

type TabId = AssetCategory | "all"
type ViewId = "screener" | "themes" | "scorecard"

const initialParams = new URLSearchParams(window.location.search)

function timeAgo(iso: string | undefined): string {
  if (!iso) return ""
  const t = Date.parse(iso)
  if (!t || t < 1e12) return "never"
  const mins = Math.floor((Date.now() - t) / 60000)
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  return hrs < 24 ? `${hrs}h ago` : `${Math.floor(hrs / 24)}d ago`
}

const tabs: { id: TabId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "stocks", label: "Stocks" },
  { id: "crypto", label: "Crypto" },
  { id: "etfs", label: "ETFs" },
  { id: "commodities", label: "Commodities" },
]

const ExternalLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    style={{ color: "var(--sol-blue)", textDecoration: "underline" }}
  >
    {children}
  </a>
)

const HELP_SECTIONS = [
  {
    title: "Theme Classifier",
    body: "2D rotation scatter plot of dynamic market Themes &\nSub-themes (Short vs Long return against SPY/QQQ/BTC).\nBubble size = constituents. Orange ▲ Climbers are themes\nwhose short-term rank surged vs long-term rank. Click any\nbubble or list row to inspect constituents or filter the\nscreener. Supports custom local-first theme baskets.",
  },
  {
    title: "Top picks",
    body: "Cards surfaced by a blended score:\n55% conviction + 15% dated catalyst +\n15% unusual options + 10% earnings\ncalendar + 5% tracked-account intel.\nEach card shows its components; the strip\nis hidden when nothing clears 62.\nThe dotted row marker matches these cards.",
  },
  {
    title: "Conviction",
    body: "The actionable composite (0–100). Blends\nCOIL, relative strength, and setup, then\ngates by SPY regime and risk. It anchors\nthe blended Top picks score and sorts\nthe table by default.",
  },
  {
    title: "Unusual options",
    body: "Fresh out-of-the-money positioning found in\ndelayed option chains (Cboe equities,\nDeribit crypto). \"×\" is the largest print's\npremium divided by that name's median\ncontract premium — $1M is routine in NVDA\nand enormous in a mid-cap, so the ratio is\nwhat makes a print unusual. Measures\npositioning, not sweeps: there is no free\ntrade-level (aggressor) data.",
  },
  {
    title: "Probable catalyst",
    body: "Reverse-engineered from free evidence,\nstrongest first: SEC filings (8-K, 13D stake,\n425 merger), then scheduled earnings dates,\nthen trial milestones, and finally news\nheadlines — which only ever confirm, never\nlead, so they cap out at low confidence.\n\"No dated catalyst found\" is reported rather\nthan guessed at.",
  },
  {
    title: "Intel",
    body: "A curated feed of recent posts from tracked\nX accounts. \"Hot\" ranks cashtags by how many\ndistinct accounts mentioned them in the last\n14 days. $TICKER chips are clickable — they open\nthe asset detail (off-universe names mentioned by\ntracked accounts are auto-added). Mentions tag\nassets; 2+ accounts → intel-consensus.",
  },
  {
    title: "COIL",
    body: "Breakout setup score (0–100) from a\n2012–2026 backtest of 293k breakouts.\nThree stacked conditions:\n• Trigger — at/near the 50-day high\n• Coil — tight base (MA compression < 4\n  in units of the stock's daily range)\n• Lead — top ~11% blended momentum\nAll three together ≈ tripled 20-day\nforward returns vs unfiltered breakouts.\nGreen dot = full setup (coil tag).",
  },
  {
    title: "Unusual signals",
    body: (
      <>
        Hidden/leading signals (tags + presets):
        {"\n"}• <strong>loaded-spring</strong> — tight base near 3M high, hasn't broken out
        {"\n"}• <strong>quiet-coil</strong> — low ADR (bottom quartile) at the highs
        {"\n"}• <strong>accelerating</strong> — 1M return beating the 3M pace
        {"\n"}• <strong>regime-aligned</strong> — trend matches SPY risk-on/off
        {"\n"}• <strong>reversal-watch</strong> — weak RS but MA10 up off oversold RSI
        {"\n"}• <strong>rsi-oversold</strong> / <strong>rsi-overbought</strong> — RSI ≤ 30 / ≥ 70
        {"\n"}• <strong>trending</strong> — auto-added from Yahoo Finance / ApeWisdom
      </>
    ),
  },
  {
    title: "Tight",
    body: "MA compression + distance from the\n20-day SMA, measured in ADR units.\nBelow 4 = coiled base. Tight bases beat\nloose ranges (+0.83% vs +0.53% fwd20)\nin the backtest.",
  },
  {
    title: "Regime",
    body: "Risk-On/Off = SPY above/below its\n140-day EMA. Use as an exposure dial,\nnot an entry filter — throttling new\npositions when Risk-Off roughly halved\nmax drawdown in the backtest.",
  },
  {
    title: "ADR",
    body: "Average Daily Range — the typical\nprice swing between high and\nlow over the last 14 days.",
  },
  {
    title: "MAs",
    body: "Moving Average direction for\n10, 20, 50, and 200-period SMAs.\nGreen = price above MA (uptrend).",
  },
  {
    title: "NAAIM",
    body: (
      <>
        National Association of Active Investment Managers exposure index.
        {"\n"}70–90 = favorable risk-on regime.
        {"\n"}Now subscription-only; shown when NAAIM_VALUE is set on the server.
        {"\n"}Learn more: <ExternalLink href="https://www.naaim.org">naaim.org</ExternalLink>
      </>
    ),
  },
  {
    title: "Tags",
    body: (
      <>
        Algorithmic signal tags:
        {"\n"}• naaim — favorable NAAIM regime
        {"\n"}• all-ma-up — all MAs aligned bullish
        {"\n"}• coil — full COIL setup (trigger + tight + leader)
        {"\n"}• actionable — conviction ≥ 70 with risk ≤ 55
        {"\n"}• momentum-leader — blended RS ≥ 95
        {"\n"}• intel-consensus — mentioned by 2+ tracked accounts (14d)
        {"\n"}• breakout — strong + MA aligned
        {"\n"}• extended-up — ≥ 2.5 ATR above 50 SMA (short-term overbought)
        {"\n"}• extended-down — ≥ 2.5 ATR below 50 SMA (short-term oversold)
        {"\n"}• stage2 — up across 1M 3M 6M
        {"\n"}• tight-base — consolidation
        {"\n"}• trending — auto-added from Yahoo Finance / ApeWisdom
        {"\n"}• xstock — tokenized equity available
        {"\n"}• aleabitoreddit — mentioned by{" "}
        <ExternalLink href="https://x.com/aleabitoreddit">@aleabitoreddit</ExternalLink>
        {"\n"}• realsimpleariel — mentioned by{" "}
        <ExternalLink href="https://x.com/realsimpleariel">@RealSimpleAriel</ExternalLink>
        {"\n"}• stamatoudism — mentioned by{" "}
        <ExternalLink href="https://x.com/stamatoudism">@stamatoudism</ExternalLink>
        {"\n"}• jfsrev — mentioned by{" "}
        <ExternalLink href="https://x.com/jfsrev">@jfsrev</ExternalLink>
        {"\n"}• asymtrading — mentioned by{" "}
        <ExternalLink href="https://x.com/asymtrading">@AsymTrading</ExternalLink>
        {"\n"}• tenet_research — mentioned by{" "}
        <ExternalLink href="https://x.com/tenet_research">@tenet_research</ExternalLink>
        {"\n"}• chairmansledger — mentioned by{" "}
        <ExternalLink href="https://x.com/ChairmansLedger">@ChairmansLedger</ExternalLink>
        {"\n"}• jonbma — mentioned by{" "}
        <ExternalLink href="https://x.com/jonbma">@jonbma</ExternalLink>
        {"\n"}• crypto_condom — mentioned by{" "}
        <ExternalLink href="https://x.com/crypto_condom">@crypto_condom</ExternalLink>
        {"\n"}• cryptowizardd — mentioned by{" "}
        <ExternalLink href="https://x.com/CryptoWizardd">@CryptoWizardd</ExternalLink>
        {"\n"}• alc2022 — mentioned by{" "}
        <ExternalLink href="https://x.com/alc2022">@alc2022</ExternalLink>
      </>
    ),
  },
  {
    title: "Ranks",
    body: "RS ranks every asset by blended\n1M/3M/6M/1Y momentum across the universe —\nthe strongest factor in the backtest.\nSetup blends RS, MA alignment, and tightness.\nRisk blends ADR, trend state, and weakness.",
  },
  {
    title: "Returns",
    body: "24h, 1M, 3M, 6M, 1Y — trailing\npercentage return over each period.\nGreen = positive, Red = negative.",
  },
]

function SkeletonTable() {
  return (
    <div className="rounded-lg border overflow-hidden" style={{ borderColor: "var(--sol-base1)" }}>
      <div className="h-8" style={{ backgroundColor: "var(--sol-base2)" }} />
      {Array.from({ length: 12 }).map((_, i) => (
        <div
          key={i}
          className="h-10 shimmer"
          style={{
            borderBottom: "1px solid rgba(147,161,161,0.08)",
            animationDelay: `${i * 40}ms`,
          }}
        />
      ))}
    </div>
  )
}

function App() {
  const [data, setData] = useState<DashboardData | null>(loadCachedDashboard)
  const [loading, setLoading] = useState(!data)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<ViewId>(() => {
    const v = initialParams.get("view")
    return v === "themes" || v === "scorecard" ? v : "screener"
  })
  const [activeTab, setActiveTab] = useState<TabId>(() => {
    const t = initialParams.get("tab")
    return tabs.some((x) => x.id === t) ? (t as TabId) : "all"
  })
  const [filter, setFilter] = useState(() => initialParams.get("q") ?? "")
  const deferredFilter = useDeferredValue(filter)
  const [sectorFilter, setSectorFilter] = useState<string | null>(() => initialParams.get("sector"))
  const [themeFilter, setThemeFilter] = useState<string | null>(() => initialParams.get("theme"))
  const [subthemeFilter, setSubthemeFilter] = useState<string | null>(() => initialParams.get("subtheme"))
  const [customTickersFilter, setCustomTickersFilter] = useState<string[] | null>(null)
  const [presetFilter, setPresetFilter] = useState<string | null>(() => {
    const p = initialParams.get("preset")
    return p && PRESETS.some((x) => x.id === p) ? p : null
  })
  const [showStarredOnly, setShowStarredOnly] = useState(() => initialParams.get("starred") === "1")
  const [helpOpen, setHelpOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [dense, setDense] = useState(false)
  const [selectedAsset, setSelectedAsset] = useState<ScreenerAsset | null>(null)
  const [showIntel, setShowIntel] = useState(false)
  const [starred, toggleStarred] = useStarredSymbols()
  const { customThemes, addCustomTheme, removeCustomTheme } = useCustomThemes()
  const searchRef = useRef<HTMLInputElement>(null)
  const helpRef = useRef<HTMLDivElement>(null)

  const lastLoadRef = useRef(0)
  const pollRef = useRef<number | undefined>(undefined)
  const loadRef = useRef<() => void>(() => {})

  // Background-safe loader: only the very first load shows the skeleton.
  // Manual / periodic refreshes keep the table on screen (the old version
  // swapped the whole table for a skeleton on every click of refresh).
  const loadData = useCallback(async () => {
    window.clearTimeout(pollRef.current)
    try {
      setLoading(true)
      setError(null)
      const d = await fetchDashboard()
      setData(d)
      lastLoadRef.current = Date.now()
      // Server still warming up / mid-refresh → re-check soon.
      if (d._meta?.refreshing) {
        pollRef.current = window.setTimeout(() => loadRef.current(), d.stocks.length === 0 ? 3000 : 15000)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load data")
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    loadRef.current = loadData
  }, [loadData])

  useEffect(() => {
    const initialLoad = window.setTimeout(loadData, 0)
    // Server refreshes every 15 min; pick that up while the tab is visible.
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") loadData()
    }, 5 * 60 * 1000)
    const onFocus = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoadRef.current > 5 * 60 * 1000) {
        loadData()
      }
    }
    document.addEventListener("visibilitychange", onFocus)
    window.addEventListener("focus", onFocus)
    return () => {
      window.clearTimeout(initialLoad)
      window.clearInterval(interval)
      window.clearTimeout(pollRef.current)
      document.removeEventListener("visibilitychange", onFocus)
      window.removeEventListener("focus", onFocus)
    }
  }, [loadData])

  // Re-render the "updated Xm ago" label once a minute.
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 60_000)
    return () => window.clearInterval(id)
  }, [])

  // Persist view state in the URL so a filtered view can be shared/bookmarked.
  useEffect(() => {
    const p = new URLSearchParams()
    if (view !== "screener") p.set("view", view)
    if (activeTab !== "all") p.set("tab", activeTab)
    if (filter) p.set("q", filter)
    if (presetFilter) p.set("preset", presetFilter)
    if (sectorFilter) p.set("sector", sectorFilter)
    if (themeFilter) p.set("theme", themeFilter)
    if (subthemeFilter) p.set("subtheme", subthemeFilter)
    if (showStarredOnly) p.set("starred", "1")
    const qs = p.toString()
    const url = `${window.location.pathname}${qs ? `?${qs}` : ""}`
    if (url !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(null, "", url)
    }
  }, [view, activeTab, filter, presetFilter, sectorFilter, themeFilter, subthemeFilter, showStarredOnly])

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPaletteOpen((v) => !v)
        return
      }
      const target = e.target as HTMLElement | null
      const typing = !!target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)
      if (e.key === "Escape") {
        setHelpOpen(false)
        setPaletteOpen(false)
        // Esc inside the search box clears it and hands focus back to the page.
        if (typing && target === searchRef.current) {
          setFilter("")
          searchRef.current?.blur()
        }
        return
      }
      // Single-key shortcuts must not hijack typing ("?" in a search, etc.).
      if (typing || e.metaKey || e.ctrlKey || e.altKey || paletteOpen) return
      if (e.key === "/") {
        e.preventDefault()
        setView("screener")
        setTimeout(() => searchRef.current?.focus(), 0)
      } else if (e.key === "?") {
        setHelpOpen((v) => !v)
      } else if (e.key === "g") {
        setView("screener")
      } else if (e.key === "t") {
        setView((v) => (v === "themes" ? "screener" : "themes"))
      } else if (e.key === "c") {
        setView((v) => (v === "scorecard" ? "screener" : "scorecard"))
      } else if (e.key === "i") {
        setShowIntel((v) => !v)
      } else if (e.key === "s") {
        setShowStarredOnly((v) => !v)
      } else if (e.key === "r") {
        loadData()
      } else if (/^[1-5]$/.test(e.key)) {
        const tab = tabs[Number(e.key) - 1]
        if (tab) {
          setActiveTab(tab.id)
          setSectorFilter(null)
          setThemeFilter(null)
          setSubthemeFilter(null)
          setCustomTickersFilter(null)
          setPresetFilter(null)
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [loadData, paletteOpen])

  useEffect(() => {
    if (!helpOpen) return
    const el = helpRef.current
    if (!el) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHelpOpen(false)
    }
    el.addEventListener("keydown", onKey)
    return () => el.removeEventListener("keydown", onKey)
  }, [helpOpen])

  const newSymbols = useNewSymbols(data)

  const allAssets = useMemo(
    () => (data ? [...data.stocks, ...data.crypto, ...data.etfs, ...data.commodities] : []),
    [data],
  )

  const searching = !!deferredFilter.trim()
  const searchIndex = useMemo(() => {
    if (!searching) return null
    const idx = new Map<ScreenerAsset, string>()
    for (const a of allAssets) {
      idx.set(
        a,
        [
          a.symbol,
          a.name,
          a.industry,
          a.sector,
          a.subsector,
          a.theme,
          a.subtheme,
          a.underlyingSymbol,
          ...(a.tags ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
      )
    }
    return idx
  }, [allAssets, searching])

  // Symbol → asset lookup so the Intel feed can turn $TICKER chips into
  // clickable jumps to the right asset detail.
  // First write wins, so stocks take precedence over a same-ticker crypto.
  const assetsBySymbol = useMemo(() => {
    const m = new Map<string, ScreenerAsset>()
    for (const a of allAssets) {
      const k = a.symbol.toUpperCase()
      if (!m.has(k)) m.set(k, a)
    }
    return m
  }, [allAssets])

  const flowBySymbol = useMemo(() => {
    const m = new Map<string, FlowEntry>()
    for (const f of data?.flow ?? []) m.set(f.symbol.toUpperCase(), f)
    return m
  }, [data?.flow])

  const pickKeys = useMemo(
    () => new Set((data?.picks ?? []).map((p) => `${p.category}:${p.symbol}`)),
    [data?.picks],
  )

  const activeAssets: ScreenerAsset[] = useMemo(() => {
    if (!data) return []
    return activeTab === "all" ? allAssets : data[activeTab]
  }, [data, activeTab, allAssets])

  const baseFiltered = useMemo(() => {
    const q = deferredFilter.trim().toLowerCase()
    const customSet = customTickersFilter ? new Set(customTickersFilter.map((s) => s.toUpperCase())) : null
    return activeAssets.filter((a) => {
      if (sectorFilter && a.sector !== sectorFilter) return false
      if (themeFilter && a.theme !== themeFilter) return false
      if (subthemeFilter && a.subtheme !== subthemeFilter) return false
      if (customSet && !customSet.has(a.symbol.toUpperCase())) return false
      if (q && !(searchIndex?.get(a)?.includes(q) ?? false)) return false
      return true
    })
  }, [activeAssets, deferredFilter, sectorFilter, themeFilter, subthemeFilter, customTickersFilter, searchIndex])

  const presetCounts = useMemo(
    () =>
      PRESETS.reduce(
        (acc, p) => {
          acc[p.id] = baseFiltered.filter(p.test).length
          return acc
        },
        {} as Record<string, number>,
      ),
    [baseFiltered],
  )

  const filtered = useMemo(() => {
    let list = baseFiltered
    if (presetFilter) {
      const preset = PRESETS.find((p) => p.id === presetFilter)
      if (preset) list = list.filter(preset.test)
    }
    if (showStarredOnly) {
      list = list.filter((a) => starred.has(a.symbol))
    }
    return list
  }, [baseFiltered, presetFilter, showStarredOnly, starred])

  const clearFilters = useCallback(() => {
    setFilter("")
    setSectorFilter(null)
    setThemeFilter(null)
    setSubthemeFilter(null)
    setCustomTickersFilter(null)
    setPresetFilter(null)
    setShowStarredOnly(false)
  }, [])

  const handleSelectSector = useCallback((s: string) => {
    setSectorFilter((prev) => (prev === s ? null : s))
  }, [])

  const handlePickAsset = useCallback((asset: ScreenerAsset) => {
    setSelectedAsset(asset)
  }, [])

  if (loading && !data) {
    return (
      <div
        className="min-h-screen"
        style={{ backgroundColor: "var(--sol-base3)" }}
      >
        <header
          className="sticky top-0 z-50 border-b"
          style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base2)" }}
        >
          <div className="mx-auto px-4" style={{ maxWidth: "1440px" }}>
            <div className="flex items-center gap-2.5 py-2.5">
              <div
                className="flex items-center justify-center w-8 h-8 rounded-lg font-bold text-white"
                style={{
                  backgroundColor: "var(--sol-blue)",
                  fontSize: "13px",
                  fontFamily: "ui-monospace, SFMono-Regular, monospace",
                }}
              >
                BO
              </div>
              <div>
                <div className="flex items-baseline gap-1">
                  <span className="font-bold" style={{ color: "var(--sol-base02)", fontSize: "15px" }}>
                    Breaking Out
                  </span>
                  <span style={{ color: "var(--sol-base1)", fontSize: "13px", fontWeight: 500 }}>
                    .xyz
                  </span>
                </div>
              </div>
            </div>
          </div>
        </header>
        <main className="mx-auto px-3 py-3" style={{ maxWidth: "1440px" }}>
          <SkeletonTable />
        </main>
      </div>
    )
  }

  if (error && !data) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: "var(--sol-base3)" }}
      >
        <div
          className="text-center p-6 rounded-lg"
          style={{ backgroundColor: "var(--sol-base2)" }}
        >
          <p className="mb-3" style={{ color: "var(--sol-red)", fontSize: "13px" }}>
            {error}
          </p>
          <button
            onClick={() => loadData()}
            className="cursor-pointer px-3 py-1.5 rounded-md text-xs font-medium"
            style={{ background: "var(--sol-blue)", color: "#fff" }}
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  if (!data) return null

  const stale = data._meta?.stale
  const intelCount = data.intel?.length ?? 0
  const hasFilters = !!(
    filter ||
    sectorFilter ||
    themeFilter ||
    subthemeFilter ||
    customTickersFilter ||
    presetFilter ||
    showStarredOnly
  )

  const counts: Record<TabId, number> = {
    all: allAssets.length,
    stocks: data.stocks.length,
    crypto: data.crypto.length,
    etfs: data.etfs.length,
    commodities: data.commodities.length,
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: "var(--sol-base3)" }}>
      {/* Help overlay */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center"
          style={{ backgroundColor: "rgba(0,43,54,0.4)", backdropFilter: "blur(2px)" }}
          onClick={() => setHelpOpen(false)}
        >
          <div
            ref={helpRef}
            className="rounded-xl shadow-2xl w-[380px] max-h-[80vh] overflow-y-auto animate-fadeIn"
            style={{ backgroundColor: "var(--sol-base3)", border: "1px solid var(--sol-base2)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-5 py-3 border-b"
              style={{ borderColor: "var(--sol-base2)" }}
            >
              <h2 className="font-bold" style={{ color: "var(--sol-base02)", fontSize: "14px" }}>
                Legend
              </h2>
              <button
                onClick={() => setHelpOpen(false)}
                className="p-1 rounded hover:bg-solar-base02/50 cursor-pointer"
                style={{ color: "var(--sol-base01)" }}
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {HELP_SECTIONS.map((s) => (
                <div key={s.title}>
                  <div className="font-bold" style={{ color: "var(--sol-blue)", fontSize: "12px" }}>
                    {s.title}
                  </div>
                  <div
                    style={{
                      color: "var(--sol-base01)",
                      fontSize: "11px",
                      lineHeight: 1.5,
                      fontFamily: "system-ui, -apple-system, sans-serif",
                      margin: 0,
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {s.body}
                  </div>
                </div>
              ))}
              <div className="pt-2 border-t" style={{ borderColor: "var(--sol-base2)" }}>
                <div className="font-bold" style={{ color: "var(--sol-base02)", fontSize: "12px" }}>
                  Shortcuts
                </div>
                <div className="grid grid-cols-3 gap-x-3 gap-y-1 text-xs mt-1" style={{ color: "var(--sol-base01)" }}>
                  <span>
                    <kbd
                      className="px-1 py-0.5 rounded"
                      style={{ background: "var(--sol-base2)", fontFamily: "monospace" }}
                    >
                      /
                    </kbd>{" "}
                    Search
                  </span>
                  <span>
                    <kbd
                      className="px-1 py-0.5 rounded"
                      style={{ background: "var(--sol-base2)", fontFamily: "monospace" }}
                    >
                      ?
                    </kbd>{" "}
                    This panel
                  </span>
                  <span>
                    <kbd
                      className="px-1 py-0.5 rounded"
                      style={{ background: "var(--sol-base2)", fontFamily: "monospace" }}
                    >
                      Esc
                    </kbd>{" "}
                    Close
                  </span>
                  {[
                    ["⌘K", "Palette"],
                    ["g / t / c", "Screener / Themes / Scorecard"],
                    ["i", "Intel"],
                    ["s", "Starred"],
                    ["r", "Refresh"],
                    ["1–5", "Tabs"],
                  ].map(([k, label]) => (
                    <span key={k}>
                      <kbd className="px-1 py-0.5 rounded" style={{ background: "var(--sol-base2)", fontFamily: "monospace" }}>
                        {k}
                      </kbd>{" "}
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header
        className="sticky top-0 z-50 border-b"
        style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base2)" }}
      >
        <div className="mx-auto px-4" style={{ maxWidth: "1440px" }}>
          {/* Top row: brand + controls */}
          <div className="flex items-center justify-between gap-2 py-2.5 flex-wrap">
            {/* Brand + View Switcher */}
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setView("screener")}
                className="flex items-center gap-2.5 text-left cursor-pointer"
              >
                <div
                  className="flex items-center justify-center w-8 h-8 rounded-lg font-bold text-white"
                  style={{
                    backgroundColor: "var(--sol-blue)",
                    fontSize: "13px",
                    fontFamily: "ui-monospace, SFMono-Regular, monospace",
                    letterSpacing: "-0.02em",
                  }}
                >
                  BO
                </div>
                <div>
                  <div className="flex items-baseline gap-1">
                    <span
                      className="font-bold"
                      style={{
                        color: "var(--sol-base02)",
                        fontSize: "15px",
                        letterSpacing: "-0.01em",
                      }}
                    >
                      Breaking Out
                    </span>
                    <span
                      style={{
                        color: "var(--sol-base1)",
                        fontSize: "13px",
                        fontWeight: 500,
                      }}
                    >
                      .xyz
                    </span>
                  </div>
                  <div
                    style={{
                      color: "var(--sol-base01)",
                      fontSize: "10px",
                      fontWeight: 500,
                      letterSpacing: "0.03em",
                      textTransform: "uppercase",
                    }}
                  >
                    Momentum Breakout Screener
                  </div>
                </div>
              </button>

              {/* Primary Views: Screener | Themes */}
              <div
                className="inline-flex items-center rounded-lg border p-0.5 gap-0.5"
                style={{ backgroundColor: "var(--sol-base2)", borderColor: "var(--sol-base1)" }}
              >
                <button
                  type="button"
                  onClick={() => setView("screener")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors"
                  style={{
                    fontSize: "11px",
                    backgroundColor: view === "screener" ? "var(--sol-base3)" : "transparent",
                    color: view === "screener" ? "var(--sol-blue)" : "var(--sol-base01)",
                  }}
                  title="Screener table (g)"
                >
                  <LayoutList size={12} /> Screener
                </button>
                <button
                  type="button"
                  onClick={() => setView("themes")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors"
                  style={{
                    fontSize: "11px",
                    backgroundColor: view === "themes" ? "var(--sol-base3)" : "transparent",
                    color: view === "themes" ? "var(--sol-blue)" : "var(--sol-base01)",
                  }}
                  title="Dynamic Themes & Sub-themes Classifier (t)"
                >
                  <Layers size={12} /> Themes
                </button>
                <button
                  type="button"
                  onClick={() => setView("scorecard")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors"
                  style={{
                    fontSize: "11px",
                    backgroundColor: view === "scorecard" ? "var(--sol-base3)" : "transparent",
                    color: view === "scorecard" ? "var(--sol-blue)" : "var(--sol-base01)",
                  }}
                  title="Signal scorecard: forward returns after each tag fires (c)"
                >
                  <Target size={12} /> Scorecard
                </button>
              </div>
            </div>

            {/* Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Search */}
              <div className="relative">
                <Search
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5"
                  style={{ color: "var(--sol-base01)" }}
                />
                <Input
                  ref={searchRef}
                  placeholder="Filter symbol, theme, tag... (/)"
                  value={filter}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    setFilter(e.target.value)
                    setSectorFilter(null)
                    if (view !== "screener") setView("screener")
                  }}
                  className="pl-8 h-8 text-xs w-56"
                />
              </div>

              {/* Command palette toggle */}
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg font-semibold cursor-pointer"
                style={{
                  fontSize: "11px",
                  backgroundColor: "var(--sol-base2)",
                  color: "var(--sol-base01)",
                  border: "1px solid var(--sol-base1)",
                }}
                title="Command palette (⌘K)"
              >
                <Command size={12} /> ⌘K
              </button>

              {/* Intel toggle */}
              <button
                onClick={() => setShowIntel(true)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer"
                style={{
                  fontSize: "12px",
                  backgroundColor: showIntel ? "var(--sol-blue)" : "var(--sol-base2)",
                  color: showIntel ? "white" : "var(--sol-base01)",
                  border: "1px solid var(--sol-base1)",
                }}
                title="Intel feed — tracked account posts (i)"
              >
                <Radio size={13} />
                Intel
                {intelCount > 0 && (
                  <span
                    className="inline-flex items-center justify-center px-1 py-0 rounded-full tabular-nums"
                    style={{
                      fontSize: "9px",
                      minWidth: 16,
                      height: 14,
                      backgroundColor: showIntel ? "rgba(255,255,255,0.2)" : "var(--sol-base3)",
                    }}
                  >
                    {intelCount}
                  </span>
                )}
              </button>

              {/* Starred toggle */}
              <button
                onClick={() => setShowStarredOnly((v) => !v)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer"
                style={{
                  fontSize: "12px",
                  backgroundColor: showStarredOnly ? "var(--sol-yellow)" : "var(--sol-base2)",
                  color: showStarredOnly ? "var(--sol-base03)" : "var(--sol-base01)",
                  border: "1px solid var(--sol-base1)",
                }}
                title="Show only starred tickers (s)"
              >
                <Star size={13} fill={showStarredOnly ? "currentColor" : "none"} />
                Starred
                {starred.size > 0 && (
                  <span
                    className="inline-flex items-center justify-center px-1 py-0 rounded-full tabular-nums"
                    style={{
                      fontSize: "9px",
                      minWidth: 16,
                      height: 14,
                      backgroundColor: showStarredOnly ? "rgba(0,0,0,0.15)" : "var(--sol-base3)",
                    }}
                  >
                    {starred.size}
                  </span>
                )}
              </button>


              {/* Utility buttons */}
              <div
                className="flex items-center gap-0.5 rounded-lg border p-0.5"
                style={{ borderColor: "var(--sol-base2)", backgroundColor: "var(--sol-base2)" }}
              >
                <button
                  onClick={() => loadData()}
                  disabled={loading}
                  className="flex items-center justify-center w-7 h-7 rounded-md cursor-pointer disabled:opacity-50 transition-colors"
                  style={{ color: "var(--sol-base01)" }}
                  title="Refresh data (r)"
                >
                  <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                </button>
                <button
                  onClick={() => setDense((v) => !v)}
                  className="flex items-center justify-center w-7 h-7 rounded-md cursor-pointer transition-colors"
                  style={{
                    color: dense ? "var(--sol-blue)" : "var(--sol-base01)",
                    backgroundColor: dense ? "var(--sol-base3)" : "transparent",
                  }}
                  title={dense ? "Compact view" : "Normal view"}
                >
                  {dense ? <LayoutGrid size={14} /> : <LayoutList size={14} />}
                </button>
                <button
                  onClick={() => setHelpOpen(true)}
                  className="flex items-center justify-center w-7 h-7 rounded-md cursor-pointer transition-colors"
                  style={{ color: "var(--sol-base01)" }}
                  title="Help (?)"
                >
                  <HelpCircle size={14} />
                </button>
              </div>
            </div>
          </div>

          {/* Bottom row: tabs */}
          <div className="flex items-center gap-1 pb-2 overflow-x-auto whitespace-nowrap">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id)
                  setSectorFilter(null)
                  setThemeFilter(null)
                  setSubthemeFilter(null)
                  setCustomTickersFilter(null)
                  setPresetFilter(null)
                }}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer"
                style={{
                  backgroundColor: activeTab === tab.id ? "var(--sol-blue)" : "transparent",
                  color: activeTab === tab.id ? "white" : "var(--sol-base01)",
                  fontSize: "12px",
                  boxShadow: activeTab === tab.id ? "0 1px 3px rgba(38,139,210,0.3)" : "none",
                }}
              >
                {tab.label}
                <span
                  className="inline-flex items-center justify-center px-1.5 py-0 rounded-full tabular-nums"
                  style={{
                    fontSize: "10px",
                    minWidth: 18,
                    height: 16,
                    backgroundColor: activeTab === tab.id ? "rgba(255,255,255,0.2)" : "var(--sol-base2)",
                    color: activeTab === tab.id ? "white" : "var(--sol-base00)",
                  }}
                >
                  {counts[tab.id]}
                </span>
              </button>
            ))}
            <span
              className="ml-auto flex items-center gap-1.5 px-2 py-0.5 rounded-md font-medium tabular-nums"
              style={{
                fontSize: "10px",
                color: stale || data._meta?.error ? "var(--sol-red)" : "var(--sol-base01)",
                backgroundColor: stale || data._meta?.error ? "rgba(220,50,47,0.08)" : "transparent",
                border: `1px solid ${stale || data._meta?.error ? "rgba(220,50,47,0.15)" : "transparent"}`,
              }}
              title={[
                `Data updated ${new Date(data.lastUpdated).toLocaleString()}`,
                data._meta?.nextRefresh ? `next server refresh ~${new Date(data._meta.nextRefresh).toLocaleTimeString()}` : "",
                data._meta?.error ? `last refresh failed: ${data._meta.error}` : "",
              ].filter(Boolean).join("\n")}
            >
              <span
                className={data._meta?.refreshing ? "animate-pulse" : ""}
                style={{
                  width: 6, height: 6, borderRadius: 999, display: "inline-block",
                  backgroundColor: data._meta?.refreshing ? "var(--sol-blue)" : stale ? "var(--sol-red)" : "var(--sol-green)",
                }}
              />
              {data._meta?.refreshing ? "Refreshing… · " : stale ? "Stale · " : ""}
              Updated {timeAgo(data.lastUpdated)}
            </span>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="mx-auto px-3 py-3" style={{ maxWidth: "1440px" }}>
        <MarketBar market={data.market} activeCategory={activeTab} />

        {view === "scorecard" ? (
          <div className="mt-3">
            <SignalScorecard
              lastUpdated={data.lastUpdated}
              category={activeTab === "all" ? undefined : activeTab}
              assets={filtered}
              starred={starred}
              onToggleStar={toggleStarred}
              filtered={hasFilters || !!deferredFilter.trim()}
              onPickAsset={handlePickAsset}
            />
          </div>
        ) : view === "themes" ? (
          <div className="mt-3">
            <ThemeClassifier
              assets={activeAssets}
              allAssets={allAssets}
              customThemes={customThemes}
              onAddCustomTheme={addCustomTheme}
              onRemoveCustomTheme={removeCustomTheme}
              onPickAsset={handlePickAsset}
              onFilterScreener={({ theme, subtheme, customTickers }) => {
                clearFilters()
                if (theme) setThemeFilter(theme)
                if (subtheme) setSubthemeFilter(subtheme)
                if (customTickers) setCustomTickersFilter(customTickers)
                setView("screener")
              }}
            />
          </div>
        ) : (
          <>
            <div className="mt-3">
              <PickCards
                picks={data.picks ?? []}
                assets={allAssets}
                market={data.market}
                onPick={handlePickAsset}
              />
            </div>

            <div className="mt-1">
              <FlowStrip
                entries={data.flow ?? []}
                assetsBySymbol={assetsBySymbol}
                onPick={handlePickAsset}
              />
            </div>

            <div className="mt-1">
              <SectorHeatmap
                assets={filtered}
                onSelectSector={handleSelectSector}
                activeSector={sectorFilter}
              />
            </div>

            <div className="mb-3">
              <PresetFilters active={presetFilter} onChange={setPresetFilter} counts={presetCounts} />
            </div>

            {hasFilters && (
              <div className="mb-2 flex items-center gap-1.5 flex-wrap" style={{ fontSize: "11px", color: "var(--sol-base01)" }}>
                <span className="tabular-nums">
                  Showing <strong style={{ color: "var(--sol-base02)" }}>{filtered.length}</strong> of {activeAssets.length}
                </span>
                {themeFilter && <FilterChip label={`Theme: ${themeFilter}`} onClear={() => setThemeFilter(null)} />}
                {subthemeFilter && <FilterChip label={`Sub-theme: ${subthemeFilter}`} onClear={() => setSubthemeFilter(null)} />}
                {customTickersFilter && (
                  <FilterChip label={`Custom basket (${customTickersFilter.length})`} onClear={() => setCustomTickersFilter(null)} />
                )}
                {sectorFilter && <FilterChip label={`Sector: ${sectorFilter}`} onClear={() => setSectorFilter(null)} />}
                {presetFilter && (
                  <FilterChip
                    label={`Preset: ${PRESETS.find((p) => p.id === presetFilter)?.label ?? presetFilter}`}
                    onClear={() => setPresetFilter(null)}
                  />
                )}
                {showStarredOnly && <FilterChip label="Starred" onClear={() => setShowStarredOnly(false)} />}
                <button
                  onClick={clearFilters}
                  className="px-1.5 py-0.5 rounded cursor-pointer"
                  style={{ backgroundColor: "var(--sol-base2)", fontSize: "10px" }}
                >
                  Clear all filters
                </button>
              </div>
            )}

            {filtered.length === 0 ? (
              <div
                className="rounded-lg border p-8 text-center"
                style={{ backgroundColor: "var(--sol-base2)", borderColor: "var(--sol-base1)", color: "var(--sol-base01)", fontSize: "13px" }}
              >
                {showStarredOnly && starred.size === 0
                  ? "No starred tickers yet — click the ☆ on any row to add one."
                  : "Nothing matches the current filters."}
                {hasFilters && (
                  <div className="mt-2">
                    <button
                      onClick={clearFilters}
                      className="cursor-pointer px-3 py-1 rounded-md text-xs font-medium"
                      style={{ background: "var(--sol-blue)", color: "#fff" }}
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <AssetTable
                assets={filtered}
                getTightness={tightnessScore}
                dense={dense}
                highlight={deferredFilter}
                newSymbols={newSymbols}
                pickKeys={pickKeys}
                starred={starred}
                onToggleStar={toggleStarred}
                onRowClick={handlePickAsset}
              />
            )}
          </>
        )}
      </main>

      {/* Command Palette (⌘K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        assets={allAssets}
        onPickAsset={handlePickAsset}
        onSelectPreset={(id) => {
          setPresetFilter(id)
          setView("screener")
        }}
        onSelectTheme={(theme, subtheme) => {
          clearFilters()
          if (subtheme) setSubthemeFilter(subtheme)
          else setThemeFilter(theme)
          setView("screener")
        }}
        onSwitchView={(v) => setView(v)}
        onToggleIntel={() => setShowIntel((v) => !v)}
        onToggleStarred={() => setShowStarredOnly((v) => !v)}
        onToggleDense={() => setDense((v) => !v)}
        onClearFilters={clearFilters}
      />

      {/* Intel bottom sheet */}
      <Sheet open={showIntel} onOpenChange={setShowIntel}>
        <SheetContent
          side="bottom"
          className="p-0 overflow-y-auto"
          style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base2)" }}
        >
          <SheetHeader className="flex flex-row items-center justify-between px-4 py-3 border-b" style={{ borderColor: "var(--sol-base2)" }}>
            <SheetTitle className="flex items-center gap-2">
              <Radio size={14} style={{ color: "var(--sol-blue)" }} />
              <span style={{ color: "var(--sol-base02)", fontSize: "13px" }}>Intel</span>
              <span
                className="inline-flex items-center justify-center px-1.5 py-0 rounded-full tabular-nums font-normal"
                style={{ backgroundColor: "var(--sol-base2)", fontSize: "10px", color: "var(--sol-base01)" }}
              >
                {intelCount}
              </span>
            </SheetTitle>
          </SheetHeader>
          <div className="px-3 pb-4">
            <IntelFeed
              tweets={data.intel ?? []}
              hot={data.intelHot ?? []}
              status={data.intelStatus}
              assetsBySymbol={assetsBySymbol}
              onSymbolClick={(sym) => {
                setFilter(sym)
                setActiveTab("all")
                setSectorFilter(null)
                setThemeFilter(null)
                setSubthemeFilter(null)
                setCustomTickersFilter(null)
                setPresetFilter(null)
                setView("screener")
                setShowIntel(false)
              }}
              onAssetOpen={(asset) => {
                setSelectedAsset(asset)
                setShowIntel(false)
              }}
            />
          </div>
        </SheetContent>
      </Sheet>

      <AssetDetail
        key={selectedAsset ? `${selectedAsset.category}:${selectedAsset.symbol}` : "none"}
        asset={selectedAsset}
        initialFlowEntry={selectedAsset ? flowBySymbol.get(selectedAsset.symbol.toUpperCase()) ?? null : null}
        onClose={() => setSelectedAsset(null)}
      />
    </div>
  )
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium"
      style={{
        backgroundColor: "rgba(38,139,210,0.12)",
        color: "var(--sol-blue)",
        border: "1px solid rgba(38,139,210,0.30)",
        fontSize: "10px",
      }}
    >
      {label}
      <button type="button" onClick={onClear} className="cursor-pointer hover:opacity-70">
        <X size={10} />
      </button>
    </span>
  )
}

export default App
