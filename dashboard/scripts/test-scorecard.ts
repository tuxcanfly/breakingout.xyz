// Sanity checks for the signal scorecard on synthetic snapshot history.
// Run: npx tsx scripts/test-scorecard.ts
import assert from "node:assert/strict"
import { computeScorecard, scorecardPage, type Snapshot, type SnapshotRow } from "../server/history.js"

const day = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 86400000).toISOString().slice(0, 10)

// Deterministic case: AAA enters "coil" on day 1 at 100 and is 110 on day 8;
// the universe median (AAA, BBB, CCC) moves +0% over the same window.
{
  const prices: Record<string, number[]> = {
    AAA: [100, 100, 101, 102, 103, 104, 105, 107, 110],
    BBB: [50, 50, 50, 50, 50, 50, 50, 50, 50],
    CCC: [20, 20, 20, 20, 20, 20, 20, 20, 18],
  }
  const snaps: Snapshot[] = prices.AAA.map((_, i) => ({
    date: day(i),
    rows: Object.entries(prices).map(([s, p]): SnapshotRow => ({
      s,
      c: "stocks",
      p: p[i],
      t: s === "AAA" && i >= 1 ? ["coil"] : [],
    })),
  }))
  for (const ids of [[], ["stocks:BBB"], ["crypto:AAA"]]) {
    const filtered = computeScorecard(snaps, undefined, new Set(ids))
    assert.equal(filtered.recent.length, 0)
    assert.ok(filtered.signals.every((signal) => signal.entries === 0))
  }
  const sc = computeScorecard(snaps)
  assert.deepEqual(computeScorecard(snaps, undefined, new Set(["stocks:AAA"])), sc)
  const coil = sc.signals.find((x) => x.tag === "coil")!
  assert.equal(coil.entries, 1, "tag persisting across days counts once")
  assert.equal(coil.horizons["1w"].n, 1)
  assert.equal(coil.horizons["1w"].avgReturn, 10)
  assert.equal(coil.horizons["1w"].avgExcess, 10)
  assert.equal(coil.horizons["1w"].hitRate, 100)
  assert.equal(coil.horizons["1m"].n, 0, "1M not matured yet")
  assert.equal(coil.horizons["1m"].open.n, 1)
  assert.equal(coil.horizons["1m"].open.avgReturn, 10)
  assert.equal(scorecardPage(sc, "", 0, new URLSearchParams("status=matured&horizon=1w")).recentTotal, 1)
  assert.equal(scorecardPage(sc, "", 0, new URLSearchParams("status=open&horizon=1w")).recentTotal, 0)
  assert.equal(scorecardPage(sc, "", 0, new URLSearchParams("status=open&horizon=1m")).recentTotal, 1)
  assert.equal(coil.open.n, 0, "matured at 1W, so not open")
  assert.equal(sc.recent[0].symbol, "AAA")
  assert.equal(sc.recent[0].returnToDate, 10)
  console.log("✓ deterministic entry/return/excess")
}

// First snapshot and post-gap snapshots don't create entries.
{
  const snaps: Snapshot[] = [0, 10].map((d) => ({ date: day(d), rows: [{ s: "X", c: "stocks", p: 1, t: ["coil"] }] }))
  snaps[0].rows[0].t = []
  assert.equal(computeScorecard(snaps).signals.find((x) => x.tag === "coil")!.entries, 0)
  console.log("✓ gaps don't fabricate entries")
}

// Random walk with a planted edge: names entering "coil" drift up afterwards.
{
  let seed = 42
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32)
  const syms = Array.from({ length: 80 }, (_, i) => `S${i}`)
  const price = new Map(syms.map((s) => [s, 100]))
  const coilUntil = new Map<string, number>()
  const snaps: Snapshot[] = []
  for (let d = 0; d < 150; d++) {
    for (const s of syms) {
      const boost = (coilUntil.get(s) ?? -1) >= d - 30 && coilUntil.has(s) ? 0.004 : 0
      price.set(s, price.get(s)! * (1 + (rnd() - 0.5) * 0.04 + boost))
      if (d > 0 && rnd() < 0.01) coilUntil.set(s, d)
    }
    snaps.push({
      date: day(d),
      rows: syms.map((s) => ({ s, c: "stocks", p: price.get(s)!, t: coilUntil.get(s) === d ? ["coil"] : [] })),
    })
  }
  const coil = computeScorecard(snaps).signals.find((x) => x.tag === "coil")!
  assert.ok(coil.entries > 50, `enough entries (${coil.entries})`)
  assert.ok((coil.horizons["1m"].avgExcess ?? 0) > 5, `planted edge shows up (${coil.horizons["1m"].avgExcess}%)`)
  console.log(`✓ planted edge: ${coil.entries} entries, 1M avg excess ${coil.horizons["1m"].avgExcess}%, beat ${coil.horizons["1m"].beatRate}%`)
}

