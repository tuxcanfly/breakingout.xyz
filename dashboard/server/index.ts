import { config as dotenvConfig } from "dotenv"
import { existsSync } from "fs"
import { readWarmCache, writeWarmCache } from "./warm-cache.js"
import { gzipSync, gzip } from "zlib"
import { promisify } from "node:util"
import { createHash } from "crypto"
import express from "express"
import cors from "cors"
import path from "path"
import { fileURLToPath } from "url"
import { fetchAllAssets } from "./feeds/scraper.js"
import { fetchTweetsForSymbol } from "./feeds/nitter.js"
import { generateInsight } from "./feeds/insights.js"
import { fetchFlow } from "./feeds/options.js"
import { buildCatalystReport } from "./feeds/catalysts.js"
import { getScorecard, historyDays, historyStatus, recordSnapshot, scorecardPage, startHistory, syncHistory } from "./history.js"
import type { AssetCategory, DashboardData, ScreenerAsset } from "./types.js"

if (existsSync("/etc/secrets/.env")) {
  dotenvConfig({ path: "/etc/secrets/.env" })
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, "../data")
const SNAPSHOT_FILE = path.join(DATA_DIR, "dashboard-cache.json")

const app = express()
app.use(cors())
app.use(express.json())

const EMPTY_DATA: DashboardData = {
  stocks: [],
  crypto: [],
  etfs: [],
  commodities: [],
  market: {
    spy200SMA: "below",
    spy50SMA: "below",
    spy20SMA: "below",
    spy10SMA: "below",
    naaim: null,
    naaimDate: null,
  },
  // Epoch until the first refresh lands, so the client can tell "never
  // loaded" apart from "loaded just now".
  lastUpdated: new Date(0).toISOString(),
}

let dashboardData: DashboardData = readWarmCache(SNAPSHOT_FILE) ?? EMPTY_DATA

const REFRESH_MS = 15 * 60 * 1000
let isRefreshing = false
let refreshError: string | null = null
let nextRefreshAt: number | null = null

let serializedKey = ""
let serializedJson: Buffer | null = null
let serializedGzip: Buffer | null = null
let serializedEtag = ""

function getSerializedDashboard() {
  const staleMs = Date.now() - new Date(dashboardData.lastUpdated).getTime()
  const stale = staleMs > 30 * 60 * 1000
  const key = `${dashboardData.lastUpdated}|${stale}|${isRefreshing}|${refreshError ?? ""}|${nextRefreshAt ?? ""}`
  if (key !== serializedKey || !serializedJson || !serializedGzip) {
    const payload: DashboardData = {
      ...dashboardData,
      _meta: {
        stale,
        refreshing: isRefreshing,
        error: refreshError,
        nextRefresh: nextRefreshAt ? new Date(nextRefreshAt).toISOString() : null,
      },
    }
    serializedJson = Buffer.from(JSON.stringify(payload))
    serializedGzip = gzipSync(serializedJson, { level: 6 })
    serializedEtag = `"${createHash("sha1").update(serializedJson).digest("hex").slice(0, 16)}"`
    serializedKey = key
  }
  return { json: serializedJson, gzip: serializedGzip, etag: serializedEtag }
}

function invalidateCache() {
  serializedKey = ""
}

// Keep last-good arrays when an upstream returns nothing — a TradingView or
// Nitter blip used to blank whole categories until the next 15-min cycle.
function mergeKeepingLastGood(prev: DashboardData, next: Omit<DashboardData, "lastUpdated">): Omit<DashboardData, "lastUpdated"> {
  const keep = <T,>(n: T[] | undefined, p: T[] | undefined, min = 1) => (n && n.length >= min ? n : p ?? n ?? [])
  return {
    ...next,
    // Stocks under ~half the previous count is a partial TV failure, not reality.
    stocks: keep(next.stocks, prev.stocks, Math.max(1, Math.floor(prev.stocks.length * 0.5))),
    crypto: keep(next.crypto, prev.crypto),
    etfs: keep(next.etfs, prev.etfs),
    commodities: keep(next.commodities, prev.commodities),
    intel: keep(next.intel, prev.intel),
    intelHot: next.intel?.length ? next.intelHot : prev.intelHot ?? next.intelHot,
    // A failed options scan shouldn't wipe the board the user is reading.
    flow: next.flow?.length ? next.flow : prev.flow ?? next.flow,
    picks: next.picks?.length ? next.picks : prev.picks ?? next.picks,
  }
}

