'use client'
import { useQuery } from '@tanstack/react-query'

/** Country outlines for the globe and the map, and what each country thinks of Bitcoin. */

type Spot = [lon: number, lat: number]

export interface Land {
  /** ISO numeric code. */
  id: string
  name: string
  rings: Spot[][]
}

export interface Country {
  name: string
  numericCode: string
  tier: string
  since: string | null
  details: string
}

/** From most open to most closed. */
export const STANCES = [
  { tier: 'legal-tender', label: 'Legal tender', color: '#ffd07a' },
  { tier: 'permissive', label: 'Allowed', color: '#34c3ae' },
  { tier: 'neutral', label: 'Neutral', color: '#a9b9dc' },
  { tier: 'restrictive', label: 'Restricted', color: '#e59a6e' },
  { tier: 'banned', label: 'Banned', color: '#d9502c' },
] as const
export const stanceOf = (tier: string) => STANCES.find((s) => s.tier === tier)!

/** Too small for this map's outlines, so they are drawn as dots. */
export const DOTS: Record<string, Spot> = { '702': [103.8, 1.35], '344': [114.2, 22.3] }

interface Topology {
  transform: { scale: Spot; translate: Spot }
  arcs: Spot[][]
  objects: { countries: { geometries: Array<{ id?: string; properties: { name: string }; type: 'Polygon' | 'MultiPolygon'; arcs: number[][] | number[][][] }> } }
}

/** Unpacks TopoJSON: borders are stored once as arcs of small steps, and rings refer to them. */
function unpack({ transform, arcs, objects }: Topology): Land[] {
  const [sx, sy] = transform.scale
  const [dx, dy] = transform.translate
  const lines = arcs.map((arc) => {
    let [x, y] = [0, 0]
    return arc.map(([a, b]): Spot => {
      x += a
      y += b
      return [x * sx + dx, y * sy + dy]
    })
  })
  const ring = (refs: number[]) => refs.flatMap((r, i) => (r < 0 ? [...lines[~r]].reverse() : lines[r]).slice(i ? 1 : 0))
  return objects.countries.geometries.map((g) => ({
    id: g.id ?? '',
    name: g.properties.name,
    rings: (g.type === 'Polygon' ? (g.arcs as number[][]) : (g.arcs as number[][][]).flat()).map(ring),
  }))
}

export function useWorld() {
  return useQuery({
    queryKey: ['world'],
    // Files in public/ sit under basePath: keep in step with next.config.ts
    queryFn: async () => {
      const res = await fetch('/demo/dashboard/world-110m.json')
      if (!res.ok) throw new Error('The map did not load')
      return unpack((await res.json()) as Topology)
    },
    staleTime: Infinity,
  })
}
