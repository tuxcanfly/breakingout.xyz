import { useEffect, useMemo, useState } from "react"
import { Target, RefreshCw, Star } from "lucide-react"
import type { AssetCategory, Scorecard, ScorecardHorizonKey, ScorecardSignal, ScreenerAsset } from "../types"
import { fetchScorecard } from "../lib/api"
import "./SignalScorecard.css"
import { PRESETS } from "../lib/presets"

interface Props {
  category?: AssetCategory
  assets: ScreenerAsset[]
  filtered: boolean
  lastUpdated: string
  starred: ReadonlySet<string>
  onToggleStar: (symbol: string) => void
  onPickAsset: (asset: ScreenerAsset) => void
}

const EXTRA_LABELS: Record<string, string> = {
  "intel-consensus": "Intel consensus",
  "rsi-overbought": "RSI overbought",
}

const tagLabel = (tag: string) => PRESETS.find((p) => p.id === tag)?.label ?? EXTRA_LABELS[tag] ?? tag

function fmtPct(v: number | null | undefined, signed = true) {
  if (v === null || v === undefined) return "—"
  return `${signed && v > 0 ? "+" : ""}${v.toFixed(1)}%`
}

const tone = (v: number | null | undefined) =>
  v === null || v === undefined ? "var(--sol-base1)" : v > 0 ? "var(--sol-green)" : v < 0 ? "var(--sol-red)" : "var(--sol-base01)"

const rateTone = (v: number | null | undefined) =>
  v === null || v === undefined ? "var(--sol-base1)" : v >= 55 ? "var(--sol-green)" : v <= 45 ? "var(--sol-red)" : "var(--sol-base01)"

type Sort = { key: string; asc: boolean }
type Column = [key: string, label: string, hint: string]

function Headers({ columns, sort, change }: { columns: Column[]; sort: Sort; change: (s: Sort) => void }) {
  return columns.map(([key, label, hint]) => {
    const active = sort.key === key
    const asc = active ? !sort.asc : ["symbol", "tag", "signal"].includes(key)
    return (
      <th key={key} aria-sort={active ? sort.asc ? "ascending" : "descending" : "none"}>
        <button title={hint} onClick={() => change({ key, asc })}>
          {label} <span aria-hidden>{active ? sort.asc ? "↑" : "↓" : "↕"}</span>
        </button>
      </th>
    )
  })
}

const entryColumns: Column[] = [
  ["symbol", "Symbol", "Open ticker details"],
  ["tag", "Signal", "Tag gained on the entry date"],
  ["date", "Date", "Entry date in New York"],
  ["entryPrice", "Entry", "Price on the entry date"],
  ["lastPrice", "Latest", "Price at the latest snapshot"],
  ["age", "Age", "Calendar days since entry"],
  ["returnToDate", "Return", "Return from entry to latest snapshot"],
  ["excessToDate", "Excess", "Return to date minus category median"],
]

const price = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 6, minimumSignificantDigits: 3 })
const historyLabels: Record<string, string> = {
  local: "Local history only · ephemeral storage can reset on deploy",
  misconfigured: "KV settings incomplete · local history only",
  syncing: "Syncing history…",
  synced: "KV synced",
  degraded: "KV sync failed · retrying · history may be incomplete",
}

const defaults = { tag: "", page: 0, search: "", status: "", sort: "date", asc: "0" }

