// Dynamic Theme & Sub-Theme Classifier.
//
// Combines three layers so both established themes and emerging narratives
// stay sharp without manual upkeep:
//   1. Curated modern market theme/sub-theme taxonomy (Cybersecurity ->
//      Post-Quantum Cryptography, AI & Compute -> Optical Transceivers,
//      Power & Nuclear -> Behind-the-Meter Power, etc.)
//   2. Dynamic narrative extraction from tracked X Intel posts (co-mentioned
//      narrative phrases + $CASHTAGs dynamically attach emerging sub-themes)
//   3. Keyword + GICS subsector rules & optional cached LLM classification
//      for newly discovered off-universe tickers.
import { mkdirSync, readFileSync, writeFileSync } from "fs"
import path from "path"
import { fileURLToPath } from "url"
import type { IntelTweet, ScreenerAsset } from "../types.js"

export interface ThemeAssignment {
  theme: string
  subtheme: string
}

interface SubthemeDef {
  theme: string
  subtheme: string
  tickers: string[]
  /** Optional regex matched against name/subsector/intel text for dynamic capture. */
  pattern?: RegExp
}

const SUBTHEME_DEFS: SubthemeDef[] = [
  // ── Cybersecurity ────────────────────────────────────────────────────────
  {
    theme: "Cybersecurity",
    subtheme: "Post-Quantum Cryptography",
    tickers: ["LAES", "BTQ", "ARQQ", "QNC", "QUCY", "QUBT", "IBM", "BB"],
    pattern: /\b(post[- ]?quantum|pqc|quantum[- ]?safe|quantum[- ]?crypt\w*)\b/i,
  },
  {
    theme: "Cybersecurity",
    subtheme: "Zero Trust & Endpoint Security",
    tickers: ["CRWD", "PANW", "ZS", "FTNT", "S", "CYBR", "OKTA", "NET", "CHKP", "GEN"],
    pattern: /\b(zero trust|endpoint security|cybersecurity|firewall|siem|xdr)\b/i,
  },
  {
    theme: "Cybersecurity",
    subtheme: "Cloud, Identity & Data Security",
    tickers: ["TENB", "VRNS", "QLYS", "RPD", "SAIL", "AKAM", "FFIV", "CIBR", "HACK", "BUG", "WCBR", "IHAK"],
    pattern: /\b(identity security|vulnerability|data security|cloud security)\b/i,
  },

  // ── Quantum Computing ────────────────────────────────────────────────────
  {
    theme: "Quantum Computing",
    subtheme: "Quantum Processing Hardware",
    tickers: ["IONQ", "RGTI", "QBTS", "QTEX", "HON", "QTUM"],
    pattern: /\b(quantum comput\w*|qubit|trapped[- ]?ion|superconducting quantum)\b/i,
  },
  {
    theme: "Quantum Computing",
    subtheme: "Quantum Software & Algorithms",
    tickers: ["QUBT", "ARQQ", "FORM"],
    pattern: /\b(quantum software|quantum algorithm|quantum annealing)\b/i,
  },

  // ── AI & Compute Infrastructure ──────────────────────────────────────────
  {
    theme: "AI & Compute",
    subtheme: "GPU & AI Accelerators",
    tickers: ["NVDA", "AMD", "AVGO", "MRVL", "ARM", "INTC", "QCOM", "SOXX", "SMH", "SOXL"],
    pattern: /\b(gpu|ai chip|ai accelerator|custom asic|xpu)\b/i,
  },
  {
    theme: "AI & Compute",
    subtheme: "Optical Transceivers & Photonics",
    tickers: ["COHR", "LITE", "AAOI", "FN", "CIEN", "GLW", "ANET", "POET", "LASE", "AXTI", "CRDO", "ALAB", "MTSI", "VIAV"],
    pattern: /\b(optical|photonic|transceiver|co[- ]?packaged optics|cpo|laser|fiber optic)\b/i,
  },
  {
    theme: "AI & Compute",
    subtheme: "AI Servers & Racks",
    tickers: ["SMCI", "DELL", "HPE", "VRT", "MOD", "CLS", "JBL", "PENG", "FIX", "EME", "STRL", "NVT", "TT", "CARR"],
    pattern: /\b(ai server|liquid cooling|thermal management|data center rack|server rack)\b/i,
  },
  {
    theme: "AI & Compute",
    subtheme: "GPU Neoclouds & AI Hosting",
    tickers: ["CRWV", "NBIS", "IREN", "APLD", "CORZ", "WULF", "CIFR", "HUT", "GLXY", "ORCL", "MSFT", "AMZN", "GOOGL", "GOOG", "DOCN"],
    pattern: /\b(neocloud|gpu cloud|ai hosting|hpc hosting|ai data center)\b/i,
  },
  {
    theme: "AI & Compute",
    subtheme: "Memory & HBM",
    tickers: ["MU", "STX", "WDC", "SNDK", "PSTG", "NTAP", "RMBS", "SIMO"],
    pattern: /\b(hbm|dram|nand|flash memory|high bandwidth memory|storage)\b/i,
  },
  {
    theme: "AI & Compute",
    subtheme: "Semicap & Wafer Equipment",
    tickers: ["ASML", "AMAT", "LRCX", "KLAC", "TER", "ENTG", "ONTO", "ACLS", "ACMR", "AEHR", "CAMT", "ICHR", "MKSI", "ASYS", "AMKR", "ASX", "TSM", "GFS", "UMC", "TSEM", "ALRIB", "SOI", "XFAB", "LPK", "SIVE", "IQE"],
    pattern: /\b(wafer|lithography|semicap|semiconductor equipment|foundry|packaging|etch)\b/i,
  },
  {
    theme: "AI & Compute",
    subtheme: "Analog, RF & Edge Semis",
    tickers: ["TXN", "ADI", "NXPI", "ON", "MCHP", "MPWR", "SWKS", "QRVO", "CRUS", "LSCC", "SLAB", "SITM", "DIOD", "POWI", "STM", "SYNA", "MXL", "NVTS", "WOLF", "AOSL", "ALGM", "AMBQ", "AIP", "VSH", "LFUS", "HIMX", "IMOS", "AMPG"],
    pattern: /\b(analog|power semi|sic|gan|microcontroller|mixed[- ]?signal|rf chip)\b/i,
  },
  {
    theme: "AI & Compute",
    subtheme: "AI Platforms & Applied AI",
    tickers: ["PLTR", "APP", "AI", "BBAI", "SOUN", "TEM", "SHAZ", "DUOL", "SNOW", "MDB", "DDOG", "META", "AIQ", "IGPT"],
    pattern: /\b(applied ai|enterprise ai|agentic|llm|foundation model|ai software)\b/i,
  },

  // ── Power, Grid & Nuclear ────────────────────────────────────────────────
  {
    theme: "Power & Nuclear",
    subtheme: "Nuclear & SMRs",
    tickers: ["CEG", "VST", "NRG", "OKLO", "SMR", "BWXT", "GEV", "TLN", "NLR", "CCJ", "LEU", "UEC", "UUUU", "DNN", "URA"],
    pattern: /\b(smr|small modular|nuclear|uranium|enrichment|haleu)\b/i,
  },
  {
    theme: "Power & Nuclear",
    subtheme: "Behind-the-Meter Power & Grid",
    tickers: ["ETN", "PWR", "HUBB", "POWL", "GEV", "GNRC", "AMSC", "TT", "VRT", "BW", "DGXN", "KEEL", "NEE", "SO", "DUK", "AEP", "D", "EXC", "XEL", "PCG", "EIX", "ETR", "PEG", "WEC", "ES", "DTE", "FE", "PPL", "AES", "CMS", "LNT", "EVRG", "PNW", "AEE", "ATO", "NI", "SRE", "AWK"],
    pattern: /\b(behind[- ]?the[- ]?meter|grid|transformer|switchgear|substation|electrification|microgrid)\b/i,
  },
  {
    theme: "Power & Nuclear",
    subtheme: "Fuel Cells & Energy Storage",
    tickers: ["BE", "EOSE", "PLUG", "FCEL", "FLNC", "STI", "HYLN", "TSLA", "QS", "BATT", "LIT"],
    pattern: /\b(fuel cell|solid[- ]?state battery|grid storage|energy storage|bess)\b/i,
  },
  {
    theme: "Power & Nuclear",
    subtheme: "Solar & Clean Energy",
    tickers: ["FSLR", "ENPH", "SEDG", "RUN", "BWEN", "TAN", "ICLN", "QCLN", "PBW"],
    pattern: /\b(solar|photovoltaic|inverter|wind turbine|clean energy)\b/i,
  },

  // ── Defense, Aerospace & Space ───────────────────────────────────────────
  {
    theme: "Defense & Space",
    subtheme: "Military Drones & Autonomy",
    tickers: ["AVAV", "KTOS", "RCAT", "ONDS", "UMAC", "ACHR", "JOBY", "EH", "AXON", "OUST", "SYM"],
    pattern: /\b(drone|uav|counter[- ]?uas|loitering|autonomous defense|evtol)\b/i,
  },
  {
    theme: "Defense & Space",
    subtheme: "Satellite & Space Launch",
    tickers: ["RKLB", "ASTS", "LUNR", "BKSY", "SATL", "MDA", "PL", "SPCX", "SATS", "ARKX", "UFO", "ROKT"],
    pattern: /\b(satellite|orbital|space launch|lunar|low earth orbit|leo)\b/i,
  },
  {
    theme: "Defense & Space",
    subtheme: "Defense Primes & Aerospace",
    tickers: ["LMT", "RTX", "NOC", "GD", "LHX", "HII", "TDG", "HWM", "GE", "BA", "LDOS", "TXT", "ATI", "ITA", "PPA", "XAR", "SHLD", "DFEN"],
    pattern: /\b(aerospace|defense|missile|munition|fighter jet|shipbuilding)\b/i,
  },

  // ── Robotics & Industrial Automation ─────────────────────────────────────
  {
    theme: "Robotics & Automation",
    subtheme: "Industrial Automation & Robotics",
    tickers: ["AGLT", "RR", "SERV", "HSAI", "XPEV", "MBLY", "AMBA", "ISRG", "ROK", "SYM", "IOT", "ZBRA", "EMR", "HON", "AME", "TER", "PH", "ITW", "DOV", "IR", "NDSN", "ROBO", "BOTZ", "KOID", "HUMN", "HOID", "ROBT", "BOTT", "CROB", "CBOT"],
    pattern: /\b(humanoid|robotics|industrial automation|warehouse automation|machine vision)\b/i,
  },
  {
    theme: "Robotics & Automation",
    subtheme: "Infrastructure & Heavy Industrials",
    tickers: ["CAT", "DE", "URI", "PWR", "VMC", "MLM", "CRH", "GWW", "FAST", "CTAS", "WM", "RSG", "UNP", "CSX", "NSC", "WAB", "JBHT", "ODFL", "FDX", "UPS", "EXPD", "CHRW", "PCAR", "CMI", "OTIS", "XYL", "LII", "BLDR", "MAS", "SWK", "SNA", "AOS", "ALLE", "PNR", "JCI", "J", "FTV", "IEX", "TDY", "KEYS", "XLI"],
    pattern: /\b(infrastructure|heavy equipment|construction|railroad|freight|industrial)\b/i,
  },

  // ── Biotech & MedTech ────────────────────────────────────────────────────
  {
    theme: "Biotech & MedTech",
    subtheme: "GLP-1 & Metabolic",
    tickers: ["LLY", "NVO", "VKTX", "AMGN", "HIMS"],
    pattern: /\b(glp[- ]?1|obesity|metabolic|weight loss|incretin)\b/i,
  },
  {
    theme: "Biotech & MedTech",
    subtheme: "Gene Editing & Therapeutics",
    tickers: ["CRSP", "BEAM", "NTLA", "MRNA", "BNTX", "VRTX", "REGN", "GILD", "BIIB", "INCY", "AXSM", "ABCL", "RLAY", "ABBV", "BMY", "MRK", "PFE", "JNJ", "AZN", "XBI", "IBB", "ARKG", "SBIO", "GNOM"],
    pattern: /\b(crispr|gene editing|mrna|cell therapy|biotech|oncology|phase [123]|pdufa)\b/i,
  },
  {
    theme: "Biotech & MedTech",
    subtheme: "AI Drug Discovery & Genomics",
    tickers: ["RXRX", "SDGR", "ABSI", "TEM", "TXG", "PACB", "GH", "EXAS", "ILMN", "MEDP", "IQV", "CRL", "A", "TMO", "DHR", "WAT", "MTD", "TECH", "RVTY", "IDXX", "LH", "DGX"],
    pattern: /\b(genomics|sequencing|drug discovery|precision medicine|proteomics)\b/i,
  },
  {
    theme: "Biotech & MedTech",
    subtheme: "MedTech & Surgical Devices",
    tickers: ["ISRG", "BSX", "SYK", "MDT", "EW", "ABT", "DXCM", "PODD", "PRCT", "BFLY", "GEHC", "RMD", "STE", "ALGN", "COO", "HOLX", "ZBH", "BAX", "BDX", "WST", "SOLV", "RGNT", "XLV"],
    pattern: /\b(medtech|surgical|medical device|cardiology|implant|diagnostic)\b/i,
  },
  {
    theme: "Biotech & MedTech",
    subtheme: "Managed Care & Healthcare Services",
    tickers: ["UNH", "ELV", "CI", "HUM", "CNC", "OSCR", "CVS", "HCA", "UHS", "DVA", "ACHC", "MCK", "CAH", "COR", "HSIC"],
    pattern: /\b(managed care|health insurance|hospital|pharmacy benefit)\b/i,
  },

  // ── Critical Minerals, Metals & Energy ───────────────────────────────────
  {
    theme: "Metals & Energy",
    subtheme: "Gold, Silver & Precious Metals",
    tickers: ["NEM", "GOLD", "AEM", "EXK", "GLD", "SLV", "GDX", "GDXJ", "SIL", "SILJ", "PHYS", "PSLV", "SGOL", "GLDM", "IAU", "PPLT", "PALL"],
    pattern: /\b(gold miner|silver miner|precious metal|bullion)\b/i,
  },
  {
    theme: "Metals & Energy",
    subtheme: "Copper, Lithium & Rare Earths",
    tickers: ["FCX", "SCCO", "MP", "ALB", "LAC", "CRML", "NUE", "STLD", "CPER", "COPX", "REMX", "XME", "XLB"],
    pattern: /\b(copper|lithium|rare earth|critical mineral|antimony|tungsten|nickel|mining)\b/i,
  },
  {
    theme: "Metals & Energy",
    subtheme: "Oil, Gas & LNG",
    tickers: ["XOM", "CVX", "COP", "EOG", "SLB", "HAL", "BKR", "OXY", "FANG", "DVN", "APA", "EQT", "EXE", "MPC", "VLO", "PSX", "PBF", "KMI", "WMB", "OKE", "TRGP", "LNG", "TPL", "LB", "USO", "UNG", "BNO", "OIL", "UGA", "XLE", "XOP", "OIH"],
    pattern: /\b(oil|crude|natural gas|lng|shale|refining|permian|midstream)\b/i,
  },

  // ── Digital Assets & Crypto ──────────────────────────────────────────────
  {
    theme: "Digital Assets",
    subtheme: "BTC Miners & Crypto Equities",
    tickers: ["COIN", "MSTR", "MARA", "RIOT", "CLSK", "IREN", "HUT", "BTBT", "CORZ", "WULF", "CIFR", "APLD", "CAN", "BKKT", "SLNH", "GLXY", "CRCL", "BTGO", "BMNR", "SBET", "IBIT", "FBTC", "ETHU", "BITB", "ARKB", "HODL", "BITO", "BITX", "WGMI", "BKCH", "BITS", "DAPP", "BITQ", "BLOK"],
    pattern: /\b(bitcoin miner|crypto treasury|stablecoin issuer|bitcoin etf|crypto exchange)\b/i,
  },
  {
    theme: "Digital Assets",
    subtheme: "Crypto Majors & L1s",
    tickers: ["BTC", "ETH", "SOL", "XRP", "ADA", "AVAX", "SUI", "APT", "SEI", "NEAR", "TON", "KAS", "TRX", "HBAR", "DOT", "ATOM", "ICP", "ALGO", "XLM", "XMR", "BNB", "LTC", "BCH", "ETC", "BERA", "MOVE", "PI", "EGLD", "XTZ", "FLOW", "EOS", "NEO", "VET", "KAVA", "CELO", "FTM", "ZEC", "DASH"],
  },
  {
    theme: "Digital Assets",
    subtheme: "Ethereum L2 & Interop",
    tickers: ["ARB", "OP", "STRK", "MNT", "POL", "MATIC", "ZRO", "MANTA", "METIS", "IMX", "SYN", "SKL", "TIA", "STX"],
  },
  {
    theme: "Digital Assets",
    subtheme: "DeFi, Perps & RWA",
    tickers: ["HYPE", "AAVE", "UNI", "MKR", "LDO", "PENDLE", "ENA", "ONDO", "JUP", "RAY", "AERO", "MORPHO", "EIGEN", "ETHFI", "INJ", "DYDX", "GMX", "CRV", "SNX", "COMP", "CAKE", "1INCH", "BAL", "SUSHI", "YFI", "JTO", "RPL", "LINK", "PYTH", "OM", "DEXE", "THE", "SPELL", "JST"],
    pattern: /\b(defi|perpetuals|rwa|restaking|liquid staking|dex|stablecoin)\b/i,
  },
  {
    theme: "Digital Assets",
    subtheme: "AI & DePIN Tokens",
    tickers: ["TAO", "RENDER", "RNDR", "FET", "WLD", "ARKM", "IO", "AKT", "AR", "FIL", "GRT", "LPT", "THETA", "OCEAN", "AGIX", "KAITO", "IP", "LIT"],
    pattern: /\b(depin|ai token|decentralized compute|bittensor)\b/i,
  },
  {
    theme: "Digital Assets",
    subtheme: "Crypto Memes & Culture",
    tickers: ["DOGE", "SHIB", "PEPE", "WIF", "BONK", "FLOKI", "POPCAT", "TRUMP", "PENGU", "PUMP", "MEME", "TURBO", "BABYDOGE", "NEIRO", "ORDI", "APE", "SAND", "MANA", "AXS", "GALA", "CHZ", "ENJ", "HMSTR", "GUN", "BLUR"],
  },

  // ── Fintech, Banks & Capital Markets ─────────────────────────────────────
  {
    theme: "Fintech & Financials",
    subtheme: "Next-Gen Fintech & Neobanks",
    tickers: ["HOOD", "SOFI", "NU", "AFRM", "UPST", "SQ", "XYZ", "PYPL", "TOST", "DLO", "RELY", "IBKR", "COIN", "AMBR", "FINX", "IPAY", "ARKF"],
    pattern: /\b(fintech|neobank|bnpl|digital banking|brokerage|remittance)\b/i,
  },
  {
    theme: "Fintech & Financials",
    subtheme: "Payments & Financial Rails",
    tickers: ["V", "MA", "AXP", "FIS", "FISV", "GPN", "CPAY", "ADP", "PAYX", "CME", "ICE", "NDAQ", "CBOE", "MSCI", "SPGI", "MCO", "FDS", "FICO", "EFX", "VRSK", "BR", "JKHY"],
    pattern: /\b(payment network|credit bureau|financial exchange|clearing)\b/i,
  },
  {
    theme: "Fintech & Financials",
    subtheme: "Banks, Alternatives & Insurance",
    tickers: ["JPM", "BAC", "WFC", "C", "GS", "MS", "SCHW", "BLK", "BX", "KKR", "APO", "ARES", "USB", "PNC", "TFC", "COF", "BK", "STT", "NTRS", "MTB", "FITB", "HBAN", "RF", "CFG", "KEY", "SYF", "TROW", "AMP", "BEN", "IVZ", "RJF", "BRK.B", "CB", "PGR", "TRV", "ALL", "AIG", "MET", "PRU", "AFL", "AJG", "MMC", "MRSH", "AON", "WTW", "BRO", "ACGL", "WRB", "CINF", "L", "GL", "AIZ", "PFG", "HIG", "EG", "ERIE", "XLF", "KRE", "KBE"],
  },

  // ── Enterprise Cloud & Software ──────────────────────────────────────────
  {
    theme: "Cloud & Software",
    subtheme: "Enterprise SaaS & DevOps",
    tickers: ["CRM", "NOW", "INTU", "ADBE", "WDAY", "TEAM", "HUBS", "VEEV", "TYL", "PTC", "ADSK", "CDNS", "SNPS", "ANSS", "DDOG", "SNOW", "MDB", "FROG", "TWLO", "GTLB", "SHOP", "U", "IOT", "DOCN", "BAND", "COUR", "IGV", "WCLD", "CLOU", "SKYY", "XSW"],
    pattern: /\b(saas|devops|observability|erp|crm|eda software|cad)\b/i,
  },
  {
    theme: "Cloud & Software",
    subtheme: "Consumer Internet & Digital Media",
    tickers: ["NFLX", "SPOT", "RDDT", "SNAP", "ROKU", "RBLX", "TTD", "MGNI", "APPS", "UBER", "DASH", "ABNB", "BKNG", "EXPE", "EBAY", "W", "CVNA", "GDDY", "MTCH", "TTWO", "EA", "DIS", "WBD", "CMCSA", "CHTR", "TMUS", "VZ", "T", "LYV", "TKO", "FOX", "FOXA", "NWS", "NWSA", "OMC", "DJT", "FDN", "XLC", "SOCL", "ESPO", "GAMR"],
  },

  // ── Consumer, Travel & Housing ───────────────────────────────────────────
  {
    theme: "Consumer & Mobility",
    subtheme: "Retail, Brands & Dining",
    tickers: ["WMT", "COST", "AMZN", "TGT", "HD", "LOW", "TJX", "ROST", "DG", "DLTR", "KR", "BBY", "ORLY", "AZO", "TSCO", "ULTA", "ELF", "DECK", "LULU", "NKE", "ANF", "TPR", "RL", "WSM", "WRBY", "BBWI", "KSS", "MCD", "SBUX", "CMG", "CAVA", "BROS", "WING", "DPZ", "YUM", "DRI", "CELH", "MNST", "KO", "PEP", "PG", "CL", "KMB", "MDLZ", "HSY", "GIS", "KHC", "CPB", "SJM", "CAG", "HRL", "TSN", "ADM", "BG", "STZ", "TAP", "BF.B", "MO", "PM", "CHD", "CLX", "EL", "KVUE", "MKC", "KDP", "SYY", "XRT", "XLY", "XLP"],
  },
  {
    theme: "Consumer & Mobility",
    subtheme: "Travel, Airlines & Gaming",
    tickers: ["RCL", "CCL", "NCLH", "MAR", "HLT", "DAL", "UAL", "LUV", "JBLU", "ALK", "MGM", "WYNN", "LVS", "CZR", "DKNG", "JETS", "AWAY", "PEJ", "BETZ"],
  },
  {
    theme: "Consumer & Mobility",
    subtheme: "EVs, Autos & Housing",
    tickers: ["TSLA", "RIVN", "LCID", "VFS", "GM", "F", "APTV", "CPRT", "DHI", "LEN", "PHM", "NVR", "HOV", "LGIH", "OPEN", "COMP", "CSGP", "CBRE", "XHB", "ITB", "DRIV", "KARS"],
  },
  {
    theme: "Real Estate & Yield",
    subtheme: "Data Center & Tower REITs",
    tickers: ["EQIX", "DLR", "AMT", "CCI", "SBAC", "IRM", "SRVR", "VPN"],
  },
  {
    theme: "Real Estate & Yield",
    subtheme: "Commercial & Residential REITs",
    tickers: ["PLD", "SPG", "O", "WELL", "VICI", "PSA", "EXR", "AVB", "EQR", "ESS", "MAA", "UDR", "CPT", "INVH", "ARE", "BXP", "REG", "KIM", "FRT", "HST", "DOC", "VTR", "WY", "XLRE", "VNQ", "IYR"],
  },
]

