import { promises as fs } from 'node:fs'
import path from 'node:path'
import seedrandom from 'seedrandom'
import type { LineString } from 'geojson'
import { ANCHORS } from '../src/config/area'
import { haversineM } from '../src/analysis/geo'
import { NodeIndex, buildRoutingGraph, routePath } from '../src/analysis/road-graph'
import type {
  RoadGraphData,
  BackboneData,
  BackboneNode,
  BackboneSegment,
  SiteType,
  InstallMethod,
} from '../src/types/domain'

// =============================================================================
// gen:backbone — jaringan backbone SINTETIS (seeded, deterministik) di atas
// road graph nyata. Node ditempatkan dekat jalan utama lalu di-snap ke node
// jalan; segment di-route mengikuti jalan (A* panjang-minimum). Kapasitas
// (spare port, spare strand) sintetis; sebagian sengaja menipis untuk demo M4.
//
// Catatan kejujuran: pada produksi, kapasitas diisi dari asset database operator.
// =============================================================================

const ROAD_FILE = path.resolve('public/data/road-graph.json')
const OUT_FILE = path.resolve('public/data/backbone.json')
const SEED = 'proto-ift-backbone-v1'

interface TypeConfig {
  siteType: SiteType
  count: number
  portCapacityTotal: number
  /** kode area 2 digit untuk id. */
  area: string
  prefAnchors: string[]
}

const TYPE_CONFIG: TypeConfig[] = [
  { siteType: 'P0_HUB', count: 2, portCapacityTotal: 4608, area: '12', prefAnchors: ['lebak_bulus', 'kebayoran_lama'] },
  { siteType: 'DWDM', count: 3, portCapacityTotal: 2304, area: '12', prefAnchors: ['cilandak', 'pondok_indah', 'pasar_minggu'] },
  { siteType: 'METRO_E', count: 7, portCapacityTotal: 1152, area: '13', prefAnchors: ['cilandak', 'fatmawati', 'pondok_indah', 'kebayoran_lama', 'pasar_minggu', 'bintaro', 'pondok_pinang'] },
  { siteType: 'FO_HUB', count: 40, portCapacityTotal: 576, area: '13', prefAnchors: ANCHORS.map((a) => a.key) },
]

const STRAND_LEVEL: Record<SiteType, number> = {
  P0_HUB: 288,
  DWDM: 144,
  METRO_E: 96,
  FO_HUB: 48,
}

function makeRng(seed: string) {
  const rng = seedrandom(seed)
  return {
    next: () => rng(),
    /** gaussian via Box-Muller. */
    gauss: (mean: number, sd: number) => {
      const u = 1 - rng()
      const v = rng()
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
    },
    int: (n: number) => Math.floor(rng() * n),
    pick: <T>(arr: T[]): T => arr[Math.floor(rng() * arr.length)],
  }
}

