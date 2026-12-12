import type { AssetCategory, CatalystReport, DashboardData, MarketRegime, NitterResult, OptionsFlow, Scorecard, ScreenerAsset } from "../types"

const BASE_URL = "/api"
const SNAPSHOT_STORAGE_KEY = "breakingout_dashboard_snapshot_v1"

// ── Local-first dashboard snapshot cache ───────────────────────────────────

export function loadCachedDashboard(): DashboardData | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DashboardData
    if (parsed && Array.isArray(parsed.stocks) && parsed.market) return parsed
  } catch {
    // Ignore corrupt or quota-exceeded storage
  }
  return null
}

export function saveCachedDashboard(data: DashboardData): void {
  try {
    if (data.stocks.length === 0) return
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Ignore quota errors
  }
}

// ── In-memory TTL + in-flight deduplication cache ──────────────────────────

interface CacheEntry<T> {
  value: T
  expires: number
}

const memCache = new Map<string, CacheEntry<unknown>>()
const inflight = new Map<string, Promise<unknown>>()

async function cachedRequest<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const hit = memCache.get(key) as CacheEntry<T> | undefined
  if (hit && hit.expires > Date.now()) return hit.value

  const existing = inflight.get(key) as Promise<T> | undefined
  if (existing) return existing

  const p = fetcher()
    .then((val) => {
      memCache.set(key, { value: val, expires: Date.now() + ttlMs })
      return val
    })
    .finally(() => {
      inflight.delete(key)
    })

  inflight.set(key, p)
  return p
}

// ── Core API calls ─────────────────────────────────────────────────────────

export async function fetchDashboard(): Promise<DashboardData> {
  const res = await fetch(`${BASE_URL}/dashboard`)
  if (!res.ok) throw new Error("Failed to fetch dashboard")
  const data = (await res.json()) as DashboardData
  saveCachedDashboard(data)
  return data
}

export async function fetchMarket(): Promise<MarketRegime> {
  const res = await fetch(`${BASE_URL}/market`)
  if (!res.ok) throw new Error("Failed to fetch market")
  return res.json()
}

export async function fetchTweets(symbol: string): Promise<NitterResult> {
  const key = `tweets:${symbol.toUpperCase()}`
  return cachedRequest(key, 5 * 60 * 1000, async () => {
    const res = await fetch(`${BASE_URL}/tweets?symbol=${encodeURIComponent(symbol)}`)
    if (!res.ok) throw new Error("Failed to fetch tweets")
    return res.json()
  })
}

export interface FlowResponse {
  flow: OptionsFlow | null
  catalyst: CatalystReport | null
  reason?: string
}

export async function fetchFlowDetail(symbol: string, category: string): Promise<FlowResponse> {
  const key = `flow:${category}:${symbol.toUpperCase()}`
  return cachedRequest(key, 5 * 60 * 1000, async () => {
    const res = await fetch(
      `${BASE_URL}/flow?symbol=${encodeURIComponent(symbol)}&category=${encodeURIComponent(category)}`,
    )
    if (!res.ok) throw new Error("Failed to fetch options flow")
    return res.json()
  })
}

export async function fetchInsight(asset: ScreenerAsset): Promise<{ insight: string }> {
  const key = `insight:${asset.category}:${asset.symbol.toUpperCase()}`
  return cachedRequest(key, 15 * 60 * 1000, async () => {
    const res = await fetch(`${BASE_URL}/insight`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Server looks the asset up itself — send only the identity.
      body: JSON.stringify({ symbol: asset.symbol, category: asset.category }),
    })
    if (!res.ok) throw new Error("Failed to fetch insight")
    return res.json()
  })
}

export async function fetchScorecard(category?: AssetCategory, body?: string, query = ""): Promise<Scorecard> {
  const qs = new URLSearchParams(query)
  if (category) qs.set("category", category)
  const res = await fetch(`${BASE_URL}/scorecard?${qs}`, body ? {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  } : undefined)
  if (!res.ok) throw new Error("Failed to fetch scorecard")
  return res.json()
}
