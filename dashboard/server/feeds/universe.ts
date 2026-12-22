// ── S&P 500 constituents ──────────────────────────────────────────────────
export const SP500_STOCKS = [
  "A","AAPL","ABBV","ABNB","ABT","ACGL","ACN","ADBE","ADI","ADM",
  "ADP","ADSK","AEE","AEP","AES","AFL","AIG","AIZ","AJG","AKAM",
  "ALB","ALGN","ALL","ALLE","AMAT","AMCR","AMD","AME","AMGN","AMP",
  "AMT","AMZN","ANET","AON","AOS","APA","APD","APH","APO","APP",
  "APTV","ARE","ARES","ATO","AVB","AVGO","AVY","AWK","AXON","AXP",
  "AZO","BA","BAC","BALL","BAX","BBY","BDX","BEN","BF.B","BG",
  "BIIB","BKNG","BKR","BLDR","BLK","BMY","BNY","BR","BRK.B","BRO",
  "BSX","BX","BXP","C","CAG","CAH","CARR","CASY","CAT","CB",
  "CBOE","CBRE","CCI","CCL","CDNS","CDW","CEG","CF","CFG","CHD",
  "CHRW","CHTR","CI","CIEN","CINF","CL","CLX","CMCSA","CME","CMG",
  "CMI","CMS","CNC","CNP","COF","COHR","COIN","COO","COP","COR",
  "COST","CPAY","CPB","CPRT","CPT","CRH","CRL","CRM","CRWD","CSCO",
  "CSGP","CSX","CTAS","CTSH","CTVA","CVNA","CVS","CVX","D","DAL",
  "DASH","DD","DDOG","DE","DECK","DELL","DG","DGX","DHI","DHR",
  "DIS","DLR","DLTR","DOC","DOV","DOW","DPZ","DRI","DTE","DUK",
  "DVA","DVN","DXCM","EA","EBAY","ECL","ED","EFX","EG","EIX",
  "EL","ELV","EME","EMR","EOG","EQIX","EQR","EQT","ERIE","ES",
  "ESS","ETN","ETR","EVRG","EW","EXC","EXE","EXPD","EXPE","EXR",
  "F","FANG","FAST","FCX","FDS","FDX","FE","FFIV","FICO","FIS",
  "FISV","FITB","FIX","FOX","FOXA","FRT","FSLR","FTNT","FTV","GD",
  "GDDY","GE","GEHC","GEN","GEV","GILD","GIS","GL","GLW","GM",
  "GNRC","GOOG","GOOGL","GPC","GPN","GRMN","GS","GWW","HAL","HAS",
  "HBAN","HCA","HD","HIG","HII","HLT","HON","HOOD","HPE","HPQ",
  "HRL","HSIC","HST","HSY","HUBB","HUM","HWM","IBKR","IBM","ICE",
  "IDXX","IEX","IFF","INCY","INTC","INTU","INVH","IP","IQV","IR",
  "IRM","ISRG","IT","ITW","IVZ","J","JBHT","JBL","JCI","JKHY",
  "JNJ","JPM","KDP","KEY","KEYS","KHC","KIM","KKR","KLAC","KMB",
  "KMI","KO","KR","KVUE","L","LDOS","LEN","LH","LHX","LII",
  "LIN","LITE","LLY","LMT","LNT","LOW","LRCX","LULU","LUV","LVS",
  "LYB","LYV","MA","MAA","MAR","MAS","MCD","MCHP","MCK","MCO",
  "MDLZ","MDT","MET","META","MGM","MKC","MLM","MMM","MNST","MO",
  "MOS","MPC","MPWR","MRK","MRNA","MRSH","MS","MSCI","MSFT","MSI",
  "MTB","MTD","MU","NCLH","NDAQ","NDSN","NEE","NEM","NFLX","NI",
  "NKE","NOC","NOW","NRG","NSC","NTAP","NTRS","NUE","NVDA","NVR",
  "NWS","NWSA","NXPI","O","ODFL","OKE","OMC","ON","ORCL","ORLY",
  "OTIS","OXY","PANW","PAYX","PCAR","PCG","PEG","PEP","PFE","PFG",
  "PG","PGR","PH","PHM","PKG","PLD","PLTR","PM","PNC","PNR",
  "PNW","PODD","POOL","PPG","PPL","PRU","PSA","PSKY","PSX","PTC",
  "PWR","PYPL","Q","QCOM","RCL","REG","REGN","RF","RJF","RL",
  "RMD","ROK","ROL","ROP","ROST","RSG","RTX","RVTY","SATS","SBAC",
  "SBUX","SCHW","SHW","SJM","SLB","SMCI","SNA","SNDK","SNPS","SO",
  "SOLV","SPG","SPGI","SRE","STE","STLD","STT","STX","STZ","SW",
  "SWK","SWKS","SYF","SYK","SYY","T","TAP","TDG","TDY","TECH",
  "TEL","TER","TFC","TGT","TJX","TKO","TMO","TMUS","TPL","TPR",
  "TRGP","TRMB","TROW","TRV","TSCO","TSLA","TSN","TT","TTD","TTWO",
  "TXN","TXT","TYL","UAL","UBER","UDR","UHS","ULTA","UNH","UNP",
  "UPS","URI","USB","V","VEEV","VICI","VLO","VLTO","VMC","VRSK",
  "VRSN","VRT","VRTX","VST","VTR","VTRS","VZ","WAB","WAT","WBD",
  "WDAY","WDC","WEC","WELL","WFC","WM","WMB","WMT","WRB","WSM",
  "WST","WTW","WY","WYNN","XEL","XOM","XYL","XYZ","YUM","ZBH",
  "ZBRA","ZTS",
]