// Category filter keeps baselines per category.
{
  const snaps: Snapshot[] = [0, 1, 8].map((d, i) => ({
    date: day(d),
    rows: [
      { s: "BTC", c: "crypto", p: [100, 100, 200][i], t: i ? ["breakout"] : [] },
      { s: "AAA", c: "stocks", p: 10, t: [] },
    ],
  }))
  assert.equal(computeScorecard(snaps, "stocks").signals.find((x) => x.tag === "breakout")!.entries, 0)
  const crypto = computeScorecard(snaps, "crypto").signals.find((x) => x.tag === "breakout")!
  assert.equal(crypto.horizons["1w"].avgReturn, 100)
  assert.equal(crypto.horizons["1w"].avgExcess, 0, "lone asset is its own baseline")
  console.log("✓ category filter")
}

// Price glitches (bad prints, symbol reuse) are excluded rather than averaged.
{
  const snaps: Snapshot[] = [0, 1, 8].map((d, i) => ({
    date: day(d),
    rows: [
      { s: "GLT", c: "stocks", p: [1, 1, 500][i], t: i ? ["coil"] : [] },
      { s: "AAA", c: "stocks", p: 10, t: [] },
    ],
  }))
  const coil = computeScorecard(snaps).signals.find((x) => x.tag === "coil")!
  assert.equal(coil.entries, 1)
  assert.equal(coil.horizons["1w"].n, 0)
  console.log("✓ glitch prices excluded")
}

// Open cohort is by age: newest-day entries count, week-old entries without an exit don't.
{
  const snaps: Snapshot[] = [0, 1, 20, 21].map((d, i) => ({
    date: day(d),
    rows: [
      { s: "OLD", c: "stocks", p: 10, t: i >= 1 ? ["coil"] : [] },
      { s: "NEW", c: "stocks", p: 10, t: i === 3 ? ["coil"] : [] },
    ],
  }))
  const coil = computeScorecard(snaps).signals.find((x) => x.tag === "coil")!
  assert.equal(coil.entries, 2)
  assert.equal(coil.horizons["1w"].n, 0, "OLD has no exit within tolerance")
  assert.equal(coil.open.n, 1, "only NEW is open")
  assert.equal(coil.open.avgReturn, 0)
  console.log("✓ open cohort by age")
}

// Same-day entries sort by tag. A busy tag must not hide a later one.
{
  const snaps: Snapshot[] = [0, 1].map((d) => ({
    date: day(d),
    rows: Array.from({ length: 201 }, (_, i): SnapshotRow => ({
      s: `X${i}`, c: "stocks", p: 10, t: d ? [i === 200 ? "trending" : "coil"] : [],
    })),
  }))
  const sc = computeScorecard(snaps)
  assert.equal(sc.recent.length, 201)
  assert.equal(scorecardPage(sc, "", 0, new URLSearchParams("search=x200")).recentTotal, 1)
  assert.equal(scorecardPage(sc, "", 0, new URLSearchParams("sort=tag")).recent[0].symbol, "X200")
  const trending = scorecardPage(sc, "trending", 0)
  assert.deepEqual(trending.recent.map((e) => e.symbol), ["X200"])
  assert.equal(trending.recentTotal, 1)
  assert.equal(trending.signals, sc.signals)
  const pages = [0, 1, 2, 3].flatMap((page) => scorecardPage(sc, "coil", page).recent)
  assert.deepEqual(pages, sc.recent.filter((e) => e.tag === "coil"))
  assert.equal(scorecardPage(sc, "", 3).recent.at(-1)?.symbol, "X200")
  console.log("✓ signal filtering before pagination and complete page coverage")
}