async function refreshData() {
  if (isRefreshing) return
  isRefreshing = true
  refreshError = null
  invalidateCache()
  const start = Date.now()

  try {
    const data = await fetchAllAssets()
    dashboardData = { ...mergeKeepingLastGood(dashboardData, data), lastUpdated: new Date().toISOString() }
    const saved = writeWarmCache(SNAPSHOT_FILE, dashboardData).catch(() => { /* ephemeral disk */ })
    recordSnapshot(dashboardData)
    await Promise.all([saved, syncHistory()])
    invalidateCache()
    const elapsed = ((Date.now() - start) / 1000).toFixed(1)
    console.log(
      `[${elapsed}s] Data refreshed: ${data.stocks.length} stocks, ${data.crypto.length} crypto, ${data.etfs.length} ETFs, ${data.commodities.length} commodities`
    )
  } catch (err) {
    refreshError = err instanceof Error ? err.message : String(err)
    console.error("Refresh failed:", refreshError)
  } finally {
    isRefreshing = false
    nextRefreshAt = Date.now() + REFRESH_MS
    invalidateCache()
  }
}

// ── API routes ─────────────────────────────────────────────────────────────

app.get("/api/dashboard", (req, res) => {
  const { json, gzip, etag } = getSerializedDashboard()
  res.vary("Accept-Encoding")
  res.setHeader("ETag", etag)
  res.setHeader("Cache-Control", "no-cache")
  if (req.headers["if-none-match"] === etag) {
    return res.status(304).end()
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  if (req.headers["accept-encoding"] && req.acceptsEncodings("gzip", "identity") === "gzip") {
    res.setHeader("Content-Encoding", "gzip")
    return res.send(gzip)
  }
  return res.send(json)
})

app.get("/api/market", (_req, res) => res.json(dashboardData.market))

app.get("/api/tweets", async (req, res) => {
  const symbol = req.query.symbol as string
  if (!symbol || symbol.length > 20) {
    return res.status(400).json({ error: "Invalid symbol" })
  }
  try {
    const result = await fetchTweetsForSymbol(symbol)
    res.json(result)
  } catch {
    res.status(500).json({ error: "Failed to fetch tweets", count: 0, tweets: [] })
  }
})

app.post("/api/insight", async (req, res) => {
  const body = req.body as Partial<ScreenerAsset>
  if (!body?.symbol || body.symbol.length > 20) {
    return res.status(400).json({ error: "Invalid asset" })
  }
  // Prefer the server's own copy so the prompt can't be stuffed by clients
  // and always reflects current scores/tags/mentions.
  const asset =
    [...dashboardData.stocks, ...dashboardData.crypto, ...dashboardData.etfs, ...dashboardData.commodities]
      .find((a) => a.symbol === body.symbol && (!body.category || a.category === body.category))
  if (!asset) return res.status(404).json({ error: "Unknown asset" })
  try {
    const recentIntel = (dashboardData.intel ?? []).filter((t) => t.symbols.includes(asset.symbol)).slice(0, 4)
    const insight = await generateInsight(asset, dashboardData.market, recentIntel)
    res.json({ insight })
  } catch {
    res.status(500).json({ error: "Insight generation failed" })
  }
})

// On-demand flow + catalyst for any symbol (the dashboard board only covers a
// shortlist, so the detail sheet needs its own path).
app.get("/api/flow", async (req, res) => {
  const symbol = String(req.query.symbol || "").toUpperCase()
  const category = String(req.query.category || "stocks")
  if (!symbol || symbol.length > 12 || !/^[A-Z0-9.-]+$/.test(symbol)) {
    return res.status(400).json({ error: "Invalid symbol" })
  }
  try {
    const flow = await fetchFlow(symbol, category)
    if (!flow) return res.json({ flow: null, catalyst: null, reason: "No listed options chain for this symbol." })
    const asset = [...dashboardData.stocks, ...dashboardData.crypto, ...dashboardData.etfs, ...dashboardData.commodities]
      .find((a) => a.symbol === symbol)
    const catalyst = await buildCatalystReport(symbol, {
      category,
      name: asset?.name ?? symbol,
      sector: asset?.sector,
      subsector: asset?.subsector,
      intel: dashboardData.intel ?? [],
      toSymbol: asset?.underlyingSymbol || symbol,
      trending: !!asset?.tags?.includes("trending"),
      flowPremium: flow.unusualPremium,
    }).catch(() => undefined)
    res.json({ flow, catalyst: catalyst ?? null })
  } catch {
    res.status(500).json({ error: "Flow lookup failed" })
  }
})

const SCORECARD_CATEGORIES = new Set<AssetCategory>(["stocks", "crypto", "etfs", "commodities"])

app.route("/api/scorecard").get(scorecard).post(scorecard)

// Scope compressed pages to the exact snapshot and asset filter. Eviction
// and snapshot replacement release the corresponding pages automatically.
const compressedPages = new WeakMap<ReturnType<typeof getScorecard>, Map<string, Promise<Buffer>>>()
const compressPage = promisify(gzip)

async function scorecard(req: express.Request, res: express.Response) {
  const category = String(req.query.category || "")
  if (category && !SCORECARD_CATEGORIES.has(category as AssetCategory)) {
    return res.status(400).json({ error: "Invalid category" })
  }
  res.setHeader("Cache-Control", "no-cache")
  const ids = req.method === "POST" ? req.body?.assetIds : undefined
  if (req.method === "POST" && (!Array.isArray(ids) || !ids.every((id) => typeof id === "string"))) {
    return res.status(400).json({ error: "Invalid asset IDs" })
  }
  const page = Number(req.query.page ?? 0)
  const tag = req.query.tag ?? ""
  if (!Number.isSafeInteger(page) || page < 0 || typeof tag !== "string") {
    return res.status(400).json({ error: "Invalid scorecard page or tag" })
  }
  await historyReady
  res.setHeader("X-History-Status", historyStatus().state)
  const sc = getScorecard((category || undefined) as AssetCategory | undefined, ids && new Set<string>(ids))
  const render = () => scorecardPage(sc, tag, page, new URL(req.originalUrl, "http://localhost").searchParams)
  res.vary("Accept-Encoding")
  if (!req.headers["accept-encoding"] || req.acceptsEncodings("gzip", "identity") !== "gzip") {
    return res.json(render())
  }
  let pages = compressedPages.get(sc)
  if (!pages) {
    pages = new Map()
    compressedPages.set(sc, pages)
  }
  const key = req.originalUrl
  let pending = pages.get(key)
  if (!pending) {
    pending = compressPage(JSON.stringify(render()), { level: 1 })
    if (pages.size >= 4) pages.delete(pages.keys().next().value!)
    pages.set(key, pending)
  }
  const body = await pending.catch(() => {
    pages.delete(key)
    return null
  })
  if (res.destroyed) return
  if (!body) return res.json(render())
  res.type("json").set("Content-Encoding", "gzip").send(body)
}

// Liveness must stay cheap and succeed while the initial feed is warming up.
app.get("/api/live", (_req, res) => res.set("Cache-Control", "no-store").status(200).end())

app.get("/api/health", (_req, res) => {
  res.set("Cache-Control", "no-store")
  const staleMs = Date.now() - new Date(dashboardData.lastUpdated).getTime()
  const healthy = dashboardData.stocks.length > 100 && staleMs < 60 * 60 * 1000
  res.status(healthy ? 200 : 503).json({
    ok: healthy,
    stocks: dashboardData.stocks.length,
    flow: dashboardData.flow?.length ?? 0,
    lastUpdated: dashboardData.lastUpdated,
    refreshing: isRefreshing,
    historyDays: historyDays(),
    history: historyStatus(),
  })
})

// ── Static frontend ────────────────────────────────────────────────────────

const distPath = path.resolve(__dirname, "../dist")
// Vite fingerprints these assets. Keep HTML revalidatable across deploys.
app.use("/assets", (req, res, next) => {
  if (!/^\/[\w.-]+\.(js|css)$/.test(req.path)) return next()
  res.vary("Accept-Encoding")
  const file = path.join(distPath, "assets", req.path + ".br")
  if (req.headers["accept-encoding"] && req.acceptsEncodings("br", "identity") === "br" && existsSync(file)) {
    res.type(path.extname(req.path))
    res.setHeader("Content-Encoding", "br")
    return res.sendFile(file, { maxAge: "1y", immutable: true })
  }
  next()
}, express.static(path.join(distPath, "assets"), { maxAge: "1y", immutable: true }))
app.use(express.static(distPath))

app.use((req, res, next) => {
  if (req.path.startsWith("/api") || req.path.includes(".")) return next()
  res.sendFile(path.join(distPath, "index.html"))
})

const PORT = parseInt(process.env.PORT || "3001")

// ── Startup + scheduled refresh ────────────────────────────────────────────
// Start listening immediately so the dev-server proxy works; refresh data in
// the background. The dashboard endpoint serves stale/cached data until the
// first refresh completes.

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
  console.log(`Frontend: http://localhost:${PORT}`)
  if (dashboardData.stocks.length > 0) {
    console.log(`Warm-started with ${dashboardData.stocks.length} cached stocks from disk`)
  }
})

const historyReady = startHistory()
historyReady.then(refreshData).then(() => {
  // Dev used to never refresh after boot, so long-running dev servers drifted
  // silently stale. Set DISABLE_REFRESH=1 to opt out.
  if (!process.env.DISABLE_REFRESH) setInterval(refreshData, REFRESH_MS)
})
