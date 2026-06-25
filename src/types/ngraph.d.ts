// Deklarasi tipe minimal untuk ngraph.graph dan ngraph.path (tidak ber-bundle TS).
// Hanya mencakup permukaan API yang dipakai prototype.

declare module 'ngraph.graph' {
  export interface NgraphNode<NData = unknown> {
    id: string | number
    data: NData
    links: ReadonlyArray<NgraphLink> | null
  }

  export interface NgraphLink<LData = unknown> {
    id: string | number
    fromId: string | number
    toId: string | number
    data: LData
  }

  export interface Graph<NData = unknown, LData = unknown> {
    addNode(id: string | number, data?: NData): NgraphNode<NData>
    getNode(id: string | number): NgraphNode<NData> | undefined
    addLink(
      from: string | number,
      to: string | number,
      data?: LData,
    ): NgraphLink<LData>
    getLink(
      from: string | number,
      to: string | number,
    ): NgraphLink<LData> | undefined
    removeLink(link: NgraphLink<LData>): boolean
    forEachNode(cb: (node: NgraphNode<NData>) => void): void
    forEachLink(cb: (link: NgraphLink<LData>) => void): void
    getNodeCount(): number
    getLinkCount(): number
  }

  export default function createGraph<NData = unknown, LData = unknown>(
    options?: unknown,
  ): Graph<NData, LData>
}

declare module 'ngraph.path' {
  import type { Graph, NgraphNode, NgraphLink } from 'ngraph.graph'

  export interface PathFinderOptions<NData, LData> {
    distance?(
      from: NgraphNode<NData>,
      to: NgraphNode<NData>,
      link: NgraphLink<LData>,
    ): number
    heuristic?(from: NgraphNode<NData>, to: NgraphNode<NData>): number
    oriented?: boolean
  }

  export interface PathFinder<NData> {
    find(
      fromId: string | number,
      toId: string | number,
    ): Array<NgraphNode<NData>>
  }

  export function aStar<NData = unknown, LData = unknown>(
    graph: Graph<NData, LData>,
    options?: PathFinderOptions<NData, LData>,
  ): PathFinder<NData>

  export function aGreedy<NData = unknown, LData = unknown>(
    graph: Graph<NData, LData>,
    options?: PathFinderOptions<NData, LData>,
  ): PathFinder<NData>

  export function nba<NData = unknown, LData = unknown>(
    graph: Graph<NData, LData>,
    options?: PathFinderOptions<NData, LData>,
  ): PathFinder<NData>
}