// Additional liquid non-S&P names for broader coverage
// European stocks tracked by the community — TradingView's US scanner won't
// have these, so they're resolved via Yahoo fallback with exchange suffixes.
export const EUROPEAN_STOCKS: { symbol: string; yahooSymbol: string }[] = [
  { symbol: "SIVE", yahooSymbol: "SIVE.ST" },
  { symbol: "LPK", yahooSymbol: "LPK.DE" },
  { symbol: "SOI", yahooSymbol: "SOI.PA" },
  { symbol: "RPI", yahooSymbol: "RPI.L" },
  { symbol: "IQE", yahooSymbol: "IQE.L" },
  { symbol: "ALRIB", yahooSymbol: "ALRIB.PA" },
  { symbol: "XFAB", yahooSymbol: "XFAB.PA" },
]

export const EXTRA_STOCKS = [
"AAOI","ABCL","ABNB","ABSI","ACHC","ACHR","ACLS","ACMR","AEHR","AFRM","AGLT",
"AI","AIP","ALAB","ALGM","AMBA","AMBQ","AMC","AMKR","AMPG","AMSC","ANF",
"ANT","AOSL","APPS","ARM","ASTS","ASX","ASYS","ATI","AVAV","AXSM",
"AXTI","BAND","BB","BBAI","BBWI","BDC","BE","BEAM","BFLY","BKKT",
"BKSY","BNTX","BROS","BRUM","BTBT","BW","BWEN","BWXT","CAMT","CAN",
"CAVA","CCJ","CELH","CERE","CIFR","CLS","CLSK","COMP","CORZ","COUR",
"CRDO","CRML","CRSP","CRUS","CRWV","CZR","DGXN","DIOD","DJT","DKNG",
"DLO","DNN","DOCN","DUOL","EH","ELF","ENPH","ENTG","EOSE","EXK",
"FCEL","FIGR","FN","FROG","FSLR","GAME","GFS","GGAL","GH","GLXY",
"HIMX","HOV","HSAI","HUT","HYLN","ICHR","IMOS","INHD","INIO","IONQ","IOT",
"IPWR","IREN","JBL","JBLU","JOBY","KEEL","KRKNF","KSS","KTOS","LAC",
"LASE","LB","LCID","LEU","LFUS","LGIH","LSCC","LUNR","MARA","MBLY","MDA",
"MDB","MEDP","MGNI","MKSI","MOD","MP","MRNA","MSTR","MTSI","MXL",
"NAVN","NBIS","NU","NVTS","NWL","OKLO","OKTA","ON","ONDS","ONTO",
"OPEN","OSCR","OUST","PACB","PATH","PBF","PENG","PLUG","POET","POWI","POWL",
"PRCT","QBTS","QNT","QTEX","QUBT","QUCY","RBLX","RCAT","RDDT","RELL",
"RELY","RGNT","RGTI","RHI","RIOT","RIVN","RKLB","RLAY","RMBS","ROKU",
"RXRX","RR","SATL","SDGR","SEDG","SERV","SHAZ","SHOP","SIMO","SITM","SLAB","SLNH",
"SMR","SNAP","SNOW","SOFI","SOUN","SPCX","SPOT","SQ","STI","STM",
"STRL","STUB","SYM","SYNA","TEAM","TEM","TENB","TOST","TSEM","TWLO",
"TXG","U","UEC","UMAC","UMC","UPST","VFS","VICR","VIVO","VKTX",
"VRNS","VSH","VSXY","W","WING","WOLF","WRBY","WULF","XPEV","YSS","ZS"
]

