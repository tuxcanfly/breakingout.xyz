// Deterministic checks for work avoided, independent of machine speed.
import assert from "node:assert/strict"
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { getScorecard, recordSnapshot, scorecardPage } from "../server/history.js"
import { readWarmCache, writeWarmCache } from "../server/warm-cache.js"
import type { DashboardData } from "../server/types.js"
import { fetchDashboard } from "../src/lib/api.js"

const dir = mkdtempSync(join(tmpdir(), "breakingout-test-"))
process.env.HISTORY_DIR = dir

function fixture(day: number, price = 110) {
  return {
    stocks: Array.from({ length: 100 }, (_, i) => ({
      symbol: "ABC" + i, category: "stocks", price: i && day === 9 ? price : 100,
      tags: day > 1 && i === 0 ? ["coil"] : [],
    })),
    crypto: [], etfs: [], commodities: [], market: {},
    lastUpdated: new Date(Date.UTC(2026, 0, day, 18)).toISOString(),
  } as unknown as DashboardData
}

try {
  for (const day of [1, 2, 9]) recordSnapshot(fixture(day))
  const ids = ["stocks:ABC0", "stocks:ABC1"]
  const first = getScorecard(undefined, new Set(ids))
  assert.equal(first.recent[0].excessToDate, -10)
  assert.equal(getScorecard("crypto", new Set(ids)).recent.length, 0)
  assert.equal(getScorecard(undefined, new Set()).recent.length, 0)
  assert.equal(getScorecard(undefined, new Set(ids.slice().reverse())), first)
  assert.equal(getScorecard().recent[0].excessToDate, -10)
  const page = scorecardPage(first, "", 0, new URLSearchParams("sort=date&asc=0"))
  assert.deepEqual(page.recent, first.recent)
  assert.notEqual(page.recent, first.recent)
  for (let i = 0; i < 10; i++) getScorecard(undefined, new Set(["stocks:ABC" + i]))
  assert.notEqual(getScorecard(undefined, new Set(ids)), first)
  recordSnapshot(fixture(9, 120))
  assert.equal(getScorecard(undefined, new Set(ids)).recent[0].excessToDate, -20)
  assert.equal(getScorecard().recent[0].excessToDate, -20)
  console.log("✓ filter isolation, bounded eviction and same-day benchmark invalidation")

  const file = join(dir, "dashboard-cache.json")
  writeFileSync(file, JSON.stringify(fixture(1)))
  assert.deepEqual(readWarmCache(file), fixture(1))
  await writeWarmCache(file, fixture(2))
  assert.deepEqual(readWarmCache(file), fixture(2))
  assert.ok(statSync(file + ".gz").size < statSync(file).size)
  writeFileSync(file + ".gz", "corrupt")
  assert.deepEqual(readWarmCache(file), fixture(1))
  console.log("✓ compressed warm start, legacy fallback and corruption recovery")

  let writes = 0, requests = 0, version = 1
  Object.defineProperty(globalThis, "localStorage", { value: { setItem() { writes++ } } })
  globalThis.fetch = async (_, init) => {
    requests++
    if (!version) throw new Error("offline")
    const etag = `"${version}"`
    if (new Headers(init?.headers).get("if-none-match") === etag) return new Response(null, { status: 304 })
    return Response.json(fixture(version), { headers: { ETag: etag } })
  }
  const [a, b] = await Promise.all([fetchDashboard(), fetchDashboard()])
  assert.equal(requests, 1)
  assert.equal(a, b)
  assert.equal(await fetchDashboard(), a)
  assert.equal(writes, 1)
  version = 0
  await assert.rejects(fetchDashboard(), /offline/)
  version = 2
  assert.deepEqual(await fetchDashboard(), fixture(2))
  assert.equal(writes, 2)
  console.log("✓ overlapping polls, 304 reuse, error recovery and changed data")
} finally {
  rmSync(dir, { recursive: true, force: true })
}