// Fast O(1) lookup table built once at module load.
const TICKER_THEME = new Map<string, ThemeAssignment>()
const TICKER_ALL_THEMES = new Map<string, Set<string>>()

for (const def of SUBTHEME_DEFS) {
  for (const t of def.tickers) {
    const sym = t.toUpperCase()
    if (!TICKER_THEME.has(sym)) {
      TICKER_THEME.set(sym, { theme: def.theme, subtheme: def.subtheme })
    }
    let set = TICKER_ALL_THEMES.get(sym)
    if (!set) {
      set = new Set()
      TICKER_ALL_THEMES.set(sym, set)
    }
    set.add(def.theme)
  }
}

// ── Optional disk-cached LLM theme assignments for unknown tickers ──────────

const DATA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../data")
const CACHE_FILE = path.join(DATA_DIR, "themes-cache.json")

let dynamicCache: Record<string, ThemeAssignment> | null = null

function loadDynamicCache(): Record<string, ThemeAssignment> {
  if (dynamicCache) return dynamicCache
  try {
    dynamicCache = JSON.parse(readFileSync(CACHE_FILE, "utf8")) as Record<string, ThemeAssignment>
  } catch {
    dynamicCache = {}
  }
  return dynamicCache
}

function saveDynamicCache(): void {
  if (!dynamicCache) return
  try {
    mkdirSync(DATA_DIR, { recursive: true })
    writeFileSync(CACHE_FILE, JSON.stringify(dynamicCache, null, 2))
  } catch {
    // Ephemeral FS — cache is best-effort.
  }
}

