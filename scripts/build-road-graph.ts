import { promises as fs } from 'node:fs'
import path from 'node:path'
import { overpass } from './lib/overpass'
import { STUDY_BBOX } from '../src/config/area'
import { polylineLengthM } from '../src/analysis/geo'
import type { RoadGraphData, RoadEdge, RoadNode } from '../src/types/domain'

// =============================================================================
// gen:roadgraph — road graph nyata dari OpenStreetMap (Overpass).
// Membangun graph routable, kompresi node degree-2, ekstrak largest connected
// component, simpan ke public/data/road-graph.json. Deterministik per cache OSM.
// =============================================================================

const OUT_FILE = path.resolve('public/data/road-graph.json')

const ROUTABLE =
  '^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$'

type Coord = [number, number] // [lng, lat]

/** Bulatkan ke 6 desimal (~11 cm) untuk menyusutkan ukuran file tanpa rugi presisi. */
const r6 = (v: number): number => Math.round(v * 1e6) / 1e6
const roundCoord = (c: Coord): Coord => [r6(c[0]), r6(c[1])]

/** Half-edge berarah; pasangan berbagi objek `shared` untuk menandai visited. */
interface Half {
  to: number
  coordTo: Coord
  shared: { visited: boolean; highway: string }
}

async function main() {
  const [w, s, e, n] = STUDY_BBOX
  const query = `[out:json][timeout:180];
way["highway"~"${ROUTABLE}"](${s},${w},${n},${e});
(._;>;);
out body qt;`

  console.log('[road-graph] Query Overpass…')
  const res = await overpass(query)

  // --- Index node coords + kumpulkan way ---
  const nodeCoord = new Map<number, Coord>()
  const ways: Array<{ nodes: number[]; highway: string }> = []
  for (const el of res.elements) {
    if (el.type === 'node' && el.lat != null && el.lon != null) {
      nodeCoord.set(el.id, [el.lon, el.lat])
    } else if (el.type === 'way' && el.nodes && el.tags?.highway) {
      ways.push({ nodes: el.nodes, highway: el.tags.highway })
    }
  }
  console.log(`[road-graph] OSM: ${nodeCoord.size} nodes, ${ways.length} ways`)

  // --- Bangun micro-edge antar node berurutan tiap way ---
  const adj = new Map<number, Half[]>()
  const degRef = new Map<number, number>() // berapa way memakai node (untuk junction)
  const ensure = (id: number) => {
    let a = adj.get(id)
    if (!a) {
      a = []
      adj.set(id, a)
    }
    return a
  }
  for (const way of ways) {
    for (const id of way.nodes) degRef.set(id, (degRef.get(id) ?? 0) + 1)
    for (let i = 0; i + 1 < way.nodes.length; i++) {
      const u = way.nodes[i]
      const v = way.nodes[i + 1]
      const cu = nodeCoord.get(u)
      const cv = nodeCoord.get(v)
      if (!cu || !cv || u === v) continue
      const shared = { visited: false, highway: way.highway }
      ensure(u).push({ to: v, coordTo: cv, shared })
      ensure(v).push({ to: u, coordTo: cu, shared })
    }
  }

  // --- Junction = node dengan degree micro != 2, atau dipakai > 1 way ---
  const isJunction = (id: number): boolean => {
    const a = adj.get(id)
    if (!a) return false
    if (a.length !== 2) return true
    return (degRef.get(id) ?? 0) > 1
  }

  // --- Kompresi degree-2: jalan tiap chain dari junction ke junction ---
  interface RawEdge {
    a: number
    b: number
    geom: Coord[]
    highway: string
  }
  const rawEdges: RawEdge[] = []
  for (const [jid] of adj) {
    if (!isJunction(jid)) continue
    const startCoord = nodeCoord.get(jid)
    if (!startCoord) continue
    for (const half of adj.get(jid)!) {
      if (half.shared.visited) continue
      half.shared.visited = true
      const geom: Coord[] = [startCoord, half.coordTo]
      let cur = half.to
      let highway = half.shared.highway
      let guard = 0
      while (!isJunction(cur) && guard++ < 100_000) {
        const next = adj.get(cur)?.find((h) => !h.shared.visited)
        if (!next) break
        next.shared.visited = true
        geom.push(next.coordTo)
        if (next.shared.highway) highway = next.shared.highway
        cur = next.to
      }
      if (cur !== jid && geom.length >= 2) {
        rawEdges.push({ a: jid, b: cur, geom, highway })
      }
    }
  }
  console.log(`[road-graph] Kompresi: ${rawEdges.length} edge antar junction`)

  // --- Reindex junction -> id padat 0..N-1, dedup edge paralel (ambil terpendek) ---
  const newId = new Map<number, number>()
  const nodes: RoadNode[] = []
  const idOf = (osm: number): number => {
    let id = newId.get(osm)
    if (id == null) {
      id = nodes.length
      newId.set(osm, id)
      const c = nodeCoord.get(osm)!
      nodes.push({ id, lat: c[1], lng: c[0] })
    }
    return id
  }
  const bestEdge = new Map<string, RoadEdge>()
  for (const re of rawEdges) {
    const a = idOf(re.a)
    const b = idOf(re.b)
    if (a === b) continue
    const lengthM = polylineLengthM(re.geom)
    if (lengthM <= 0) continue
    const key = a < b ? `${a}|${b}` : `${b}|${a}`
    const existing = bestEdge.get(key)
    if (!existing || lengthM < existing.lengthM) {
      bestEdge.set(key, { a, b, lengthM, highway: re.highway, geom: re.geom })
    }
  }
  const allEdges = [...bestEdge.values()]

  // --- Largest connected component ---
  const nbr = new Map<number, number[]>()
  for (const e of allEdges) {
    ;(nbr.get(e.a) ?? nbr.set(e.a, []).get(e.a)!).push(e.b)
    ;(nbr.get(e.b) ?? nbr.set(e.b, []).get(e.b)!).push(e.a)
  }
  const comp = new Map<number, number>()
  let compId = 0
  const sizes: number[] = []
  for (const node of nodes) {
    if (comp.has(node.id) || !nbr.has(node.id)) continue
    let size = 0
    const stack = [node.id]
    comp.set(node.id, compId)
    while (stack.length) {
      const cur = stack.pop()!
      size++
      for (const x of nbr.get(cur) ?? []) {
        if (!comp.has(x)) {
          comp.set(x, compId)
          stack.push(x)
        }
      }
    }
    sizes[compId] = size
    compId++
  }
  let largest = 0
  for (let i = 1; i < sizes.length; i++) if (sizes[i] > sizes[largest]) largest = i
  console.log(`[road-graph] Components: ${sizes.length}, largest=${sizes[largest]} nodes`)

  // --- Saring ke largest CC dan reindex final ---
  const keepFinalId = new Map<number, number>()
  const finalNodes: RoadNode[] = []
  for (const node of nodes) {
    if (comp.get(node.id) !== largest) continue
    const fid = finalNodes.length
    keepFinalId.set(node.id, fid)
    finalNodes.push({ id: fid, lat: r6(node.lat), lng: r6(node.lng) })
  }
  const finalEdges: RoadEdge[] = []
  for (const e of allEdges) {
    const a = keepFinalId.get(e.a)
    const b = keepFinalId.get(e.b)
    if (a == null || b == null) continue
    finalEdges.push({
      a,
      b,
      lengthM: Math.round(e.lengthM * 100) / 100,
      highway: e.highway,
      geom: e.geom.map(roundCoord),
    })
  }

  const data: RoadGraphData = {
    bbox: STUDY_BBOX,
    nodes: finalNodes,
    edges: finalEdges,
    meta: {
      generatedAt: new Date().toISOString().slice(0, 10),
      source: 'OpenStreetMap via Overpass',
      nodeCount: finalNodes.length,
      edgeCount: finalEdges.length,
      compressedNodes: nodeCoord.size - finalNodes.length,
    },
  }

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true })
  await fs.writeFile(OUT_FILE, JSON.stringify(data))
  const totalLen = finalEdges.reduce((s, e) => s + e.lengthM, 0)
  console.log(
    `[road-graph] Selesai: ${finalNodes.length} nodes, ${finalEdges.length} edges, ` +
      `${(totalLen / 1000).toFixed(1)} km total. -> ${path.relative(process.cwd(), OUT_FILE)}`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