// ── ETF universe ──────────────────────────────────────────────────────────
export const ETF_UNIVERSE = [
  // Broad market
  "SPY","QQQ","IWM","DIA","VTI","VOO","VXF","ITOT","SCHX","SCHB",
  "IWV","IWB","IWD","IWF","IJR","IJS","IJT","IJH","MDY","SCHM",
  // Sectors
  "XLK","XLF","XLE","XLV","XLI","XLU","XLP","XLRE","XLB","XLY",
  "XLC","XRT","XHB","XBI","XME","KRE","KBE","IYR","SMH","SOXX","SOXL",
  "IBB","ARKK","ARKW","ARKG","ARKF","ARKQ",
  // Factors
  "MTUM","QUAL","VLUE","SIZE","USMV","SPHD","SPLV","DVY","VYM","SCHD",
  "VUG","SCHG","MGK","KOMP",
  // International
  "EEM","VWO","EFA","IEFA","VXUS","VEA","VEU","VSS","SCZ","IEMG",
  "EWJ","EWG","EWQ","EWU","EWY","FXI","EWZ","INDA","EWW","EPP",
  "ILF","FEZ","VGK","SCHF","BKF","ASHR","KWEB",
  // Bonds / Fixed Income
  "TLT","IEF","SHY","BND","AGG","HYG","LQD","JNK","TIP","BIL",
  "GOVT","SCHO","SCHR","SCHZ","VCIT","VCSH","VCLT","EMB","PCY","BKLN",
  // Commodity
  "GLD","SLV","USO","UNG","DBC","GSG","DJP","USCI","PPLT","PALL",
  "CPER","GLDM","IAU","BNO","OIL","UGA",
  // Precious Metals / Miners
  "PHYS","PSLV","SGOL","GDX","GDXJ","GOEX","SIL","SILJ",
  // Crypto-linked
  "IBIT","FBTC","ETHU","BITB","ARKB","HODL","BITO","BITX","WGMI",
  "BKCH","BITS","DAPP",
  // Cybersecurity
  "HACK","BUG","CIBR","WCBR","IHAK",
  // Technology / Software
  "VGT","FTEC","IYW","XNTK","IGV","XSW","AIQ","IGPT","FDN",
  // Defense / Space
  "ITA","PPA","XAR","SHLD","DFEN","ARKX","UFO","ROKT",
  // Energy
  "XOP","OIH","URA",
  // Consumer / Leisure
  "ITB","JETS","AWAY","PEJ","PBJ","BETZ",
  // Thematic
  "TAN","ICLN","QCLN","PBW","PBD","ERTH","LIT","REMX","BOTZ","ROBO",
  "KOID","HUMN","HOID","ROBT","BOTT","CROB","CBOT",
  "CLOU","SKYY","WCLD","FINX","GNOM","IPAY","SOCL","ESPO","BATT","PRNT","IDRV",
  "GAMR","MSOS","MJ","YOLO",
  "QTUM","DRIV","KARS","COPX","BITQ","BLOK","SKYU","PSI","XSD","SBIO",
  "PBE","SPHQ","MOAT","IVV",
  "URNM","PAVE","ZAP",
  // Leveraged / Inverse
  "TQQQ","SQQQ","SPXL","SPXS","QLD","SSO","UPRO","SH","SDS","PSQ",
  "TECL","LABU","LABD","FAS","FAZ","SOXL","SOXS",
  // Dividend / Income
  "JEPI","JEPQ","QYLD","XYLD","NUSI","GOF","PDI","PGX","PFF","DSL",
  // Real Estate / Infra
  "VNQ","SCHH","REET","SRVR","VPN","TOLZ",
]

