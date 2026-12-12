// Run with node --expose-gc --import tsx scripts/bench-dashboard.ts
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { gzipSync, gunzipSync } from "node:zlib"
import { createHash } from "node:crypto"
import { getScorecard, scorecardPage, toSnapshot } from "../server/history.js"
import { fetchDashboard } from "../src/lib/api.js"

const file = process.argv[2] ?? (existsSync("data/dashboard-cache.json.gz") ? "data/dashboard-cache.json.gz" : "data/dashboard-cache.json")
const bytes = readFileSync(file)
const raw = (file.endsWith(".gz") ? gunzipSync(bytes) : bytes).toString("utf8")
const rows = toSnapshot(JSON.parse(raw))!.rows
const dir = mkdtempSync(join(tmpdir(), "dashboard-bench-"))
process.env.HISTORY_DIR = dir
const ids = new Set(rows.slice(0, 30).map(r => r.c + ":" + r.s))
const hash = (data: unknown) => createHash("sha256").update(JSON.stringify(data)).digest("hex").slice(0, 12)

async function measure(name: string, n: number, run: (i: number) => unknown) {
  global.gc?.()
  const cpu = process.cpuUsage()
  const times = []
  let last
  for (let i = 0; i < n; i++) {
    const start = performance.now()
    last = await run(i)
    times.push(performance.now() - start)
  }
  const used = process.cpuUsage(cpu)
  times.sort((a,b) => a-b)
  console.log(name, { n, medianMs: +times[Math.floor(n/2)].toFixed(4),
    p95Ms: +times[Math.floor(n*.95)].toFixed(4), cpuMsPerCall: (used.user + used.system)/1000/n, hash: hash(last) })
}

try {
  console.log({ rows: rows.length, rawBytes: Buffer.byteLength(raw), gzipBytes: gzipSync(raw).length, fixture: hash(raw) })
  // Replay a single local universe, with deterministic synthetic prices and tag changes.
  for (let d=0; d<35; d++) {
    const replay = rows.map((r,i) => ({ ...r, p: r.p*(1+((i*d)%19)/100), t: (d+i)%5 ? r.t : [] }))
    const date = new Date(Date.UTC(2026,0,d+1)).toISOString().slice(0,10)
    writeFileSync(join(dir, date+".json.gz"), gzipSync(JSON.stringify(replay)))
  }
  const page = (i: number) => scorecardPage(getScorecard(undefined, ids), "", i%2)
  await measure("cold filtered", 1, () => page(0))
  await measure("filtered paging", 20, page)
  const watches = Array.from({ length: 4 }, (_, i) =>
    new Set(rows.slice(i*30, i*30+30).map(r => r.c + ":" + r.s)))
  await measure("rotating watchlists", 24, i => scorecardPage(getScorecard(undefined, watches[i%4]), "", 0))
  const all = getScorecard()
  await measure("all paging", 100, i => scorecardPage(all, "", i%5))
  global.gc?.()
  console.log({ heapMiB: process.memoryUsage().heapUsed/2**20, peakRSSMiB: process.resourceUsage().maxRSS/1024 })
  let writes = 0, bodies = 0
  Object.defineProperty(globalThis, "localStorage", { value: { setItem() { writes++ } } })
  // Model browser cache revalidation. A transparent 304 still delivers a cached 200 body to JS.
  globalThis.fetch = async (_, init) => {
    if (new Headers(init?.headers).get("if-none-match") === '"stable"') return new Response(null, { status: 304 })
    bodies++
    return new Response(raw, { headers: { ETag: '"stable"' } })
  }
  await fetchDashboard()
  await measure("unchanged client poll", 50, () => fetchDashboard())
  console.log({ writes, bodies })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
