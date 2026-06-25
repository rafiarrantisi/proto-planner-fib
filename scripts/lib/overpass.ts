import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'

// =============================================================================
// Klien Overpass dengan cache on-disk + fallback mirror. Cache membuat regenerasi
// deterministik dan offline-friendly setelah fetch pertama. Respons mentah
// disimpan di scripts/.cache/overpass (gitignored).
// =============================================================================

const CACHE_DIR = path.resolve('scripts/.cache/overpass')

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export interface OverpassElement {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  nodes?: number[]
  tags?: Record<string, string>
  geometry?: Array<{ lat: number; lon: number }>
  members?: Array<{ type: string; ref: number; role: string }>
}

export interface OverpassResponse {
  elements: OverpassElement[]
}

export async function overpass(query: string): Promise<OverpassResponse> {
  await fs.mkdir(CACHE_DIR, { recursive: true })
  const hash = createHash('sha1').update(query).digest('hex').slice(0, 16)
  const cacheFile = path.join(CACHE_DIR, `${hash}.json`)

  try {
    const cached = await fs.readFile(cacheFile, 'utf8')
    console.log(`  [overpass] cache hit ${hash}`)
    return JSON.parse(cached) as OverpassResponse
  } catch {
    // cache miss
  }

  let lastErr: unknown
  const maxAttempts = ENDPOINTS.length * 2
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const url = ENDPOINTS[attempt % ENDPOINTS.length]
    try {
      console.log(`  [overpass] fetch ${url} (attempt ${attempt + 1})`)
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(query),
      })
      if (res.status === 429 || res.status === 504 || res.status === 502) {
        await sleep(2000 * (attempt + 1))
        continue
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = (await res.json()) as OverpassResponse
      await fs.writeFile(cacheFile, JSON.stringify(json))
      console.log(`  [overpass] ok, ${json.elements?.length ?? 0} elements`)
      return json
    } catch (e) {
      lastErr = e
      console.warn(`  [overpass] gagal: ${String(e)}`)
      await sleep(1500 * (attempt + 1))
    }
  }
  throw new Error(`Overpass gagal setelah ${maxAttempts} percobaan: ${String(lastErr)}`)
}
