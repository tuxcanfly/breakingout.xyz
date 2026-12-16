# breakingout.xyz

Momentum breakout screener bridging [Unusual Breakouts](https://www.unusualbreakouts.com/learn) and [@0xaporia](https://x.com/0xaporia).

Live at **https://breakingout.xyz**

---

## Tech

React 19 + TypeScript + Tailwind CSS v4 (Solarized Light)  
Express + Puppeteer (screener scraper)  
Recharts · Finviz embeds · NAAIM regime filter

## Data sources

All free, no API key required.

| Source | Used for |
| --- | --- |
| TradingView scanner | Quotes, moving averages, RSI, volume |
| Yahoo Finance | Fallback quotes, EU listings, trending |
| ApeWisdom | Retail trending tickers |
| Nitter (public instances) | Tracked X accounts → Intel feed. Override with `NITTER_INSTANCES` |
| Cboe delayed quotes | Equity/ETF option chains — IV, greeks, volume, open interest |
| Deribit public API | BTC/ETH options (the only free crypto options feed) |
| Nasdaq | Per-symbol earnings dates |
| SEC EDGAR | Filings: 8-K, 13D/G stakes, 425 mergers, Form 4. Set `SEC_USER_AGENT` to a descriptive string including a contact URL/email |
| Google News RSS | Headlines (catalyst confirmation only) |
| ClinicalTrials.gov | Trial milestones for biotech |

Optional environment variables: `DEEPSEEK_API_KEY` (AI insight), `FINNHUB_API_KEY`
(analyst ratings), `NAAIM_VALUE` / `NAAIM_DATE` (NAAIM exposure — now
subscription-only, so it is hidden unless set), `SEC_USER_AGENT`,
`NITTER_INSTANCES`, `DISABLE_REFRESH=1` to stop the 15-minute server refresh.

## Signal scorecard

After every refresh the server saves a compact daily snapshot (price, scores and
signal tags per asset) to `data/history/YYYY-MM-DD.json.gz`, one file per New York
trading date. The **Scorecard** view (`c`, or `/api/scorecard?category=stocks`)
treats the first day a name gains a tag as an entry and reports forward 1W / 1M /
3M returns, hit rate, and excess over the median same-category return. History
cannot be backfilled, so results fill in as snapshots accumulate. Use the KV setup below or set `HISTORY_DIR` to a persistent disk.
With neither, redeploying on an ephemeral host discards the history.

### Cloudflare KV on Render

1. Create a dedicated [KV namespace](https://developers.cloudflare.com/kv/get-started/). Create an API token restricted to that Cloudflare account with Workers KV Storage read and write access. Treat it as a secret.
2. Before redeploying, copy existing daily gzip files from the running server if you have filesystem access. To seed a missing day from a backup, supply the three variables below from your secrets manager in the process environment, then run `npm run history:seed -- data/production-backup/YYYY-MM-DD.json.gz` from `dashboard/`. Run once per file before starting the production writer. The command skips dates already listed in KV. Keep the original files until verified.
3. Set the same variables in Render's service environment and deploy. Keep them server-side. Never use a `VITE_` prefix or commit a token.

| Variable | Value |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID |
| `HISTORY_KV_NAMESPACE_ID` | ID of the dedicated namespace |
| `HISTORY_KV_TOKEN` | Cloudflare API token |

The server lists keys on startup, restores missing days in batches of up to 100 and refreshes the latest cached day. Each successful refresh replaces one `scorecard:v1:YYYY-MM-DD` key with base64-encoded gzip. Dates use New York time. Run one production writer per namespace. Use separate namespaces for testing. Failed uploads retry with backoff from one to 15 minutes. Pending uploads can be lost if the host discards its disk and restarts before a successful write.

Check `/api/health` for `history.state`, `history.lastSaved` (New York date), `history.pending` and `historyDays`. The Scorecard shows the sync state. After a restart, confirm the first date and history count were preserved. A successful sync cannot recover dates lost before KV was enabled.

The [daily workflow](../.github/workflows/scorecard.yml) runs at 22:17 UTC on the default branch with GitHub Actions enabled. It requests the public health endpoint to wake a sleeping Render service and checks for a recent refresh and today's confirmed KV write. It fails visibly if verification times out. It can also be run manually from Actions. It needs no Cloudflare credentials. For a fork, change the production URL. Monitor scheduled runs because GitHub may delay them or disable them in inactive public repositories.

Run `npm run test:history` to simulate a cold start, retries, corrupt history and KV pagination without using production credentials.

## Local dev

```bash
cd dashboard
npm install
npm run dev
```

## Production with PM2

```bash
cd dashboard
npm install
npm run build
npm run pm2:start
```

Other PM2 commands:

```bash
npm run pm2:restart   # restart the process
npm run pm2:stop      # stop the process
npm run pm2:logs      # tail logs
npm run pm2:delete    # remove from pm2
```

Logs are written to `dashboard/logs/`.

## Deploy to Fly.io


```bash
# Install Fly CLI
curl -fsSL https://fly.io/install.sh | sh

# Login
fly auth login

# Launch (first time)
fly launch --no-deploy

# Deploy
fly deploy

# Add domain
fly certs add breakingout.xyz
```

Then set a CNAME at your registrar pointing to `breakingout.fly.dev`.

## Performance checks

Run these in `dashboard/` with Node 22.

- `npm run test:performance` checks scorecard results, watchlist isolation and eviction, same-day invalidation, warm-cache recovery and browser poll reuse. It uses temporary fixtures and no network.
- `npm run bench` reads the local dashboard cache. To compare revisions, pass the same file to each with `npm run bench -- /path/to/dashboard-cache.json.gz`. Plain JSON works too. Copy the benchmark script to older revisions that lack it.
- `npm run typecheck`, `npm run lint` and `npm run build` check the application, server entry point, benchmark and production bundle.

### Local measurements

Baseline commit `315df61`, Node 22.23.1, 1,178 cached assets, fixture hash `ad8452205ec7`. The benchmark replays a single real snapshot with 35 days of deterministic price changes and tag transitions in a temporary directory. Times below are medians of three runs. CPU is process CPU per call averaged within each run. The unchanged poll uses a simulated Fetch response and a storage write counter.

| In-process workload | Before | After |
| --- | ---: | ---: |
| Cold filtered scorecard, including history load | 55.93 ms | 51.75 ms |
| Cold CPU | 84.23 ms | 85.66 ms |
| Repeated filtered page, 30 symbols | 21.01 ms | 0.0054 ms |
| Repeated filtered page CPU | 32.14 ms | 0.0312 ms |
| Four alternating watchlists, CPU including misses | 20.43 ms | 2.39 ms |
| Unchanged poll, client processing | 7.83 ms | 0.0057 ms |
| Retained JS heap after GC | 21.1 MiB | 18.1 MiB |
| Peak resident memory of benchmark process | 228.8 MiB | 160.0 MiB |

All five output fingerprints matched. Microsecond timings are sensitive to runtime noise. Use the regression checks for correctness and avoided work, and compare multiple runs for timing changes.

A separate loopback test ran both builds with feed refresh disabled and the same replay. Alternating two filtered pages over one HTTP connection took 20.73 ms vs 0.415 ms median after five warmups, across 55 measured calls. With a new connection per request the median was 21.47 ms vs 0.752 ms. Filtered response bodies fell from 20,796 to 2,723 bytes with gzip. Chromium downloaded 447,081 vs 118,797 bytes of JS and CSS and recorded five vs one dashboard storage writes across initial load and four unchanged refreshes. Results exclude production network conditions, live provider latency and actual user concurrency.

### Operational tradeoffs

- The filtered scorecard cache holds up to eight selections and 10,000 combined entries. Each cached scorecard can reuse four compressed pages. Recording a snapshot invalidates the results and category medians. Larger selections still work and bypass the filtered cache when over budget.
- New warm snapshots use atomic replacement of `data/dashboard-cache.json.gz`. The fixture compressed from 884,424 to 131,342 bytes. A legacy JSON file remains readable as a fallback and still occupies space if present. Brotli sidecars add about 119 KB to the build. Daily history retention is unchanged.
- Render checks `/api/live` for process liveness with an empty response. Use `/api/health` to monitor data freshness. Upstream failures can leave a live process serving stale data.