async function main() {
  const road = JSON.parse(await fs.readFile(ROAD_FILE, 'utf8')) as RoadGraphData
  console.log(`[backbone] road graph: ${road.nodes.length} nodes, ${road.edges.length} edges`)

  const nodeIndex = new NodeIndex(road.nodes)
  // Graph berbobot panjang untuk men-generate geometri segment yang realistis.
  const rg = buildRoutingGraph(road, (edge) => edge.lengthM)

  const rng = makeRng(SEED)
  const anchorByKey = new Map(ANCHORS.map((a) => [a.key, a]))

  // --- Penempatan node: jitter dekat anchor, snap ke node jalan, dedupe ---
  const usedRoadNodes = new Set<number>()
  const nodes: BackboneNode[] = []
  const roadNodeOf = new Map<string, number>() // backboneId -> roadNodeId
  let seq = 100

  const placeNode = (cfg: TypeConfig, anchorKey: string, ordinal: number): void => {
    const anchor = anchorByKey.get(anchorKey) ?? rng.pick(ANCHORS)
    let roadNodeId = -1
    for (let attempt = 0; attempt < 12; attempt++) {
      // sebar makin lebar untuk FO hub agar mengisi area
      const sd = cfg.siteType === 'FO_HUB' ? 0.012 : 0.006
      const lat = anchor.lat + rng.gauss(0, sd)
      const lng = anchor.lng + rng.gauss(0, sd)
      const snap = nodeIndex.nearest(lat, lng)
      if (!usedRoadNodes.has(snap.node.id)) {
        roadNodeId = snap.node.id
        break
      }
      roadNodeId = snap.node.id
    }
    usedRoadNodes.add(roadNodeId)
    const rn = road.nodes[roadNodeId]
    const id = `${cfg.area}JKS${String(seq++).padStart(4, '0')}`
    const label = (anchor.label.toUpperCase().replace(/[^A-Z]/g, '') || 'JKT').slice(0, 8)
    const typeTag = cfg.siteType === 'FO_HUB' ? 'FH' : cfg.siteType === 'METRO_E' ? 'ME' : cfg.siteType === 'DWDM' ? 'DW' : 'P0'
    const name = `${label}${typeTag}${String(ordinal + 1).padStart(2, '0')}`
    nodes.push({
      id,
      name,
      siteType: cfg.siteType,
      lat: rn.lat,
      lng: rn.lng,
      portCapacityTotal: cfg.portCapacityTotal,
      portCapacityUsed: 0, // diisi setelah penempatan
    })
    roadNodeOf.set(id, roadNodeId)
  }

  for (const cfg of TYPE_CONFIG) {
    for (let i = 0; i < cfg.count; i++) {
      const anchorKey = cfg.prefAnchors[i % cfg.prefAnchors.length]
      placeNode(cfg, anchorKey, i)
    }
  }
  console.log(`[backbone] ${nodes.length} node ditempatkan`)

  const byType = (t: SiteType) => nodes.filter((n) => n.siteType === t)
  const nearestOf = (n: BackboneNode, pool: BackboneNode[]): BackboneNode | null => {
    let best: BackboneNode | null = null
    let bd = Infinity
    for (const p of pool) {
      if (p.id === n.id) continue
      const d = haversineM(n.lat, n.lng, p.lat, p.lng)
      if (d < bd) {
        bd = d
        best = p
      }
    }
    return best
  }

  // --- Topologi hierarki + redundansi ring ---
  const p0 = byType('P0_HUB')
  const dwdm = byType('DWDM')
  const metro = byType('METRO_E')
  const fo = byType('FO_HUB')

  interface Link {
    from: BackboneNode
    to: BackboneNode
    level: 'core' | 'distribution' | 'access'
  }
  const links: Link[] = []
  const linkKey = new Set<string>()
  const addLink = (from: BackboneNode | null, to: BackboneNode | null, level: Link['level']) => {
    if (!from || !to || from.id === to.id) return
    const key = from.id < to.id ? `${from.id}|${to.id}` : `${to.id}|${from.id}`
    if (linkKey.has(key)) return
    linkKey.add(key)
    links.push({ from, to, level })
  }

  for (const d of dwdm) addLink(d, nearestOf(d, p0), 'core')
  for (let i = 0; i < p0.length; i++) addLink(p0[i], p0[(i + 1) % p0.length], 'core') // ring P0
  for (let i = 0; i < dwdm.length; i++) addLink(dwdm[i], dwdm[(i + 1) % dwdm.length], 'core') // ring DWDM
  for (const m of metro) addLink(m, nearestOf(m, dwdm), 'distribution')
  for (const f of fo) addLink(f, nearestOf(f, metro), 'access')

  console.log(`[backbone] ${links.length} link topologi, routing geometri…`)

  // --- Routing geometri segment mengikuti jalan ---
  const segments: BackboneSegment[] = []
  let segIdx = 0
  for (const link of links) {
    const fromRoad = roadNodeOf.get(link.from.id)!
    const toRoad = roadNodeOf.get(link.to.id)!
    const routed = routePath(rg, fromRoad, toRoad, 1.0)
    let geometry: LineString
    let lengthM: number
    if (routed.found && routed.coords.length >= 2) {
      geometry = { type: 'LineString', coordinates: routed.coords }
      lengthM = routed.lengthM
    } else {
      geometry = {
        type: 'LineString',
        coordinates: [
          [link.from.lng, link.from.lat],
          [link.to.lng, link.to.lat],
        ],
      }
      lengthM = haversineM(link.from.lat, link.from.lng, link.to.lat, link.to.lng)
    }

    const higher = STRAND_LEVEL[link.from.siteType] >= STRAND_LEVEL[link.to.siteType]
      ? link.from.siteType
      : link.to.siteType
    const strandsTotal = STRAND_LEVEL[higher]

    // Metode default per level, dengan sebagian boring (penyeberangan).
    let method: InstallMethod
    if (link.level === 'core') method = 'underground'
    else if (link.level === 'distribution') method = rng.next() < 0.5 ? 'underground' : 'aerial'
    else method = rng.next() < 0.2 ? 'underground' : 'aerial'
    if (rng.next() < 0.15) method = 'boring'

    segments.push({
      id: `seg-${String(segIdx++).padStart(3, '0')}`,
      fromNodeId: link.from.id,
      toNodeId: link.to.id,
      geometry,
      lengthM: Math.round(lengthM * 100) / 100,
      strandsTotal,
      strandsUsed: 0, // diisi di bawah
      installMethod: method,
    })
  }

  // --- Kapasitas sintetis: baseline + paksa subset tight/none untuk demo ---
  for (const n of nodes) {
    const frac = 0.3 + rng.next() * 0.45 // 30%..75% terpakai
    n.portCapacityUsed = Math.round(n.portCapacityTotal * frac)
  }
  // FO hub: beberapa penuh (none) dan tipis (tight) secara deterministik.
  const foNodes = byType('FO_HUB')
  foNodes.forEach((n, i) => {
    if (i % 13 === 0) n.portCapacityUsed = n.portCapacityTotal // none
    else if (i % 7 === 0) n.portCapacityUsed = n.portCapacityTotal - 4 // tight
  })

  for (const seg of segments) {
    const frac = 0.25 + rng.next() * 0.5
    seg.strandsUsed = Math.round(seg.strandsTotal * frac)
  }
  segments.forEach((seg, i) => {
    if (i % 11 === 0) seg.strandsUsed = seg.strandsTotal // none
    else if (i % 5 === 0) seg.strandsUsed = seg.strandsTotal - 2 // tight
  })

  const data: BackboneData = {
    nodes,
    segments,
    meta: {
      generatedAt: new Date().toISOString().slice(0, 10),
      seed: SEED,
      nodeCount: nodes.length,
      segmentCount: segments.length,
    },
  }

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true })
  await fs.writeFile(OUT_FILE, JSON.stringify(data))
  const totalLen = segments.reduce((s, x) => s + x.lengthM, 0)
  console.log(
    `[backbone] Selesai: ${nodes.length} node, ${segments.length} segment, ` +
      `${(totalLen / 1000).toFixed(1)} km. -> ${path.relative(process.cwd(), OUT_FILE)}`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