export function SignalScorecard({ category, assets, filtered, lastUpdated, starred, onToggleStar, onPickAsset }: Props) {
  const [result, setData] = useState<Scorecard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [horizon, setHorizon] = useState<ScorecardHorizonKey>("1m")
  const [reloadKey, setReloadKey] = useState(0)
  const body = useMemo(() => filtered
    ? JSON.stringify({ assetIds: assets.map((a) => `${a.category}:${a.symbol}`).sort() })
    : undefined, [assets, filtered])
  const scope = `${category ?? "all"}|${body ?? ""}`
  const [selection, setSelection] = useState({ ...defaults, scope })
  if (selection.scope !== scope) setSelection({ ...defaults, scope })
  const { tag: selectedTag, page, search, status, sort, asc } = selection
  const update = (patch: Partial<typeof defaults>) => setSelection((prev) => ({ ...prev, page: 0, ...patch }))
  const entryHorizon = status === "open" || status === "matured" ? horizon : ""
  const query = new URLSearchParams({ tag: selectedTag, page: String(page), search, status, sort, asc, horizon: entryHorizon }).toString()
  const requestKey = JSON.stringify([scope, lastUpdated, reloadKey, query])
  const loading = loadedKey !== requestKey
  const [loadedScope, setLoadedScope] = useState("")
  const data = loadedScope === scope ? result : null
  const [signalSort, setSignalSort] = useState<Sort | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const run = () => fetchScorecard(category, body, query, controller.signal)
      .then((d) => {
        if (controller.signal.aborted) return
        setLoadedScope(scope)
        setData(d)
        setError(null)
      })
      .catch((e: unknown) => !controller.signal.aborted && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !controller.signal.aborted && setLoadedKey(requestKey))
    const timer = search ? window.setTimeout(run, 150) : undefined
    if (!search) void run()
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [category, body, scope, query, requestKey, search])

  const rows = data?.signals.filter((s) => s.entries > 0) ?? []
  const sum = (get: (signal: ScorecardSignal) => number) => rows.reduce((total, s) => total + get(s), 0)
  const entries = sum((s) => s.entries)
  const matured = sum((s) => s.horizons[horizon].n)
  const open = sum((s) => s.horizons[horizon].open.n)
  const meta = data?.horizons.find((h) => h.key === horizon)
  const remaining = (meta?.days ?? 0) - (data?.oldestAge ?? 0)
  const columns: Column[] = [
    ["signal", "Signal", "Select a row to filter recent entries"],
    ["entries", "Entries", "All recorded starts of this signal"],
    ["open", "Open", "Entries younger than the selected horizon"],
    ["live", "Open avg", "Mean return to date of open entries"],
    ["edge", "Open excess", "Mean excess return to date of open entries"],
  ]
  if (matured) columns.push(
    ["n", "Matured", "Entries with a valid exit price at the selected horizon"],
    ["avgReturn", "Avg", "Mean return at the selected horizon"],
    ["medianReturn", "Median", "Median return at the selected horizon"],
    ["hitRate", "Hit", "Share of positive returns"],
    ["beatRate", "Beat", "Share beating the category median"],
    ["avgExcess", "Excess", "Mean return above the category median"],
  )
  const order = signalSort && columns.some(([key]) => key === signalSort.key)
    ? signalSort : { key: matured ? "avgExcess" : "edge", asc: false }
  const metrics = (s: ScorecardSignal): Record<string, number | string | null> => {
    const { open, ...stats } = s.horizons[horizon]
    return { signal: tagLabel(s.tag), entries: s.entries, open: open.n, live: open.avgReturn, edge: open.avgExcess, ...stats }
  }
  rows.sort((a, b) => {
    const x = metrics(a)[order.key], y = metrics(b)[order.key]
    if (x === y) return b.entries - a.entries
    if (x === null) return 1
    if (y === null) return -1
    return (x < y ? -1 : 1) * (order.asc ? 1 : -1)
  })

  const assetsByKey = useMemo(() => new Map(assets.map((a) => [`${a.category}:${a.symbol.toUpperCase()}`, a])), [assets])

  const recent = data?.recent ?? []

  return (
    <div className="sc space-y-3 animate-fadeIn">
      <div
        className="rounded-lg border px-3 py-2.5 flex items-center justify-between flex-wrap gap-2"
        style={{ backgroundColor: "var(--sol-base2)", borderColor: "var(--sol-base1)" }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: "var(--sol-base02)", fontSize: "12px" }}>
            <Target size={14} style={{ color: "var(--sol-blue)" }} />
            Signal Scorecard
          </span>
          <div className="inline-flex rounded-md p-0.5 border" style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)" }}>
            {(data?.horizons ?? []).map((h) => (
              <button
                key={h.key}
                type="button"
                onClick={() => { setHorizon(h.key); update({}) }}
                className="px-2.5 py-0.5 rounded font-semibold uppercase cursor-pointer transition-colors"
                style={{
                  fontSize: "10px",
                  letterSpacing: "0.04em",
                  backgroundColor: horizon === h.key ? "var(--sol-blue)" : "transparent",
                  color: horizon === h.key ? "#fff" : "var(--sol-base01)",
                }}
              >
                {h.label}
              </button>
            ))}
          </div>
          <span style={{ color: "var(--sol-base01)", fontSize: "11px" }}>
            {data?.firstDate
              ? `${data.days} daily snapshot${data.days === 1 ? "" : "s"} · ${data.firstDate} → ${data.lastDate}`
              : "No history yet"}
            {category ? ` · ${category}` : ""}
            {filtered && ` · ${assets.length} matching asset${assets.length === 1 ? "" : "s"}`}
          </span>
          {data?.historyStatus && (
            <span role="status" style={{ color: data.historyStatus === "synced" ? "var(--sol-green)" : "var(--sol-orange)" }}>
              {historyLabels[data.historyStatus]}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer"
          style={{ fontSize: "11px", color: "var(--sol-base01)", borderColor: "var(--sol-base1)" }}
          title="Reload scorecard"
        >
          <RefreshCw size={11} className={loading ? "animate-spin" : ""} /> Reload
        </button>
      </div>

      {error && !loading && <div role="alert">{error}. Try Reload.</div>}
      {data && (
        <section className="sc-panel">
          <div className="grid grid-cols-2 sm:grid-cols-5">
            {[
              ["Signals", rows.length], ["Entries", entries], [`Open · ${meta?.label}`, open],
              [`Matured · ${meta?.label}`, matured],
              [matured ? "Matured share" : `First ${meta?.label} target`, matured ? `${Math.round(matured / entries * 100)}%`
                : !entries ? "—" : remaining > 0 ? `In ${remaining}d` : "Awaiting price"],
            ].map(([label, value]) => (
              <div className="px-3 py-2" key={label}>
                <div className="uppercase tracking-wide text-[10px]">{label}</div>
                <strong className="text-lg tabular-nums">{value}</strong>
              </div>
            ))}
          </div>
          {!matured && entries > 0 && (
            <div className="sc-rule px-3 py-2">
              <div className="grid gap-4 sm:grid-cols-3">
                {data.horizons.map((h) => (
                  <div key={h.key} className="flex items-center gap-2">
                    <b>{h.label}</b>
                    <progress aria-label={h.label} value={Math.min(data.oldestAge, h.days)} max={h.days} />
                    {Math.min(data.oldestAge, h.days)}/{h.days}d
                  </div>
                ))}
              </div>
              <p className="mt-1">Oldest entry as of {data.lastDate}. Results need a valid price on or after the target date.</p>
            </div>
          )}
        </section>
      )}
      <section className="sc-panel overflow-x-auto">
        <table>
          <thead><tr><Headers columns={columns} sort={order} change={setSignalSort} /></tr></thead>
          <tbody>
            {!rows.length && <tr><td colSpan={columns.length}>
              {loading ? "Loading…" : error ? "Results unavailable" : data && data.days < 2
                ? "Waiting for a second daily snapshot to detect new signals." : "No signal entries recorded yet."}
            </td></tr>}
            {rows.map((s) => {
              const active = selectedTag === s.tag
              const values = metrics(s)
              return (
                <tr key={s.tag} className={active ? "sc-selected" : ""}
                  onClick={() => update({ tag: active ? "" : s.tag })}>
                  <td><button aria-pressed={active} className="font-semibold">{tagLabel(s.tag)}</button></td>
                  {columns.slice(1).map(([key]) => {
                    const v = values[key] as number | null
                    if (["entries", "n", "open"].includes(key)) return <td key={key}>{v}</td>
                    const rate = key === "hitRate" || key === "beatRate"
                    const color = rate ? rateTone(v) : tone(v)
                    const strength = v === null ? 0 : Math.min(Math.abs(rate ? v - 50 : v * 3), 15)
                    return (
                      <td key={key} style={{ color, background: `color-mix(in srgb, currentColor ${strength}%, transparent)` }}>
                        {rate && v !== null ? <>{v}%<div className="sc-bar"><div style={{ width: `${v}%` }} /></div></> : fmtPct(v)}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="sc-rule px-3 py-2">Select a signal to filter entries. Open returns run through the latest snapshot. Excess compares each return with its category median.</p>
      </section>
      <section className="sc-panel" aria-busy={loading}>
        <div className="flex items-center flex-wrap gap-2 px-3 py-2">
          <strong>Recent entries{selectedTag && ` · ${tagLabel(selectedTag)}`}</strong>
          {selectedTag && <button className="sc-link" onClick={() => update({ tag: "" })}>Show all</button>}
          <span>Returns to date</span>
          <input type="search" aria-label="Search entries" placeholder="Search symbol" className="sm:ml-auto"
            value={search} onChange={(e) => update({ search: e.target.value })} />
          <select aria-label="Entry filter" value={status} onChange={(e) => update({ status: e.target.value })}>
            <option value="">All entries</option>
            <option value="open">Open · {meta?.label}</option>
            <option value="matured">Matured · {meta?.label}</option>
            <option value="winners">Winners to date</option>
            <option value="losers">Losers to date</option>
          </select>
          {data && (
            <div className="flex items-center gap-2">
              {data.recentTotal > data.pageSize && <button className="sc-link" disabled={!page || loading}
                onClick={() => update({ page: page - 1 })}>Previous</button>}
              <span aria-live="polite">{loading ? "Loading…" : data.recentTotal
                ? `${page * data.pageSize + 1}–${page * data.pageSize + recent.length} of ${data.recentTotal}` : "0 entries"}</span>
              {data.recentTotal > data.pageSize && <button className="sc-link" disabled={(page + 1) * data.pageSize >= data.recentTotal || loading}
                onClick={() => update({ page: page + 1 })}>Next</button>}
            </div>
          )}
        </div>
        <div className="overflow-auto max-h-[65vh]">
          <table className="sc-entries">
            <thead><tr>
              <th aria-label="Starred" />
              <Headers columns={entryColumns} sort={{ key: sort, asc: asc === "1" }}
                change={(s) => update({ sort: s.key, asc: s.asc ? "1" : "0" })} />
            </tr></thead>
            <tbody className={loading ? "opacity-50" : ""}>
              {!loading && (error || !recent.length) && <tr><td colSpan={9}>{error ? "Entries unavailable" : "No matching entries."}</td></tr>}
              {!error && recent.map((e) => {
                const asset = assetsByKey.get(`${e.category}:${e.symbol.toUpperCase()}`)
                const marked = starred.has(e.symbol)
                return (
                  <tr key={`${e.tag}:${e.category}:${e.symbol}:${e.date}`}>
                    <td><button aria-label={`${marked ? "Unstar" : "Star"} ${e.symbol}`} aria-pressed={marked}
                      onClick={() => onToggleStar(e.symbol)}>
                      <Star size={14} color={marked ? "var(--sol-yellow)" : "currentColor"} fill={marked ? "var(--sol-yellow)" : "none"} />
                    </button></td>
                    <td><button className="sc-link font-bold" disabled={!asset} onClick={() => asset && onPickAsset(asset)}>{e.symbol}</button></td>
                    <td>{tagLabel(e.tag)}</td>
                    <td>{e.date}</td>
                    <td>{price.format(e.entryPrice)}</td>
                    <td>{e.lastPrice === null ? "—" : price.format(e.lastPrice)}</td>
                    <td>{e.age ? `${e.age}d` : "NEW"}</td>
                    <td style={{ color: tone(e.returnToDate) }}>{fmtPct(e.returnToDate)}</td>
                    <td style={{ color: tone(e.excessToDate) }}>{fmtPct(e.excessToDate)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
