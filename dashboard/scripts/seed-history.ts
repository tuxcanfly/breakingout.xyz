// Import an explicit backup before deployment. Never replace an existing day.
import { readFileSync } from "node:fs"
import { basename } from "node:path"
import { decodeSnapshot } from "../server/history.js"
import { HistoryKV, kvConfig } from "../server/history-kv.js"

const file = process.argv[2]
const date = file && /^(\d{4}-\d{2}-\d{2})\.json\.gz$/.exec(basename(file))?.[1]
if (!date) throw new Error("Pass one YYYY-MM-DD.json.gz backup file")
const bytes = readFileSync(file)
const rows = decodeSnapshot(bytes)
const config = kvConfig()
if (!config) throw new Error("Set the history KV environment variables first")
const kv = new HistoryKV(config)
if ((await kv.dates()).has(date)) {
  console.log("Already present, skipping", date)
} else {
  await kv.write(date, bytes)
  console.log("Uploaded", date, rows.length, "assets")
}
