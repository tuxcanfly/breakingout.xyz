import { useEffect, useMemo, useState } from "react"
import { Target, RefreshCw } from "lucide-react"
import type { AssetCategory, Scorecard, ScorecardHorizonKey, ScorecardSignal, ScreenerAsset } from "../types"
import { fetchScorecard } from "../lib/api"
import { PRESETS } from "../lib/presets"

interface Props {
  category?: AssetCategory
  assets: ScreenerAsset[]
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

export function SignalScorecard({ category, assets, onPickAsset }: Props) {
  const [data, setData] = useState<Scorecard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [horizon, setHorizon] = useState<ScorecardHorizonKey>("1m")
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const requestKey = `${category ?? "all"}|${reloadKey}`
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let cancelled = false
    fetchScorecard(category)
      .then((d) => {
        if (cancelled) return
        setData(d)
        setError(null)
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelled && setLoadedKey(requestKey))
    return () => {
      cancelled = true
    }
  }, [category, requestKey])

  const rows = useMemo(() => {
    if (!data) return []
    const key = (s: ScorecardSignal) => s.horizons[horizon].avgExcess ?? s.open.avgExcess ?? -Infinity
    return [...data.signals]
      .filter((s) => s.entries > 0)
      .sort((a, b) => key(b) - key(a) || b.entries - a.entries)
  }, [data, horizon])

  const assetsByKey = useMemo(() => new Map(assets.map((a) => [`${a.category}:${a.symbol.toUpperCase()}`, a])), [assets])

  const recent = useMemo(
    () => (data?.recent ?? []).filter((e) => !selectedTag || e.tag === selectedTag).slice(0, 60),
    [data, selectedTag],
  )

  const horizonMeta = data?.horizons.find((h) => h.key === horizon)
  const matured = rows.reduce((n, s) => n + s.horizons[horizon].n, 0)

