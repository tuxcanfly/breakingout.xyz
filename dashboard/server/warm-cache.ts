import { readFileSync } from "node:fs"
import { mkdir, rename, writeFile } from "node:fs/promises"
import { dirname } from "node:path"
import { gzip, gunzipSync } from "node:zlib"
import { promisify } from "node:util"
import type { DashboardData } from "./types.js"

const compress = promisify(gzip)

export function readWarmCache(file: string): DashboardData | undefined {
  for (const path of [file + ".gz", file]) {
    try {
      const bytes = readFileSync(path)
      const data = JSON.parse((path === file ? bytes : gunzipSync(bytes)).toString("utf8"))
      if (Array.isArray(data?.stocks) && data.market) return data
    } catch {
      // Older deployments have a plain JSON cache, or no cache at all.
    }
  }
}

export async function writeWarmCache(file: string, data: DashboardData) {
  const bytes = await compress(JSON.stringify(data))
  await mkdir(dirname(file), { recursive: true })
  const temp = file + "." + process.pid + ".tmp"
  await writeFile(temp, bytes)
  await rename(temp, file + ".gz")
}
