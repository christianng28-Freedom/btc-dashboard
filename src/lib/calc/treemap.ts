export interface Tile<T> {
  item: T
  x: number
  y: number
  w: number
  h: number
}

/**
 * Squarified treemap (Bruls, Huizing and van Wijk). Fills a w by h box with one
 * tile per item, area in proportion to weight, keeping tiles close to square.
 * Items must be sorted largest first.
 */
export function treemap<T>(items: T[], weight: (item: T) => number, w: number, h: number): Tile<T>[] {
  const total = items.reduce((s, i) => s + weight(i), 0)
  if (!(total > 0) || w <= 0 || h <= 0) return []
  const area = (i: T) => (weight(i) / total) * w * h
  const out: Tile<T>[] = []
  let [x, y, rw, rh] = [0, 0, w, h]
  let rest = items

  const worst = (row: T[], side: number) => {
    const sum = row.reduce((s, i) => s + area(i), 0)
    const thick = sum / side
    return Math.max(...row.map((i) => Math.max(thick / (area(i) / thick), area(i) / thick / thick)))
  }

  while (rest.length > 0) {
    const side = Math.min(rw, rh)
    let n = 1
    while (n < rest.length && worst(rest.slice(0, n + 1), side) <= worst(rest.slice(0, n), side)) n++
    const row = rest.slice(0, n)
    const thick = row.reduce((s, i) => s + area(i), 0) / side
    let at = 0
    for (const item of row) {
      const long = area(item) / thick
      out.push(rw >= rh ? { item, x, y: y + at, w: thick, h: long } : { item, x: x + at, y, w: long, h: thick })
      at += long
    }
    if (rw >= rh) {
      x += thick
      rw -= thick
    } else {
      y += thick
      rh -= thick
    }
    rest = rest.slice(n)
  }
  return out
}
