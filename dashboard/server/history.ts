// Daily snapshot history + forward-return scorecard for the screener's signal
// tags. One gzipped snapshot per New York trading date (overwritten by every
// refresh that day, so the last write approximates the close). The local
// directory is a cache when Cloudflare KV is configured.
import { HistoryKV, kvConfig } from "./history-kv.js"
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "fs"
import { gunzipSync, gzipSync } from "zlib"
import path from "path"
import { fileURLToPath } from "url"
import type { AssetCategory, DashboardData } from "./types.js"

// Resolved lazily: index.ts loads /etc/secrets/.env after this module is imported.
const historyDir = () =>
  process.env.HISTORY_DIR
    ? path.resolve(process.env.HISTORY_DIR)
    : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../data/history")

export const SIGNAL_TAGS = [
  "actionable",
  "coil",
  "loaded-spring",
  "quiet-coil",
  "accelerating",
  "momentum-leader",
  "breakout",
  "regime-aligned",
  "tight-base",
  "reversal-watch",
  "unusual-options",
  "intel-consensus",
  "trending",
  "rsi-oversold",
  "rsi-overbought",
  "extended-up",
  "extended-down",
] as const

const SIGNAL_SET = new Set<string>(SIGNAL_TAGS)

export const HORIZONS = [
  { key: "1w", label: "1W", days: 7 },
  { key: "1m", label: "1M", days: 30 },
  { key: "3m", label: "3M", days: 91 },
] as const

export type HorizonKey = (typeof HORIZONS)[number]["key"]

// Compact row: symbol, category, price, conviction, setup, signal tags.
export interface SnapshotRow {
  s: string
  c: AssetCategory
  p: number
  cv?: number
  su?: number
  t: string[]
}

export interface Snapshot {
  date: string
  rows: SnapshotRow[]
}

export interface HorizonStats {
  n: number
  avgReturn: number | null
  medianReturn: number | null
  hitRate: number | null
  open: { n: number; avgReturn: number | null; avgExcess: number | null }
  beatRate: number | null
  avgExcess: number | null
}

export interface SignalStats {
  tag: string
  entries: number
  horizons: Record<HorizonKey, HorizonStats>
  open: { n: number; avgReturn: number | null; avgExcess: number | null }
}

export interface SignalEntry {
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
  days: number
  firstDate: string | null
  lastDate: string | null
  horizons: { key: HorizonKey; label: string; days: number }[]
  signals: SignalStats[]
  recent: SignalEntry[]
}

const DAY_MS = 24 * 60 * 60 * 1000
// Snapshots further apart than this aren't "consecutive" (server was down),
// so a tag appearing across the gap isn't counted as a fresh entry.
const MAX_ENTRY_GAP_DAYS = 4
// How late an exit snapshot may be relative to the target horizon.
const EXIT_TOLERANCE_DAYS = 7
// Price ratios beyond this are feed glitches or symbol reuse, not returns.
const MAX_PRICE_RATIO = 15

const ratioReturn = (exit: number, entry: number): number | null => {
  const r = exit / entry
  return Number.isFinite(r) && r <= MAX_PRICE_RATIO && r >= 1 / MAX_PRICE_RATIO ? r - 1 : null
}

const nyDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" })

export function tradingDateKey(iso: string): string {
  return nyDate.format(new Date(iso))
}

const dayNum = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS

export function toSnapshot(data: DashboardData): Snapshot | null {
  if (!Date.parse(data.lastUpdated) || Date.parse(data.lastUpdated) < 1e12) return null
  const rows: SnapshotRow[] = []
  for (const a of [...data.stocks, ...data.crypto, ...data.etfs, ...data.commodities]) {
    if (a.price === undefined || !Number.isFinite(a.price) || a.price <= 0) continue
    rows.push({
      s: a.symbol,
      c: a.category,
      p: +a.price.toPrecision(8),
      cv: a.conviction,
      su: a.setupScore,
      t: (a.tags ?? []).filter((t) => SIGNAL_SET.has(t)),
    })
  }
  if (rows.length === 0) return null
  return { date: tradingDateKey(data.lastUpdated), rows }
}

// ── Store ──────────────────────────────────────────────────────────────────

let snapshots: Map<string, Snapshot> | null = null
const categoryMedians = new Map<string, number | null>()
const scorecardCache = new Map<string, Scorecard>()
// Bound user-defined filters independently of the four category views.
const filtered = new Map<string, Scorecard>()
const MAX_FILTERS = 8
const MAX_FILTER_ENTRIES = 10_000
let retainedEntries = 0