// ── Crypto universe (Binance USDT pairs) ──────────────────────────────────
// Static baseline of majors + liquid alts. Augmented at runtime by the
// dynamic Binance top-N pull (see binance.ts) so the universe stays current
// without code changes.
export const CRYPTO_UNIVERSE = [
  // Majors / large caps
  "BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","ADAUSDT","AVAXUSDT",
  "DOTUSDT","LINKUSDT","DOGEUSDT","SUIUSDT","ARBUSDT","OPUSDT",
  "ATOMUSDT","NEARUSDT","APTUSDT","FETUSDT","INJUSDT","SEIUSDT",
  "TIAUSDT","BNBUSDT","TRXUSDT","BCHUSDT","LTCUSDT","XLMUSDT",
  "HBARUSDT","SHIBUSDT","UNIUSDT","AAVEUSDT","ETCUSDT","ICPUSDT",
  "FILUSDT","VETUSDT","ALGOUSDT","MKRUSDT","RENDERUSDT","RUNEUSDT",
  "ARUSDT","LDOUSDT","MNTUSDT","GRTUSDT","THETAUSDT","XMRUSDT",
  "EOSUSDT","QNTUSDT","FLOWUSDT","SANDUSDT","MANAUSDT","AXSUSDT",
  "GALAUSDT","CHZUSDT","ENJUSDT","SNXUSDT","CRVUSDT","COMPUSDT",
  "DYDXUSDT","PENDLEUSDT","PEPEUSDT","WIFUSDT","BONKUSDT","FLOKIUSDT",
  "TAOUSDT","ARKMUSDT","WLDUSDT","STRKUSDT","MANTAUSDT","METISUSDT",
  // DeFi / infra
  "JUPUSDT","PYTHUSDT","ONDOUSDT","ENAUSDT","AEROUSDT","JTOUSDT",
  "STXUSDT","KASUSDT","ZROUSDT","ETHFIUSDT","EIGENUSDT","GMXUSDT",
  "RAYUSDT","KSMUSDT","XTZUSDT","IMXUSDT","RNDRUSDT","CAKEUSDT",
  "1INCHUSDT","BALUSDT","SUSHIUSDT","YFIUSDT","LRCUSDT","ZECUSDT",
  "DASHUSDT","NEOUSDT","WAVESUSDT","ANKRUSDT","CELOUSDT","KAVAUSDT",
  // L1s / L2s / new entrants
  "TONUSDT","APTUSDT","SEIUSDT","SUIUSDT","TIAUSDT","MANTAUSDT",
  "STRKUSDT","METISUSDT","LDOUSDT","OPUSDT","ARBUSDT","MATICUSDT",
  "POLUSDT","AVAXUSDT","NEARUSDT","FTMUSDT","SUIUSDT","SEIUSDT",
  // AI / DePIN / RWA
  "RNDRUSDT","FETUSDT","OCEANUSDT","AGIXUSDT","WLDUSDT","TAOUSDT",
  "ARKMUSDT","IOUSDT","AKTUSDT","ARUSDT","RENDERUSDT","LPTUSDT",
  "ONDOUSDT","RIOUSDT","RPLUSDT","GALAUSDT",
  // Memes / culture
  "PEPEUSDT","WIFUSDT","BONKUSDT","FLOKIUSDT","POPCATUSDT","MEMEUSDT",
  "TURBOUSDT","BABYDOGEUSDT","SHIBUSDT","DOGEUSDT","FOMOUSDT","NEIROUSDT",
  // Additional popular
  "MORPHOUSDT","BLURUSDT","PUMPUSDT","PENGUUSDT","ORDIUSDT",
  "JSTUSDT","SPELLUSDT","EGLDUSDT","APEUSDT","HMSTRUSDT","GRAMUSDT",
  "GUNUSDT","THEUSDT","SYNUSDT","SKLUSDT","DEXEUSDT",
  "HYPEUSDT","WLFIUSDT",
]