// ── Dynamic Intel Narrative Discovery ──────────────────────────────────────
// Scans recent tracked X posts: if a post mentions a recognizable narrative
// phrase alongside $CASHTAGs, attach that sub-theme dynamically.

function extractIntelThemes(intel: IntelTweet[]): Map<string, ThemeAssignment> {
  const bySymbol = new Map<string, ThemeAssignment>()
  if (!intel.length) return bySymbol

  for (const post of intel) {
    if (!post.symbols.length || !post.text) continue
    for (const def of SUBTHEME_DEFS) {
      if (!def.pattern || !def.pattern.test(post.text)) continue
      for (const sym of post.symbols) {
        const key = sym.toUpperCase()
        if (!bySymbol.has(key)) {
          bySymbol.set(key, { theme: def.theme, subtheme: def.subtheme })
        }
      }
    }
  }
  return bySymbol
}

// ── Static / Rule-based classification for a single asset ──────────────────

function matchByText(text: string): ThemeAssignment | null {
  if (!text) return null
  for (const def of SUBTHEME_DEFS) {
    if (def.pattern && def.pattern.test(text)) {
      return { theme: def.theme, subtheme: def.subtheme }
    }
  }
  return null
}

function fallbackTheme(asset: ScreenerAsset): ThemeAssignment {
  if (asset.category === "crypto") {
    const sub = asset.subsector && asset.subsector !== "Unclassified" ? asset.subsector : asset.sector
    return { theme: "Digital Assets", subtheme: sub === "Crypto" ? "Altcoins & Emerging" : sub }
  }
  if (asset.category === "commodities") {
    return { theme: "Metals & Energy", subtheme: asset.sector || "Commodities" }
  }
  if (asset.category === "etfs") {
    return { theme: asset.sector || "Broad Market", subtheme: asset.subsector || "Equity ETF" }
  }
  const sec = asset.sector || "Other"
  const sub = asset.subsector && asset.subsector !== "Unclassified" ? asset.subsector : sec
  // Normalize GICS sector names into cleaner theme buckets when no thematic rule matched.
  const SECTOR_TO_THEME: Record<string, string> = {
    "Information Technology": "Cloud & Software",
    "Health Care": "Biotech & MedTech",
    "Financials": "Fintech & Financials",
    "Industrials": "Robotics & Automation",
    "Consumer Discretionary": "Consumer & Mobility",
    "Consumer Staples": "Consumer & Mobility",
    "Energy": "Metals & Energy",
    "Materials": "Metals & Energy",
    "Utilities": "Power & Nuclear",
    "Real Estate": "Real Estate & Yield",
    "Communication Services": "Cloud & Software",
    "Digital Assets": "Digital Assets",
  }
  return { theme: SECTOR_TO_THEME[sec] || sec, subtheme: sub }
}