export function decodeSnapshot(bytes: Buffer): SnapshotRow[] {
  const rows = JSON.parse(gunzipSync(bytes, { maxOutputLength: 16 * 1024 * 1024 }).toString("utf8"))
  if (!Array.isArray(rows) || !rows.length || !rows.every(r =>
    r && typeof r.s === "string" && ["stocks", "crypto", "etfs", "commodities"].includes(r.c) &&
    Number.isFinite(r.p) && r.p > 0 && Array.isArray(r.t) && r.t.every((tag: unknown) => typeof tag === "string")
  )) throw new Error("Invalid snapshot")
  // Retired tags must not invalidate a whole historical day.
  for (const row of rows as SnapshotRow[]) {
    if (row.t.some(tag => !SIGNAL_SET.has(tag))) row.t = row.t.filter(tag => SIGNAL_SET.has(tag))
  }
  return rows
}

function load(): Map<string, Snapshot> {
  if (snapshots) return snapshots
  snapshots = new Map()
  try {
    const dir = historyDir()
    if (!existsSync(dir)) return snapshots
    // Tags repeat across assets and dates. Loaded snapshots are read-only.
    const tagSets = new Map<string, string[]>()
    for (const f of readdirSync(dir)) {
      const m = f.match(/^(\d{4}-\d{2}-\d{2})\.json\.gz$/)
      if (!m) continue
      try {
        const rows = decodeSnapshot(readFileSync(path.join(dir, f)))
        for (const row of rows) {
          const key = row.t.join(",")
          const tags = tagSets.get(key)
          if (tags) row.t = tags
          else tagSets.set(key, row.t)
        }
        snapshots.set(m[1], { date: m[1], rows })
      } catch {
        // Skip a corrupt day rather than losing the whole history.
      }
    }
  } catch {
    // Unreadable dir — start empty.
  }
  return snapshots
}

function invalidateScorecards() {
  categoryMedians.clear()
  scorecardCache.clear()
  filtered.clear()
  retainedEntries = 0
}

function cacheFile(date: string, bytes: Buffer) {
  try {
    const dir = historyDir()
    mkdirSync(dir, { recursive: true })
    const file = path.join(dir, date + ".json.gz")
    writeFileSync(file + ".tmp", bytes)
    renameSync(file + ".tmp", file)
  } catch {
    console.warn("Could not cache history locally", date)
  }
}

let kv: HistoryKV | undefined
let restored = false
let state: "local" | "misconfigured" | "syncing" | "synced" | "degraded" = "local"
let lastSaved: string | null = null
const pending = new Map<string, Buffer>()
let running: Promise<void> | undefined
let retry: NodeJS.Timeout | undefined
let retryDelay = 60_000

export function historyStatus() {
  return { state, lastSaved, pending: pending.size }
}

export async function startHistory() {
  try {
    const config = kvConfig()
    if (!config) return
    kv = new HistoryKV(config)
  } catch {
    state = "misconfigured"
    console.error("Incomplete history KV configuration")
    return
  }
  await syncHistory()
}

async function restore(store: HistoryKV) {
  const local = load()
  const dates = await store.dates()
  // Reuse immutable local days. Re-read the last day in case another
  // instance updated it after this instance stopped.
  const latest = [...dates].sort().at(-1)
  const missing = [...dates].filter(date => !local.has(date) || date === latest)
  let incomplete = false
  for await (const { date, bytes } of store.read(missing)) {
    // A fresh in-process observation always wins over a delayed KV read.
    if (pending.has(date) || date === lastSaved) continue
    try {
      if (!bytes) throw new Error("Missing value")
      const rows = decodeSnapshot(bytes)
      local.set(date, { date, rows })
      invalidateScorecards()
      cacheFile(date, bytes)
    } catch {
      incomplete = true
      console.warn("Could not restore history for", date)
    }
  }
  if (incomplete) throw new Error("Incomplete history restore")
  if (!lastSaved && latest) lastSaved = latest
  restored = true
}

async function synchronize(store: HistoryKV) {
  state = "syncing"
  if (!restored) {
    try {
      await restore(store)
    } catch {
      console.warn("History restore failed. Will retry.")
    }
  }
  // Coalesce refreshes by date and retain earlier days across midnight.
  for (const [date, bytes] of pending) {
    try {
      await store.write(date, bytes)
      if (!lastSaved || date > lastSaved) lastSaved = date
      if (pending.get(date) === bytes) pending.delete(date)
    } catch {
      console.warn("History upload failed for", date)
      break
    }
  }
  state = restored && !pending.size ? "synced" : "degraded"
}

export function syncHistory(): Promise<void> {
  if (!kv) return Promise.resolve()
  if (running) return running
  clearTimeout(retry)
  running = synchronize(kv).finally(() => {
    running = undefined
    if (state === "degraded") {
      // Keep a sustained outage below the free plan's daily request limits.
      retry = setTimeout(syncHistory, retryDelay).unref()
      retryDelay = Math.min(retryDelay * 2, 15 * 60_000)
    } else {
      retryDelay = 60_000
    }
  })
  return running
}