  return (
    <div className="space-y-3 animate-fadeIn">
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
                onClick={() => setHorizon(h.key)}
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
          </span>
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

      <div style={{ color: "var(--sol-base01)", fontSize: "11px" }}>
        An <b>entry</b> is the first daily snapshot where a name gains a tag. Returns are measured from that day's price;{" "}
        <b>excess</b> and <b>beat</b> compare each entry to the median return of all {category ?? "same-category"} assets over the same
        window. Signals still inside the horizon count as <b>open</b> with their return to date.
      </div>

      {error && (
        <div className="rounded-md border px-3 py-2" style={{ borderColor: "var(--sol-red)", color: "var(--sol-red)", fontSize: "12px" }}>
          {error}
        </div>
      )}

      {data && matured === 0 && (
        <div
          className="rounded-md border px-3 py-2"
          style={{ borderColor: "var(--sol-yellow)", backgroundColor: "rgba(181,137,0,0.08)", color: "var(--sol-base00)", fontSize: "12px" }}
        >
          {data.days < 2
            ? "History is building — the server saves one snapshot per trading day, and entries appear from the second day."
            : `No ${horizonMeta?.label ?? ""} results yet: entries need ${horizonMeta?.days ?? "?"} days to mature. Open signals show return to date below.`}
        </div>
      )}

      <div className="rounded-lg border overflow-x-auto" style={{ borderColor: "var(--sol-base1)", backgroundColor: "var(--sol-base3)" }}>
        <table className="w-full tabular-nums" style={{ fontSize: "12px" }}>
          <thead>
            <tr style={{ color: "var(--sol-base01)", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              <th className="text-left px-3 py-2">Signal</th>
              <th className="text-right px-2 py-2" title="Total entries across history">Entries</th>
              <th className="text-right px-2 py-2" title={`Entries with a ${horizonMeta?.label} exit price`}>Matured</th>
              <th className="text-right px-2 py-2">Avg</th>
              <th className="text-right px-2 py-2">Median</th>
              <th className="text-right px-2 py-2" title="Share of entries with a positive return">Hit</th>
              <th className="text-right px-2 py-2" title="Share of entries that beat the category median">Beat</th>
              <th className="text-right px-2 py-2" title="Average return minus category median">Excess</th>
              <th className="text-right px-2 py-2" title="Entries younger than 1W">Open</th>
              <th className="text-right px-3 py-2" title="Open entries: average excess to date">Open excess</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={10} className="px-3 py-6 text-center" style={{ color: "var(--sol-base1)" }}>
                  {loading ? "Loading…" : "No signal entries recorded yet."}
                </td>
              </tr>
            )}
            {rows.map((s) => {
              const h = s.horizons[horizon]
              const active = selectedTag === s.tag
              return (
                <tr
                  key={s.tag}
                  onClick={() => setSelectedTag(active ? null : s.tag)}
                  className="border-t cursor-pointer transition-colors"
                  style={{ borderColor: "var(--sol-base2)", backgroundColor: active ? "rgba(38,139,210,0.08)" : undefined }}
                  title="Click to filter recent entries"
                >
                  <td className="px-3 py-1.5 font-semibold" style={{ color: "var(--sol-base02)" }}>{tagLabel(s.tag)}</td>
                  <td className="text-right px-2 py-1.5" style={{ color: "var(--sol-base00)" }}>{s.entries}</td>
                  <td className="text-right px-2 py-1.5" style={{ color: "var(--sol-base00)" }}>{h.n}</td>
                  <td className="text-right px-2 py-1.5" style={{ color: tone(h.avgReturn) }}>{fmtPct(h.avgReturn)}</td>
                  <td className="text-right px-2 py-1.5" style={{ color: tone(h.medianReturn) }}>{fmtPct(h.medianReturn)}</td>
                  <td className="text-right px-2 py-1.5" style={{ color: rateTone(h.hitRate) }}>{h.hitRate === null ? "—" : `${h.hitRate}%`}</td>
                  <td className="text-right px-2 py-1.5" style={{ color: rateTone(h.beatRate) }}>{h.beatRate === null ? "—" : `${h.beatRate}%`}</td>
                  <td className="text-right px-2 py-1.5 font-bold" style={{ color: tone(h.avgExcess) }}>{fmtPct(h.avgExcess)}</td>
                  <td className="text-right px-2 py-1.5" style={{ color: "var(--sol-base00)" }}>{s.open.n}</td>
                  <td className="text-right px-3 py-1.5" style={{ color: tone(s.open.avgExcess) }}>{fmtPct(s.open.avgExcess)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="rounded-lg border" style={{ borderColor: "var(--sol-base1)", backgroundColor: "var(--sol-base3)" }}>
        <div className="flex items-center justify-between px-3 py-2 border-b" style={{ borderColor: "var(--sol-base2)" }}>
          <span className="font-bold" style={{ color: "var(--sol-base02)", fontSize: "12px" }}>
            Recent entries{selectedTag ? ` · ${tagLabel(selectedTag)}` : ""}
          </span>
          {selectedTag && (
            <button type="button" onClick={() => setSelectedTag(null)} className="cursor-pointer" style={{ fontSize: "11px", color: "var(--sol-blue)" }}>
              Show all
            </button>
          )}
        </div>
        {recent.length === 0 ? (
          <div className="px-3 py-4 text-center" style={{ color: "var(--sol-base1)", fontSize: "12px" }}>
            No entries yet.
          </div>
        ) : (
          <div className="grid gap-x-4 px-3 py-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
            {recent.map((e) => {
              const asset = assetsByKey.get(`${e.category}:${e.symbol.toUpperCase()}`)
              return (
                <div
                  key={`${e.tag}:${e.category}:${e.symbol}:${e.date}`}
                  className="flex items-center gap-2 py-1 border-b tabular-nums"
                  style={{ borderColor: "var(--sol-base2)", fontSize: "12px" }}
                >
                  <button
                    type="button"
                    disabled={!asset}
                    onClick={() => asset && onPickAsset(asset)}
                    className="font-bold"
                    style={{ color: asset ? "var(--sol-blue)" : "var(--sol-base01)", cursor: asset ? "pointer" : "default", minWidth: 56, textAlign: "left" }}
                  >
                    {e.symbol}
                  </button>
                  <span className="truncate flex-1" style={{ color: "var(--sol-base01)", fontSize: "11px" }}>
                    {tagLabel(e.tag)} · {e.date.slice(5)}
                  </span>
                  {e.date === data?.lastDate ? (
                    <span style={{ color: "var(--sol-blue)", fontSize: "10px", fontWeight: 700 }}>NEW</span>
                  ) : (
                    <>
                      <span style={{ color: tone(e.returnToDate) }} title="Return since entry">{fmtPct(e.returnToDate)}</span>
                      <span style={{ color: tone(e.excessToDate), fontSize: "10px", minWidth: 44, textAlign: "right" }} title="Excess vs category median">
                        {fmtPct(e.excessToDate)}
                      </span>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