// Optional: classify a small batch of genuinely unknown tickers using DeepSeek
// when DEEPSEEK_API_KEY is available. Persisted to disk so each ticker is
// classified at most once.
async function classifyUnknownWithAI(unknowns: ScreenerAsset[]): Promise<void> {
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey || unknowns.length === 0) return

  const cache = loadDynamicCache()
  const batch = unknowns.filter((a) => !cache[a.symbol.toUpperCase()]).slice(0, 15)
  if (batch.length === 0) return

  const themeNames = [...new Set(SUBTHEME_DEFS.map((d) => d.theme))].join(", ")
  const prompt = `Classify each ticker into a concise market Theme (prefer: ${themeNames}, or a clear new theme if warranted) and a specific Sub-theme (2-4 words, e.g. "Post-Quantum Cryptography", "Optical Transceivers").
Return ONLY valid JSON: {"SYMBOL": {"theme": "...", "subtheme": "..."}}

Tickers:
${batch.map((a) => `- ${a.symbol}: ${a.name} (${a.sector} / ${a.subsector || a.industry})`).join("\n")}`

  try {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 500,
        temperature: 0.1,
      }),
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) return
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const raw = data.choices?.[0]?.message?.content?.trim() || ""
    const jsonMatch = raw.match(/\{[\s\S]*\}/)
    if (!jsonMatch) return
    const parsed = JSON.parse(jsonMatch[0]) as Record<string, { theme?: string; subtheme?: string }>
    let added = 0
    for (const [sym, val] of Object.entries(parsed)) {
      if (val?.theme && val?.subtheme) {
        cache[sym.toUpperCase()] = { theme: String(val.theme).slice(0, 40), subtheme: String(val.subtheme).slice(0, 48) }
        added++
      }
    }
    if (added > 0) saveDynamicCache()
  } catch {
    // Non-critical enrichment — fallbacks handle everything cleanly.
  }
}