export function recordSnapshot(data: DashboardData): void {
  const snap = toSnapshot(data)
  if (!snap) return
  load().set(snap.date, snap)
  invalidateScorecards()
  const bytes = gzipSync(JSON.stringify(snap.rows))
  cacheFile(snap.date, bytes)
  if (kv) pending.set(snap.date, bytes)
}

export function historyDays(): number {
  return load().size
}

export function getScorecard(category?: AssetCategory, assetIds?: ReadonlySet<string>): Scorecard {
  if (assetIds) {
    const key = JSON.stringify([category, [...assetIds].sort()])
    const cached = filtered.get(key)
    if (cached) {
      filtered.delete(key)
      filtered.set(key, cached)
      return cached
    }
    const result = computeScorecard([...load().values()], category, assetIds, categoryMedians)
    if (result.recent.length > MAX_FILTER_ENTRIES) return result
    while (filtered.size >= MAX_FILTERS || retainedEntries + result.recent.length > MAX_FILTER_ENTRIES) {
      const [oldest, evicted] = filtered.entries().next().value!
      retainedEntries -= evicted.recent.length
      filtered.delete(oldest)
    }
    retainedEntries += result.recent.length
    filtered.set(key, result)
    return result
  }
  const key = category ?? "all"
  let sc = scorecardCache.get(key)
  if (!sc) {
    sc = computeScorecard([...load().values()], category, undefined, categoryMedians)
    scorecardCache.set(key, sc)
  }
  return sc
}

// ── Scorecard ──────────────────────────────────────────────────────────────

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

function median(xs: number[]): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

const pct = (x: number | null) => (x === null ? null : +(x * 100).toFixed(2))
const rate = (hits: number, n: number) => (n ? Math.round((hits / n) * 100) : null)

/**
 * A signal "entry" is the first snapshot where a symbol carries a tag it did
 * not carry in the previous (consecutive) snapshot. Each entry is scored by
 * its forward return over each horizon and by its excess over the median
 * same-category return across the same window, so a rising tide doesn't make
 * every signal look good.
 */
