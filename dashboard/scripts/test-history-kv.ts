import assert from "node:assert/strict"
import { mkdtempSync, rmSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { gzipSync, gunzipSync } from "node:zlib"
import { HistoryKV, kvConfig } from "../server/history-kv.js"
import type { DashboardData } from "../server/types.js"

const prefix = "scorecard:v1:"
const dir = mkdtempSync(join(tmpdir(), "scorecard-kv-"))
const values = new Map<string, string>()
const day = (d: number) => `2026-01-${String(d).padStart(2, "0")}`
function fixture(d: number, price = 100) {
  return {
    stocks: [{ symbol: "AAA", category: "stocks", price, tags: d === 1 ? [] : ["coil"] }],
    crypto: [], etfs: [], commodities: [], lastUpdated: day(d) + "T20:00:00Z",
  } as unknown as DashboardData
}
async function boot(id: string) {
  process.env.HISTORY_DIR = join(dir, id)
  // Fresh module state and empty disk, same simulated external namespace.
  const app: typeof import("../server/history.js") = await import(`../server/history.ts?boot=${id}`)
  await app.startHistory()
  return app
}

let failWrites = false, failList = false
let listCalls = 0
globalThis.fetch = async (input, init) => {
  const url = new URL(String(input))
  assert.equal(url.origin, "https://api.cloudflare.com")
  assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer test")
  const ok = (result: unknown) => Response.json({ success: true, result })
  if (url.pathname.endsWith("/keys")) {
    listCalls++
    if (failList) return new Response(null, { status: 503 })
    assert.equal(url.searchParams.get("prefix"), prefix)
    if (!url.searchParams.has("cursor")) {
      return Response.json({ success: true, result: [], result_info: { cursor: "next+/=" } })
    }
    assert.equal(url.searchParams.get("cursor"), "next+/=")
    return ok([...values.keys()].map(name => ({ name })))
  }
  if (url.pathname.endsWith("/bulk/get")) {
    const { keys } = JSON.parse(String(init?.body))
    assert.ok(keys.length <= 100)
    return ok({ values: Object.fromEntries(keys.map((key: string) => [key, values.get(key) ?? null])) })
  }
  assert.equal(init?.method, "PUT")
  assert.equal(new Headers(init.headers).get("content-type"), "application/octet-stream")
  if (failWrites) return new Response(null, { status: 429 })
  const key = decodeURIComponent(url.pathname.split("/").pop()!)
  values.set(key, String(init.body))
  return ok(null)
}

try {
  delete process.env.HISTORY_KV_TOKEN
  delete process.env.HISTORY_KV_NAMESPACE_ID
  assert.equal((await boot("local")).historyStatus().state, "local")
  process.env.HISTORY_KV_NAMESPACE_ID = "ns"
  assert.equal((await boot("partial")).historyStatus().state, "misconfigured")
  assert.equal(listCalls, 0)
  process.env.CLOUDFLARE_ACCOUNT_ID = "account"
  process.env.HISTORY_KV_TOKEN = "test"
  const server = await boot("first")
  server.recordSnapshot(fixture(1))
  await server.syncHistory()
  failWrites = true
  server.recordSnapshot(fixture(2))
  await server.syncHistory()
  assert.equal(server.historyStatus().state, "degraded")
  assert.equal(server.getScorecard().recent.length, 1)
  server.recordSnapshot(fixture(2, 105))
  server.recordSnapshot(fixture(3, 115))
  failWrites = false
  await server.syncHistory()
  assert.deepEqual(server.historyStatus(), { state: "synced", lastSaved: day(3), pending: 0 })
  assert.equal(values.size, 3)
  assert.equal(JSON.parse(gunzipSync(Buffer.from(values.get(prefix + day(2))!, "base64")).toString())[0].p, 105)

  const restored = await boot("cold")
  assert.equal(restored.historyDays(), 3)
  assert.deepEqual(restored.getScorecard(), server.getScorecard())
  assert.ok(existsSync(join(dir, "cold", day(2) + ".json.gz")))
  const valid = values.get(prefix + day(2))!
  values.set(prefix + day(2), gzipSync("[{}]").toString("base64"))
  const damaged = await boot("damaged")
  assert.equal(damaged.historyStatus().state, "degraded")
  assert.equal(damaged.historyDays(), 2)
  const partial = damaged.getScorecard()
  values.set(prefix + day(2), valid)
  await damaged.syncHistory()
  assert.notEqual(damaged.getScorecard(), partial)
  assert.deepEqual(damaged.getScorecard(), server.getScorecard())

  failList = true
  const offline = await boot("offline")
  assert.equal(offline.historyStatus().state, "degraded")
  offline.recordSnapshot(fixture(3, 130))
  failList = false
  await offline.syncHistory()
  assert.equal(offline.getScorecard().recent[0].lastPrice, 130)
  assert.equal(offline.historyDays(), 3)
  const store = new HistoryKV(kvConfig()!)
  const dates = Array.from({ length: 201 }, (_, i) => new Date(i * 86400000).toISOString().slice(0, 10))
  const read = []
  for await (const item of store.read(dates)) read.push(item.date)
  assert.deepEqual(read, dates)
  console.log("✓ KV configuration, paging, upload retry, date rollover, cold recovery and corrupt data")
} finally {
  rmSync(dir, { recursive: true, force: true })
}
