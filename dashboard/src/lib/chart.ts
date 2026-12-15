import type { AssetCategory } from "../types"

// Finviz only covers ~31 crypto tickers and US-listed securities. Non-US
// listings (TSX, EU, etc.) arrive with a Yahoo exchange suffix like XEQT.TO
// and are routed to TradingView's free widget iframe instead.
const FINVIZ_CRYPTO_SYMBOLS: Record<string, true> = {
  AAVE: true, ADA: true, APT: true, ATOM: true, AVAX: true, BCH: true, BNB: true, BTC: true, DOGE: true, DOT: true, ETH: true, HBAR: true, ICP: true, LINK: true, LTC: true, NEAR: true, OP: true, POL: true, SHIB: true, SOL: true, SUI: true, S: true, TAO: true, TON: true, TRUMP: true, TRX: true, UNI: true, WLFI: true, XLM: true, XRP: true, ZEC: true,
}

const EXCHANGE_SUFFIX: Record<string, string> = {
  TO: "TSX", V: "TSXV", L: "LSE", DE: "XETRA", PA: "EURONEXT",
  AS: "EURONEXT", ST: "OMXSTO", MI: "MIL", MC: "BME", SW: "SIX",
  HK: "HKEX", AX: "ASX", T: "TSE", CO: "OMXCOP", OL: "OSL", HE: "OMXHEX",
}

export function parseExchangeSymbol(symbol: string): { symbol: string; exchange: string } | null {
  const m = /^([A-Z0-9.-]+)\.([A-Z]{1,3})$/.exec(symbol.toUpperCase())
  if (!m) return null
  const exchange = EXCHANGE_SUFFIX[m[2]]
  if (!exchange) return null
  return { symbol: m[1], exchange }
}

export function tradingViewUrl(symbol: string, exchange: string): string {
  return `https://www.tradingview.com/widgetembed/?frameElementId=tradingview_chart&symbol=${encodeURIComponent(
    `${exchange}:${symbol}`
  )}&interval=W&range=12M&hidesidetoolbar=1&hidetoptoolbar=1&symboledit=0&saveimage=0&toolbarbg=f1f3f6&hideideas=1&theme=Light&style=1&timezone=Etc/UTC&locale=en&withdateranges=0&hidevolume=1&enabled_features=[]&disabled_features=["header_symbol_search","header_settings","header_indicators","header_compare","header_undo_redo","header_screenshot","header_fullscreen","left_toolbar","timezone_menu","display_market_status","edit_buttons_in_legend","context_menus","control_bar","border_legend"]`
}

export function yahooFinanceUrl(symbol: string): string {
  const s = symbol.toUpperCase().trim()
  if (s.endsWith("-USD")) return `https://ca.finance.yahoo.com/quote/${s}/chart`
  if (["BTC", "ETH", "SOL", "DOGE", "XRP", "ADA", "DOT", "AVAX"].includes(s)) {
    return `https://ca.finance.yahoo.com/quote/${s}-USD/chart`
  }
  if (s === "GOLD") return "https://ca.finance.yahoo.com/quote/GC=F/"
  if (s === "SILVER") return "https://ca.finance.yahoo.com/quote/SI=F/"
  if (s === "OIL") return "https://ca.finance.yahoo.com/quote/CL=F/"
  if (s === "COPPER") return "https://ca.finance.yahoo.com/quote/HG=F/"
  return `https://ca.finance.yahoo.com/quote/${s}/`
}

export interface ChartSource {
  type: "finviz" | "tradingview"
  finvizUrl: string
  finvizSupported: boolean
  yahooUrl: string
  tradingViewUrl?: string
}

export function resolveChartSource(
  symbol: string,
  category?: AssetCategory,
  chartSymbol?: string
): ChartSource {
  const isCrypto = category === "crypto"
  const displayChartSymbol = (chartSymbol || symbol).toUpperCase()
  const nonUs = isCrypto ? null : parseExchangeSymbol(displayChartSymbol)
  const finvizSymbol = isCrypto
    ? displayChartSymbol.replace("-USD", "")
    : nonUs
      ? nonUs.symbol
      : displayChartSymbol
  const finvizUrl = `https://finviz.com/chart.ashx?t=${finvizSymbol}&ty=c&ta=1&p=d&s=l`
  const yahooUrl = yahooFinanceUrl(isCrypto ? chartSymbol || `${symbol}-USD` : displayChartSymbol)

  if (isCrypto) {
    if (FINVIZ_CRYPTO_SYMBOLS[finvizSymbol]) {
      return { type: "finviz", finvizUrl, finvizSupported: true, yahooUrl }
    }
    // Altcoins not on Finviz — TradingView widget via Binance pair.
    return {
      type: "tradingview",
      finvizUrl,
      finvizSupported: false,
      yahooUrl,
      tradingViewUrl: tradingViewUrl(`${finvizSymbol}USDT`, "BINANCE"),
    }
  }

  if (nonUs) {
    return {
      type: "tradingview",
      finvizUrl,
      finvizSupported: false,
      yahooUrl,
      tradingViewUrl: tradingViewUrl(nonUs.symbol, nonUs.exchange),
    }
  }

  return { type: "finviz", finvizUrl, finvizSupported: true, yahooUrl }
}
