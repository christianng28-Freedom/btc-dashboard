/**
 * The camera that flies over the landscape. At rest it stands low in front of
 * the ridges. As the reader scrolls it swings round and climbs until every
 * market can be read from above, one row each.
 *
 * World axes: x is time (0 is a little before today), y is height, z is depth
 * (front ridge negative). Distances are in pixels at the front ridge.
 */

export interface Stage {
  w: number
  h: number
  /** How much of the height is on screen while the scene is pinned. */
  seen: number
  /** Stacked layout, below Hero's md: breakpoint. */
  small: boolean
  /** Overrides the scale of the land, for the shorter scenes on the other tabs. */
  size?: number
}

export interface Camera {
  sinPitch: number
  cosPitch: number
  sinYaw: number
  cosYaw: number
  lens: number
  dist: number
  cx: number
  cy: number
  /** Height of the tallest peak. */
  peak: number
  /** x of the latest price, and the length of a year. */
  today: number
  year: number
  /** Front to back. */
  depth: number
}

const LOW = 0.314 // 18 degrees
const HIGH = 0.908 // 52 degrees
const FOOT = 46 // room for the time axis

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const smooth = (t: number) => t * t * (3 - 2 * t)

/** Where the front ridge ends at rest. Leaves a column for the names; Hero's caption matches. */
export const cliffEdge = ({ w, small }: Stage) => (small ? w * 0.68 : Math.min(w * 0.84, w - 195))

export function cameraAt(progress: number, stage: Stage, rows: number, nudge = { yaw: 0, pitch: 0 }): Camera {
  const { w, h, seen, small } = stage
  const t = smooth(clamp(progress, 0, 1))
  const swing = Math.sin(Math.PI * t)
  const size = stage.size ?? (small ? 0.7 : clamp((seen - 400) / 340, 0.9, 1.45))
  const depth = 1000 * size
  const edge = cliffEdge(stage)
  // Peaks lean towards the camera, so the walls stand slightly inside the edge
  const today = (edge - w * 0.6) * 0.93

  // Low: the front ridge is drawn at scale 1 and the back one at half that
  const lens0 = depth * Math.cos(LOW)
  const dist0 = lens0 * 1.5
  const cy0 = h - FOOT - (depth / 2) * Math.sin(LOW)

  // High: the rows fill the view below Hero's closing title, through a longer, flatter lens
  const span = Math.max(60, Math.min(seen * 0.74, (seen - FOOT - 92) / 1.1))
  const scale = span / (depth * Math.sin(HIGH))
  const lens1 = depth * 2.7
  const dist1 = lens1 / scale
  const front = lens1 / (dist1 - (depth / 2) * Math.cos(HIGH))
  const cy1 = h - FOOT - (depth / 2) * Math.sin(HIGH) * front
  const peak1 = (1.9 * span) / Math.max(1, rows - 1) / (Math.cos(HIGH) * scale)

  const pitch = lerp(LOW, HIGH, t) + nudge.pitch
  const yaw = -0.38 * swing + nudge.yaw
  return {
    sinPitch: Math.sin(pitch),
    cosPitch: Math.cos(pitch),
    sinYaw: Math.sin(yaw),
    cosYaw: Math.cos(yaw),
    lens: lerp(lens0, lens1, t) * (1 + 0.16 * swing),
    dist: lerp(dist0, dist1, t),
    cx: lerp(w * 0.6, edge - today * front, t),
    cy: lerp(cy0, cy1, t),
    peak: lerp(stage.size ? 215 * size : (small ? 150 : 215) * (small ? 1 : size), peak1, t),
    today,
    year: small ? w * 1.5 : w,
    depth,
  }
}

/** World point to screen point. */
export function project(c: Camera, x: number, y: number, z: number): [number, number] {
  const side = x * c.cosYaw - z * c.sinYaw
  const away = x * c.sinYaw + z * c.cosYaw
  const s = c.lens / Math.max(60, c.dist + away * c.cosPitch - y * c.sinPitch)
  return [c.cx + side * s, c.cy - (y * c.cosPitch + away * c.sinPitch) * s]
}