// ── Commodity universe (AMEX ETFs) ────────────────────────────────────────
export const COMMODITY_UNIVERSE = [
  "AMEX:GLD","AMEX:SLV","AMEX:USO","AMEX:UNG","AMEX:DBC","AMEX:PPLT","AMEX:PALL","AMEX:CPER","AMEX:WEAT","AMEX:CORN",
  "AMEX:SOYB","AMEX:CANE","AMEX:COW","AMEX:BAL","AMEX:CAFE","AMEX:SGG","AMEX:JO","AMEX:NIB","AMEX:DBA","AMEX:JJG",
  "AMEX:GLDM","AMEX:IAU","AMEX:BNO","AMEX:OIL","AMEX:UGA","AMEX:GSG","AMEX:DJP","AMEX:USCI",
]

// ── Canadian ETFs (TSX) ───────────────────────────────────────────────────
// Reddit/Twitter favorites for TFSAs: all-in-one asset-allocation portfolios,
// S&P 500 / Nasdaq 100 trackers, bonds, cash equivalents and dividends.
// TradingView's US scanner won't have these, so they're resolved via Yahoo
// fallback with the .TO suffix while displaying the bare ticker.
export const CANADIAN_ETFS: { symbol: string; yahooSymbol: string }[] = [
  // All-in-one asset allocation
  { symbol: "XEQT", yahooSymbol: "XEQT.TO" },
  { symbol: "VEQT", yahooSymbol: "VEQT.TO" },
  { symbol: "XGRO", yahooSymbol: "XGRO.TO" },
  { symbol: "VGRO", yahooSymbol: "VGRO.TO" },
  { symbol: "XBAL", yahooSymbol: "XBAL.TO" },
  { symbol: "VBAL", yahooSymbol: "VBAL.TO" },
  { symbol: "VCNS", yahooSymbol: "VCNS.TO" },
  // US / broad equity
  { symbol: "VFV", yahooSymbol: "VFV.TO" },
  { symbol: "VSP", yahooSymbol: "VSP.TO" },
  { symbol: "VUN", yahooSymbol: "VUN.TO" },
  { symbol: "XSP", yahooSymbol: "XSP.TO" },
  { symbol: "HXS", yahooSymbol: "HXS.TO" },
  { symbol: "XUU", yahooSymbol: "XUU.TO" },
  { symbol: "XAW", yahooSymbol: "XAW.TO" },
  { symbol: "XIC", yahooSymbol: "XIC.TO" },
  { symbol: "ZSP", yahooSymbol: "ZSP.TO" },
  { symbol: "ZCN", yahooSymbol: "ZCN.TO" },
  { symbol: "ZQQ", yahooSymbol: "ZQQ.TO" },
  { symbol: "QQC", yahooSymbol: "QQC.TO" },
  { symbol: "XQQ", yahooSymbol: "XQQ.TO" },
  { symbol: "HXQ", yahooSymbol: "HXQ.TO" },
  { symbol: "TEC", yahooSymbol: "TEC.TO" },
  { symbol: "XIT", yahooSymbol: "XIT.TO" },
  { symbol: "ZEA", yahooSymbol: "ZEA.TO" },
  { symbol: "ZEM", yahooSymbol: "ZEM.TO" },
  // Bonds
  { symbol: "ZAG", yahooSymbol: "ZAG.TO" },
  { symbol: "XBB", yahooSymbol: "XBB.TO" },
  { symbol: "VAB", yahooSymbol: "VAB.TO" },
  { symbol: "VSB", yahooSymbol: "VSB.TO" },
  { symbol: "XSB", yahooSymbol: "XSB.TO" },
  { symbol: "ZUAG", yahooSymbol: "ZUAG.TO" },
  // Cash equivalents
  { symbol: "CASH", yahooSymbol: "CASH.TO" },
  { symbol: "PSA", yahooSymbol: "PSA.TO" },
  // Dividend
  { symbol: "VDY", yahooSymbol: "VDY.TO" },
  { symbol: "XEI", yahooSymbol: "XEI.TO" },
  { symbol: "ZDV", yahooSymbol: "ZDV.TO" },
  { symbol: "ZLB", yahooSymbol: "ZLB.TO" },
  { symbol: "VCE", yahooSymbol: "VCE.TO" },
]