export function computeScorecard(
  input: Snapshot[], category?: AssetCategory, assetIds?: ReadonlySet<string>,
  baselineCache = new Map<string, number | null>(),
): Scorecard {
  const snaps = [...input]
    .map((s) => ({ ...s, rows: category ? s.rows.filter((r) => r.c === category) : s.rows }))
    .sort((a, b) => a.date.localeCompare(b.date))
  // Build only the category indexes used by this query. Symbol strings are
  // already available on the rows, so no per-lookup composite keys are needed.
  const indexes = snaps.map(() => new Map<AssetCategory, Map<string, SnapshotRow>>())
  function lookup(day: number, row: SnapshotRow) {
    let index = indexes[day].get(row.c)
    if (!index) {
      index = new Map()
      for (const r of snaps[day].rows) if (r.c === row.c) index.set(r.s, r)
      indexes[day].set(row.c, index)
    }
    return index.get(row.s)
  }
  const dayNums = snaps.map((s) => dayNum(s.date))
  const last = snaps.length - 1

  // First snapshot index on/after `target` days, within tolerance.
  const exitIndex = (fromIdx: number, days: number): number | null => {
    const target = dayNums[fromIdx] + days
    for (let j = fromIdx + 1; j < snaps.length; j++) {
      if (dayNums[j] >= target) return dayNums[j] - target <= EXIT_TOLERANCE_DAYS ? j : null
    }
    return null
  }

  const baseline = (cat: AssetCategory, i: number, j: number): number | null => {
    const k = `${cat}|${i}|${j}`
    if (baselineCache.has(k)) return baselineCache.get(k)!
    const rets: number[] = []
    for (const r of snaps[i].rows) {
      if (r.c !== cat) continue
      const exit = lookup(j, r)
      const ret = exit ? ratioReturn(exit.p, r.p) : null
      if (ret !== null) rets.push(ret)
    }
    const m = median(rets)
    baselineCache.set(k, m)
    return m
  }

  interface Acc { rets: number[]; excess: number[] }
  const acc = new Map<string, { entries: number; h: Record<string, Acc & { open: Acc & { n: number } }> }>()
  const recent: SignalEntry[] = []
  for (const tag of SIGNAL_TAGS) {
    acc.set(tag, { entries: 0, h: Object.fromEntries(HORIZONS.map((h) => [h.key, {
      rets: [], excess: [], open: { n: 0, rets: [], excess: [] },
    }])) })
  }

  for (let i = 1; i < snaps.length; i++) {
    if (dayNums[i] - dayNums[i - 1] > MAX_ENTRY_GAP_DAYS) continue
    const exits = HORIZONS.map(h => ({ ...h, j: exitIndex(i, h.days) }))
    const age = dayNums[last] - dayNums[i]
    for (const row of snaps[i].rows) {
      if (!row.t.length) continue
      // Restrict entries only, keeping the full category for the median benchmark.
      if (assetIds && !assetIds.has(`${row.c}:${row.s}`)) continue
      const prev = lookup(i - 1, row)
      if (!prev) continue
      const fresh = row.t.filter((t) => !prev.t.includes(t))
      if (!fresh.length) continue

      const latest = i < last ? lookup(last, row) : undefined
      const toDate = latest ? ratioReturn(latest.p, row.p) : null
      const base = latest ? baseline(row.c, i, last) : null
      const excessToDate = toDate !== null && base !== null ? toDate - base : null

      for (const tag of fresh) {
        const a = acc.get(tag)!
        a.entries++
        const matured: string[] = []
        for (const h of exits) {
          if (age < h.days) {
            const open = a.h[h.key].open
            open.n++
            const r = i === last ? 0 : toDate
            const e = i === last ? 0 : excessToDate
            if (r !== null) open.rets.push(r)
            if (e !== null) open.excess.push(e)
            continue
          }
          const j = h.j
          if (j === null) continue
          const exit = lookup(j, row)
          const ret = exit ? ratioReturn(exit.p, row.p) : null
          if (ret === null) continue
          matured.push(h.key)
          const b = baseline(row.c, i, j)
          a.h[h.key].rets.push(ret)
          if (b !== null) a.h[h.key].excess.push(ret - b)
        }
        recent.push({
          age,
          matured,
          tag,
          symbol: row.s,
          category: row.c,
          date: snaps[i].date,
          entryPrice: row.p,
          lastPrice: latest?.p ?? (i === last ? row.p : null),
          returnToDate: pct(toDate),
          excessToDate: pct(excessToDate),
        })
      }
    }
  }

  const signals: SignalStats[] = SIGNAL_TAGS.map((tag) => {
    const a = acc.get(tag)!
    const horizons = Object.fromEntries(
      HORIZONS.map((h) => {
        const { rets, excess, open } = a.h[h.key]
        return [h.key, {
          n: rets.length,
          open: { n: open.n, avgReturn: pct(mean(open.rets)), avgExcess: pct(mean(open.excess)) },
          avgReturn: pct(mean(rets)),
          medianReturn: pct(median(rets)),
          hitRate: rate(rets.filter((r) => r > 0).length, rets.length),
          beatRate: rate(excess.filter((e) => e > 0).length, excess.length),
          avgExcess: pct(mean(excess)),
        }]
      }),
    ) as Record<HorizonKey, HorizonStats>
    return {
      tag,
      entries: a.entries,
      horizons,
      open: horizons["1w"].open,
    }
  })

  recent.sort((a, b) => b.date.localeCompare(a.date) || a.tag.localeCompare(b.tag) || a.symbol.localeCompare(b.symbol))

  return {
    days: snaps.length,
    firstDate: snaps[0]?.date ?? null,
    lastDate: snaps[last]?.date ?? null,
    horizons: HORIZONS.map((h) => ({ ...h })),
    signals,
    recent,
  }
}

// Keep the cached scorecard independent of the selected tag and page.
export function scorecardPage(sc: Scorecard, tag: string, page: number, query = new URLSearchParams()) {
  const search = query.get("search")?.trim().toUpperCase()
  const status = query.get("status")
  const horizon = sc.horizons.find((h) => h.key === query.get("horizon")) ?? sc.horizons[0]
  const sort = query.get("sort")
  const direction = query.get("asc") === "1" ? 1 : -1
  // Already newest first. Slice this page directly without copying all entries.
  const ordered = !sort || (sort === "date" && direction === -1)
  const entries = ordered && !tag && !search && !status ? sc.recent : sc.recent.filter((e) => {
    if (tag && tag !== e.tag) return false
    if (search && !e.symbol.toUpperCase().includes(search)) return false
    switch (status) {
      case "open": return e.age < horizon.days
      case "matured": return e.matured.includes(horizon.key)
      case "winners": return (e.returnToDate ?? 0) > 0
      case "losers": return (e.returnToDate ?? 0) < 0
      default: return true
    }
  })
  const field = ordered ? null : sort
  switch (field) {
    case "symbol": case "tag": case "date": case "age":
    case "entryPrice": case "lastPrice": case "returnToDate": case "excessToDate":
      entries.sort((a, b) => {
        const x = a[field], y = b[field]
        if (x === y) return 0
        if (x === null) return 1
        if (y === null) return -1
        return x < y ? -direction : direction
      })
  }
  const pageSize = 60
  const start = page * pageSize
  return {
    ...sc,
    oldestAge: sc.recent.at(-1)?.age ?? 0,
    recent: entries.slice(start, start + pageSize),
    recentTotal: entries.length,
    pageSize,
  }
}
