// Local-first persistence hook for custom themes plotted live in the Themes Classifier.
import { useCallback, useEffect, useState } from "react"

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota errors
  }
}

export interface CustomTheme {
  id: string
  name: string
  parentTheme: string
  tickers: string[]
}

const CUSTOM_THEMES_KEY = "breakingout_custom_themes_v1"

export function useCustomThemes() {
  const [themes, setThemes] = useState<CustomTheme[]>(() => readJson(CUSTOM_THEMES_KEY, []))

  useEffect(() => {
    writeJson(CUSTOM_THEMES_KEY, themes)
  }, [themes])

  const addTheme = useCallback((name: string, parentTheme: string, rawTickers: string) => {
    const tickers = [
      ...new Set(
        rawTickers
          .toUpperCase()
          .split(/[\s,;]+/)
          .map((s) => s.replace(/^\$/, "").trim())
          .filter((s) => /^[A-Z0-9.-]{1,10}$/.test(s)),
      ),
    ]
    if (!name.trim() || tickers.length === 0) return false
    const next: CustomTheme = {
      id: `ct-${Date.now()}`,
      name: name.trim(),
      parentTheme: parentTheme.trim() || "Custom Themes",
      tickers,
    }
    setThemes((prev) => [next, ...prev])
    return true
  }, [])

  const removeTheme = useCallback((id: string) => {
    setThemes((prev) => prev.filter((t) => t.id !== id))
  }, [])

  return { customThemes: themes, addCustomTheme: addTheme, removeCustomTheme: removeTheme }
}
