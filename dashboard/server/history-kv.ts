// One base64-encoded gzip per New York date. KV bulk reads only accept text.
const prefix = "scorecard:v1:"
const dateKey = /^\d{4}-\d{2}-\d{2}$/

export function kvConfig() {
  const { CLOUDFLARE_ACCOUNT_ID: account, HISTORY_KV_NAMESPACE_ID: namespace, HISTORY_KV_TOKEN: token } = process.env
  if (!namespace && !token) return null
  if (!account || !namespace || !token) throw new Error("Incomplete history KV configuration")
  return { account, namespace, token }
}

export class HistoryKV {
  private base: string
  private token: string

  constructor(config: NonNullable<ReturnType<typeof kvConfig>>) {
    this.base = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(config.account)}/storage/kv/namespaces/${encodeURIComponent(config.namespace)}`
    this.token = config.token
  }

  private async request<T>(path: string, method = "GET", body?: string): Promise<T> {
    const response = await fetch(this.base + path, {
      method, body, signal: AbortSignal.timeout(12_000),
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": method === "PUT" ? "application/octet-stream" : "application/json",
      },
    })
    if (!response.ok) throw new Error(`History KV returned HTTP ${response.status}`)
    const json = await response.json()
    if (!json.success) throw new Error("History KV operation failed")
    return json as T
  }

  async dates() {
    const dates = new Set<string>()
    let cursor = ""
    do {
      const query = new URLSearchParams({ prefix, limit: "1000" })
      if (cursor) query.set("cursor", cursor)
      const page = await this.request<{ result: { name: string }[]; result_info?: { cursor?: string } }>(`/keys?${query}`)
      for (const { name } of page.result) {
        const date = name.slice(prefix.length)
        if (name.startsWith(prefix) && dateKey.test(date)) dates.add(date)
      }
      cursor = page.result_info?.cursor ?? ""
    } while (cursor)
    return dates
  }

  async *read(dates: string[]) {
    for (let i = 0; i < dates.length; i += 100) {
      const batch = dates.slice(i, i + 100)
      const { result } = await this.request<{ result: { values: Record<string, string | null> } }>(
        "/bulk/get", "POST", JSON.stringify({ keys: batch.map(date => prefix + date), type: "text" }),
      )
      for (const date of batch) {
        const value = result.values[prefix + date]
        yield { date, bytes: value ? Buffer.from(value, "base64") : null }
      }
    }
  }

  async write(date: string, bytes: Buffer) {
    if (!dateKey.test(date)) throw new Error("Invalid snapshot date")
    await this.request("/values/" + encodeURIComponent(prefix + date), "PUT", bytes.toString("base64"))
  }
}
