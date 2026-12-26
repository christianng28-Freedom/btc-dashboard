import type { Camera } from './camera'
import type { Rgb } from './color'
import { build, FRAGMENT, loosePainter, type Shapes } from './gl'

/**
 * Draws the landscape on the graphics chip. Heights are uploaded once; after
 * that a frame only sends the camera and each ridge's colours, so the flight
 * stays smooth however many markets there are. Names and labels are drawn by
 * Landscape on a second canvas above this one.
 */

export interface RidgeLook {
  z: number
  /** Height of a full peak for this ridge, in world pixels. */
  peak: number
  body: Rgb
  tone: Rgb
  line: Rgb
  /** How much of the tone the face takes at its highest point. */
  lit: number
  /** Strength of the monthly ribs, and of the glow round the line. */
  ribs: number
  glow: number
  spread: number
  width: number
}

/** The same sum as project() in camera.ts. Keep the two together. */
const CAMERA = `#version 300 es
precision highp float;
uniform vec2 view;
uniform vec4 turn, lens;
uniform vec3 land;
uniform float z;
vec2 project(float years, float height) {
  float x = land.x + years * land.y, y = height * land.z;
  float side = x * turn.w - z * turn.z, away = x * turn.z + z * turn.w;
  float k = lens.x / max(60., lens.y + away * turn.y - y * turn.x);
  return vec2(lens.z + side * k, lens.w - (y * turn.y + away * turn.x) * k);
}
vec4 place(vec2 p) { return vec4(p.x / view.x * 2. - 1., 1. - p.y / view.y * 2., 0, 1); }
`
const WALL = [
  `${CAMERA}
layout(location=0) in vec4 at; layout(location=1) in vec2 edge;
out float height; out float month;
void main() {
  height = edge.x > 0. ? at.y : 0.;
  month = edge.y;
  gl_Position = place(project(at.x, height));
}`,
  `${FRAGMENT}
in float height; in float month;
uniform vec3 body, tone; uniform float lit, ribs;
void main() {
  float rib = clamp(1. - min(fract(month), 1. - fract(month)) / fwidth(month), 0., 1.);
  color = vec4(mix(mix(body, tone, lit * height), tone, rib * ribs * height), 1);
}`,
] as const

// The line is a ribbon with mitred corners. Its glow is a band above and below, so it never overlaps itself.
const LINE = [
  `${CAMERA}
layout(location=0) in vec4 at; layout(location=1) in vec2 edge;
uniform float reach, gap; uniform bool glow;
out float across;
void main() {
  vec2 p = project(at.x, at.y);
  across = edge.x;
  if (glow) p.y += edge.x * reach;
  else {
    vec2 a = normalize(p - project(at.x - gap, at.z)), b = normalize(project(at.x + gap, at.w) - p);
    vec2 side = vec2(-a.y, a.x), n = normalize(side + vec2(-b.y, b.x));
    p += n * edge.x * reach / max(dot(n, side), .45);
  }
  gl_Position = place(p);
}`,
  `${FRAGMENT}
in float across;
uniform vec3 tone; uniform float reach, half_, sharp, strength; uniform bool glow;
void main() {
  float d = abs(across);
  float a = glow ? (1. - d) * (1. - d) * strength : clamp((half_ - d * reach) * sharp + .5, 0., 1.);
  color = vec4(tone * a, a);
}`,
] as const

export function createPainter(canvas: HTMLCanvasElement, samples: number, years: number) {
  const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true })
  if (!gl || gl.isContextLost()) return null

  const [wall, line] = [build(gl, WALL), build(gl, LINE)]
  const land = gl.createBuffer()
  const loose = loosePainter(gl)
  const gap = years / (samples - 1)
  let view: [number, number] = [1, 1]
  let sharp = 1

  return {
    /** Heights 0–1 for each ridge, and the position of every sample in months. */
    load(ridges: Array<{ heights: Float32Array; months: Float32Array }>) {
      const data = new Float32Array(ridges.length * samples * 12)
      let o = 0
      for (const { heights, months } of ridges)
        for (let s = 0; s < samples; s++)
          for (const side of [-1, 1]) {
            data.set([s * gap - years, heights[s], heights[Math.max(0, s - 1)], heights[Math.min(samples - 1, s + 1)], side, months[s]], o)
            o += 6
          }
      gl.bindBuffer(gl.ARRAY_BUFFER, land)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    },
    resize(w: number, h: number, dpr: number) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      gl.viewport(0, 0, canvas.width, canvas.height)
      view = [w, h]
      sharp = dpr
    },
    /** One frame. Ridges are listed front first and painted back to front. */
    paint(cam: Camera, ridges: RidgeLook[], behind: Shapes, before: Shapes) {
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      loose.paint(behind, view)
      gl.bindBuffer(gl.ARRAY_BUFFER, land)
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0)
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16)
      for (const p of [wall, line]) {
        gl.useProgram(p.program)
        p.set('view', ...view)
        p.set('turn', cam.sinPitch, cam.cosPitch, cam.sinYaw, cam.cosYaw)
        p.set('lens', cam.lens, cam.dist, cam.cx, cam.cy)
      }
      line.set('gap', gap)
      line.set('sharp', sharp)
      for (let i = ridges.length - 1; i >= 0; i--) {
        const r = ridges[i]
        const strip = () => gl.drawArrays(gl.TRIANGLE_STRIP, i * samples * 2, samples * 2)
        gl.useProgram(wall.program)
        wall.set('land', cam.today, cam.year, r.peak)
        wall.set('z', r.z)
        wall.set('body', ...r.body)
        wall.set('tone', ...r.tone)
        wall.set('lit', r.lit)
        wall.set('ribs', r.ribs)
        strip()
        gl.useProgram(line.program)
        line.set('land', cam.today, cam.year, r.peak)
        line.set('z', r.z)
        line.set('tone', ...r.line)
        if (r.glow > 0) {
          line.flag('glow', true)
          line.set('reach', r.spread)
          line.set('strength', r.glow)
          strip()
        }
        line.flag('glow', false)
        line.set('reach', r.width / 2 + 1)
        line.set('half_', r.width / 2)
        strip()
      }
      loose.paint(before, view)
    },
    dispose() {
      for (const p of [wall, line]) gl.deleteProgram(p.program)
      gl.deleteBuffer(land)
      loose.dispose()
    },
  }
}