export async function assignThemes(assets: ScreenerAsset[], intel: IntelTweet[] = []): Promise<ScreenerAsset[]> {
  const intelThemes = extractIntelThemes(intel)
  const cache = loadDynamicCache()

  const unknowns: ScreenerAsset[] = []
  for (const a of assets) {
    const sym = (a.underlyingSymbol || a.symbol).toUpperCase()
    if (
      a.category === "stocks" &&
      !TICKER_THEME.has(sym) &&
      !cache[sym] &&
      !intelThemes.has(sym) &&
      (a.sector === "Other" || a.subsector === "Unclassified")
    ) {
      unknowns.push(a)
    }
  }
  if (unknowns.length > 0) {
    await classifyUnknownWithAI(unknowns)
  }

  return assets.map((a) => {
    const sym = (a.underlyingSymbol || a.symbol).toUpperCase()
    const curated = TICKER_THEME.get(sym)
    const fromIntel = intelThemes.get(sym)
    const fromCache = cache[sym]
    const fromText = !curated ? matchByText(`${a.name} ${a.subsector ?? ""} ${a.industry ?? ""}`) : null

    // Priority: curated ticker map > cached AI classification > intel narrative > text rule > sector fallback
    const primary = curated ?? fromCache ?? fromIntel ?? fromText ?? fallbackTheme(a)
    const all = new Set<string>(TICKER_ALL_THEMES.get(sym) ?? [])
    all.add(primary.theme)
    if (fromIntel) all.add(fromIntel.theme)

    return {
      ...a,
      theme: primary.theme,
      subtheme: primary.subtheme,
      themes: [...all],
    }
  })
}
