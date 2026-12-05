import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import type { ScreenerAsset } from "../types"
import { PRESETS } from "../lib/presets"
import {
  Search,
  Layers,
  Radio,
  Sparkles,
  Star,
  LayoutList,
  X,
  CornerDownLeft,
  Target,
} from "lucide-react"

export interface CommandItem {
  id: string
  group: "Actions" | "Presets" | "Themes" | "Assets"
  label: string
  sub?: string
  badge?: string
  badgeColor?: string
  icon: React.ReactNode
  run: () => void
}

interface Props {
  open: boolean
  onClose: () => void
  assets: ScreenerAsset[]
  onPickAsset: (asset: ScreenerAsset) => void
  onSelectPreset: (id: string) => void
  onSelectTheme: (theme: string, subtheme?: string) => void
  onSwitchView: (view: "screener" | "themes" | "scorecard") => void
  onToggleIntel: () => void
  onToggleStarred: () => void
  onToggleDense: () => void
  onClearFilters: () => void
}

export function CommandPalette({
  open,
  onClose,
  assets,
  onPickAsset,
  onSelectPreset,
  onSelectTheme,
  onSwitchView,
  onToggleIntel,
  onToggleStarred,
  onToggleDense,
  onClearFilters,
}: Props) {
  const [query, setQuery] = useState("")
  const [activeIdx, setActiveIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [open])

  const uniqueThemes = useMemo(() => {
    const map = new Map<string, { theme: string; subtheme?: string; count: number }>()
    for (const a of assets) {
      if (a.theme) {
        const k = `t:${a.theme}`
        const e = map.get(k)
        if (e) e.count++
        else map.set(k, { theme: a.theme, count: 1 })
      }
      if (a.subtheme && a.subtheme !== a.theme) {
        const k = `s:${a.theme}:${a.subtheme}`
        const e = map.get(k)
        if (e) e.count++
        else map.set(k, { theme: a.theme || a.sector, subtheme: a.subtheme, count: 1 })
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count)
  }, [assets])

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase()
    const out: CommandItem[] = []

    const actions: CommandItem[] = [
      {
        id: "act-screener",
        group: "Actions",
        label: "Go to Screener Table",
        sub: "View & filter all assets",
        badge: "g",
        icon: <LayoutList size={13} />,
        run: () => onSwitchView("screener"),
      },
      {
        id: "act-themes",
        group: "Actions",
        label: "Go to Themes Classifier",
        sub: "Dynamic themes & sub-themes scatter plot",
        badge: "t",
        icon: <Layers size={13} />,
        run: () => onSwitchView("themes"),
      },
      {
        id: "act-scorecard",
        group: "Actions",
        label: "Go to Signal Scorecard",
        sub: "Forward returns after each signal tag fires",
        badge: "c",
        icon: <Target size={13} />,
        run: () => onSwitchView("scorecard"),
      },
      {
        id: "act-intel",
        group: "Actions",
        label: "Open Intel Feed",
        sub: "Tracked X accounts & hot cashtags",
        badge: "i",
        icon: <Radio size={13} />,
        run: onToggleIntel,
      },
      {
        id: "act-starred",
        group: "Actions",
        label: "Toggle Starred Watchlist",
        sub: "Filter to your local starred tickers",
        badge: "s",
        icon: <Star size={13} />,
        run: onToggleStarred,
      },
      {
        id: "act-dense",
        group: "Actions",
        label: "Toggle Compact / Normal Density",
        icon: <LayoutList size={13} />,
        run: onToggleDense,
      },
      {
        id: "act-clear",
        group: "Actions",
        label: "Clear All Filters",
        icon: <X size={13} />,
        run: onClearFilters,
      },
    ]

    for (const a of actions) {
      if (!q || a.label.toLowerCase().includes(q) || (a.sub?.toLowerCase().includes(q) ?? false)) {
        out.push(a)
      }
    }

    // Matching assets (exact symbol hits first, then conviction)
    if (q) {
      const matchedAssets = assets
        .filter(
          (a) =>
            a.symbol.toLowerCase().includes(q) ||
            a.name.toLowerCase().includes(q) ||
            (a.subtheme?.toLowerCase().includes(q) ?? false),
        )
        .sort((a, b) => {
          const aExact = a.symbol.toLowerCase() === q ? 2 : a.symbol.toLowerCase().startsWith(q) ? 1 : 0
          const bExact = b.symbol.toLowerCase() === q ? 2 : b.symbol.toLowerCase().startsWith(q) ? 1 : 0
          return bExact - aExact || (b.conviction ?? 0) - (a.conviction ?? 0)
        })
        .slice(0, 12)

      for (const a of matchedAssets) {
        out.push({
          id: `asset-${a.category}-${a.symbol}`,
          group: "Assets",
          label: a.symbol,
          sub: `${a.name} · ${a.subtheme || a.sector}`,
          badge: a.conviction ? `Conv ${a.conviction}` : a.price ? `$${a.price.toFixed(2)}` : undefined,
          badgeColor: (a.conviction ?? 0) >= 75 ? "var(--sol-green)" : "var(--sol-blue)",
          icon: <Sparkles size={12} />,
          run: () => onPickAsset(a),
        })
      }
    }

    // Matching themes / sub-themes
    const matchedThemes = uniqueThemes
      .filter(
        (t) =>
          !q ||
          t.theme.toLowerCase().includes(q) ||
          (t.subtheme?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, q ? 8 : 5)

    for (const t of matchedThemes) {
      out.push({
        id: `theme-${t.theme}-${t.subtheme ?? ""}`,
        group: "Themes",
        label: t.subtheme ? t.subtheme : t.theme,
        sub: t.subtheme ? `Sub-theme of ${t.theme} · ${t.count} assets` : `Theme · ${t.count} assets`,
        icon: <Layers size={12} />,
        run: () => onSelectTheme(t.theme, t.subtheme),
      })
    }

    // Matching presets
    const matchedPresets = PRESETS.filter(
      (p) => !q || p.label.toLowerCase().includes(q) || p.title.toLowerCase().includes(q),
    ).slice(0, q ? 6 : 4)
    for (const p of matchedPresets) {
      out.push({
        id: `preset-${p.id}`,
        group: "Presets",
        label: p.label,
        sub: p.title,
        icon: <Sparkles size={12} />,
        run: () => onSelectPreset(p.id),
      })
    }

    return out
  }, [
    query,
    assets,
    uniqueThemes,
    onPickAsset,
    onSelectPreset,
    onSelectTheme,
    onSwitchView,
    onToggleIntel,
    onToggleStarred,
    onToggleDense,
    onClearFilters,
  ])

  const safeIdx = Math.min(activeIdx, Math.max(0, items.length - 1))

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        onClose()
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setActiveIdx((i) => Math.min(items.length - 1, i + 1))
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setActiveIdx((i) => Math.max(0, i - 1))
      } else if (e.key === "Enter" && items[safeIdx]) {
        e.preventDefault()
        items[safeIdx].run()
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, items, safeIdx, onClose])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[250] flex items-start justify-center pt-[12vh] px-4"
      style={{ backgroundColor: "rgba(0,43,54,0.45)", backdropFilter: "blur(2px)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[560px] rounded-xl border shadow-2xl overflow-hidden animate-fadeIn"
        style={{ backgroundColor: "var(--sol-base3)", borderColor: "var(--sol-base1)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2 px-3.5 py-2.5 border-b"
          style={{ borderColor: "var(--sol-base2)", backgroundColor: "var(--sol-base2)" }}
        >
          <Search size={15} style={{ color: "var(--sol-blue)" }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIdx(0)
            }}
            placeholder="Jump to ticker, theme, preset, or command..."
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: "var(--sol-base02)" }}
          />
          <kbd
            className="px-1.5 py-0.5 rounded font-mono text-[10px]"
            style={{ backgroundColor: "var(--sol-base3)", color: "var(--sol-base1)" }}
          >
            Esc
          </kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto py-1">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs" style={{ color: "var(--sol-base01)" }}>
              No matches for &ldquo;{query}&rdquo;
            </div>
          ) : (
            items.map((item, idx) => {
              const active = idx === safeIdx
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    item.run()
                    onClose()
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? "rgba(38,139,210,0.12)" : "transparent",
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span style={{ color: active ? "var(--sol-blue)" : "var(--sol-base01)" }}>{item.icon}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="font-semibold truncate"
                          style={{
                            fontSize: "12px",
                            color: "var(--sol-base02)",
                            fontFamily: item.group === "Assets" ? "ui-monospace, SFMono-Regular, monospace" : undefined,
                          }}
                        >
                          {item.label}
                        </span>
                        <span
                          className="px-1 rounded uppercase"
                          style={{ fontSize: "8px", backgroundColor: "var(--sol-base2)", color: "var(--sol-base1)" }}
                        >
                          {item.group}
                        </span>
                      </div>
                      {item.sub && (
                        <div className="truncate" style={{ fontSize: "10px", color: "var(--sol-base01)" }}>
                          {item.sub}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.badge && (
                      <span
                        className="px-1.5 py-0.5 rounded font-mono font-semibold"
                        style={{
                          fontSize: "10px",
                          backgroundColor: "var(--sol-base2)",
                          color: item.badgeColor || "var(--sol-base01)",
                        }}
                      >
                        {item.badge}
                      </span>
                    )}
                    {active && <CornerDownLeft size={11} style={{ color: "var(--sol-blue)" }} />}
                  </div>
                </button>
              )
            })
          )}
        </div>

        <div
          className="px-3.5 py-1.5 border-t flex items-center justify-between text-[10px]"
          style={{ borderColor: "var(--sol-base2)", backgroundColor: "var(--sol-base2)", color: "var(--sol-base1)" }}
        >
          <span>↑↓ navigate · Enter select · Esc close</span>
          <span>⌘K anywhere</span>
        </div>
      </div>
    </div>,
    document.body,
  )
}
