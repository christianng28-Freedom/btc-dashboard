import type { Rgb } from './color'

/** Small shared pieces for drawing with the graphics chip. */

export type Spot = [x: number, y: number]

export const FRAGMENT = `#version 300 es
precision highp float;
out vec4 color;
`


export function build(gl: WebGL2RenderingContext, [vertex, fragment]: readonly [string, string]) {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) console.error('Shader:', gl.getProgramInfoLog(program))
  const places = new Map<string, WebGLUniformLocation | null>()
  const at = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name))
    return places.get(name)!
  }
  return {
    program,
    set: (name: string, ...v: number[]) => gl[`uniform${v.length as 1 | 2 | 3 | 4}fv`](at(name), v),
    flag: (name: string, on: boolean) => gl.uniform1i(at(name), on ? 1 : 0),
  }
}

const FLAT = [
  `#version 300 es
layout(location=0) in vec2 at; layout(location=1) in vec4 paint;
uniform vec2 view; out vec4 fill;
void main() { fill = paint; gl_Position = vec4(at.x / view.x * 2. - 1., 1. - at.y / view.y * 2., 0, 1); }`,
  `${FRAGMENT}in vec4 fill; void main() { color = fill; }`,
] as const

/** Loose coloured shapes in screen pixels: the plain, its rules, the lights and the fade at the foot. */
export class Shapes {
  readonly data: number[] = []

  /** Light adds to what is behind it; paint covers it. */
  private corner(x: number, y: number, [r, g, b]: Rgb, a: number, light = false) {
    this.data.push(x, y, r * a, g * a, b * a, light ? 0 : a)
  }

  /** A sheet of light hanging between two edges, blending from one to the other. */
  curtain(topA: Spot, topB: Spot, footA: Spot, footB: Spot, tone: Rgb, topAlpha: number, footAlpha: number) {
    const corners: Array<[Spot, number]> = [[topA, topAlpha], [topB, topAlpha], [footA, footAlpha], [topB, topAlpha], [footB, footAlpha], [footA, footAlpha]]
    for (const [[x, y], a] of corners) this.corner(x, y, tone, a, true)
  }

  /** A soft round light. */
  glow([x, y]: Spot, radius: number, tone: Rgb, alpha: number) {
    for (let i = 0; i < 28; i++) {
      const [a, b] = [(i / 28) * Math.PI * 2, ((i + 1) / 28) * Math.PI * 2]
      this.corner(x, y, tone, alpha, true)
      this.corner(x + Math.cos(a) * radius, y + Math.sin(a) * radius, tone, 0, true)
      this.corner(x + Math.cos(b) * radius, y + Math.sin(b) * radius, tone, 0, true)
    }
  }

  /** A full-width band blending from one colour to another. */
  band(w: number, top: number, bottom: number, from: Rgb, fromAlpha: number, to: Rgb, toAlpha: number) {
    for (const [x, low] of [[0, 0], [w, 0], [0, 1], [w, 0], [w, 1], [0, 1]])
      if (low) this.corner(x, bottom, to, toAlpha)
      else this.corner(x, top, from, fromAlpha)
  }

  /** A straight line. Its ends reach half a width further unless they join another line. */
  stroke([x0, y0]: Spot, [x1, y1]: Spot, width: number, tone: Rgb, alpha: number, joined = false) {
    const length = Math.hypot(x1 - x0, y1 - y0)
    const [ux, uy] = length > 0.01 ? [(x1 - x0) / length, (y1 - y0) / length] : [1, 0]
    const end = joined ? 0 : width / 2
    const [ex, ey, nx, ny] = [ux * end, uy * end, (-uy * width) / 2, (ux * width) / 2]
    const a = [x0 - ex + nx, y0 - ey + ny]
    const b = [x0 - ex - nx, y0 - ey - ny]
    const c = [x1 + ex + nx, y1 + ey + ny]
    const d = [x1 + ex - nx, y1 + ey - ny]
    for (const [x, y] of [a, b, c, b, d, c]) this.corner(x, y, tone, alpha)
  }
}

export function loosePainter(gl: WebGL2RenderingContext) {
  const flat = build(gl, FLAT)
  const buffer = gl.createBuffer()
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.enableVertexAttribArray(0)
  gl.enableVertexAttribArray(1)
  return {
    paint({ data }: Shapes, view: Spot) {
      gl.useProgram(flat.program)
      flat.set('view', ...view)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0)
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8)
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 6)
    },
    dispose() {
      gl.deleteProgram(flat.program)
      gl.deleteBuffer(buffer)
    },
  }
}
