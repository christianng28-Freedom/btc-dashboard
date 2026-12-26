import type { Camera } from './camera'
import type { Rgb } from './color'
import { build, FRAGMENT, loosePainter, type Shapes, type Spot } from './gl'

/**
 * The ground of the economy map: four climates blending into each other, with
 * threads of light drifting across them. Drawn per pixel by the graphics chip,
 * which works out the point on the ground that each pixel is looking at.
 */

const FIELD = [
  `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`,
  `${FRAGMENT}
uniform vec2 view, reach, here, wind;
uniform vec4 turn, lens, light;
uniform vec3 goldilocks, reflation, deflation, stagflation;
uniform float sharp, time;

float hash(vec2 p) {
  uvec2 q = uvec2(ivec2(p));
  uint n = q.x * 374761393u + q.y * 668265263u;
  n = (n ^ (n >> 13)) * 1274126177u;
  return float(n ^ (n >> 16)) / 4294967295.;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float cloud(vec2 p) { return .55 * noise(p) + .3 * noise(p * 2.1 + 7.) + .15 * noise(p * 4.3 + 3.); }
float thread(float n, float fine) { return pow(1. - abs(2. * n - 1.), fine); }

void main() {
  // From the pixel back to the ground: the reverse of project() in camera.ts
  float a = (gl_FragCoord.x / sharp - lens.z) / lens.x;
  float b = (lens.w - (view.y - gl_FragCoord.y / sharp)) / lens.x;
  float slope = turn.x - b * turn.y;
  if (slope <= .02) discard;
  float away = b * lens.y / slope, side = a * (lens.y + away * turn.y);
  vec2 p = vec2(side * turn.w + away * turn.z, away * turn.w - side * turn.z) / reach;

  vec2 q = abs(p);
  float rim = pow(pow(q.x, 8.) + pow(q.y, 8.), .125);
  float shape = 1. - smoothstep(.97, 1.02, rim);
  float halo = exp(-max(0., rim - 1.) * 7.) * .22;
  if (shape + halo < .004) discard;

  // Threads of light, stretched along the wind and carried by it
  vec2 w = vec2(dot(p, wind), dot(p, vec2(-wind.y, wind.x)));
  float bend = cloud(vec2(w.x * .9 - time * .05, w.y * 1.3)) - .5;
  float silk = cloud(vec2(w.x * .8 - time * .09, w.y * 4.5 + bend * 5.));
  float threads = thread(silk, 9.) + .6 * thread(cloud(vec2(w.x * 1.3 - time * .16, w.y * 10. + bend * 9.)), 14.);

  vec2 k = smoothstep(-.16, .16, vec2(p.x, -p.y) + bend * .14);
  vec3 tone = mix(mix(goldilocks, reflation, k.x), mix(deflation, stagflation, k.x), k.y);
  float lit = mix(mix(light.x, light.y, k.x), mix(light.z, light.w, k.x), k.y);
  vec3 c = tone * (.22 + .5 * silk) + (tone + .12) * threads * .55;

  // The two dividing lines, and rings spreading from where the economy is now
  vec2 line = 1. - smoothstep(0., 1.4, abs(p) / fwidth(p));
  c += .3 * max(line.x, line.y);
  float d = length((p - here) * reach) / reach.x;
  for (int i = 0; i < 2; i++) {
    float t = fract(time * .16 + float(i) * .5);
    c += (1. - t) * (1. - t) * .8 * (1. - smoothstep(0., 2.2, abs(d - t * .5) / fwidth(d)));
  }
  c = c * lit + (tone * .5 + .3) * exp(-d * 9.);

  color = vec4(mix(tone * lit * halo, c, shape), shape);
}`,
] as const

export interface Climate {
  goldilocks: Rgb
  reflation: Rgb
  deflation: Rgb
  stagflation: Rgb
}

export function createClimatePainter(canvas: HTMLCanvasElement, climate: Climate) {
  const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true })
  if (!gl || gl.isContextLost()) return null
  const field = build(gl, FIELD)
  const loose = loosePainter(gl)
  let view: Spot = [1, 1]
  let sharp = 1
  return {
    resize(w: number, h: number, dpr: number) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      gl.viewport(0, 0, canvas.width, canvas.height)
      view = [w, h]
      sharp = dpr
    },
    paint(
      cam: Camera,
      ground: { reach: Spot; here: Spot; wind: Spot; light: number[]; time: number },
      above: Shapes,
    ) {
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.useProgram(field.program)
      gl.disableVertexAttribArray(0)
      gl.disableVertexAttribArray(1)
      field.set('view', ...view)
      field.set('sharp', sharp)
      field.set('turn', cam.sinPitch, cam.cosPitch, cam.sinYaw, cam.cosYaw)
      field.set('lens', cam.lens, cam.dist, cam.cx, cam.cy)
      field.set('reach', ...ground.reach)
      field.set('here', ...ground.here)
      field.set('wind', ...ground.wind)
      field.set('light', ...ground.light)
      field.set('time', ground.time)
      for (const [name, tone] of Object.entries(climate)) field.set(name, ...(tone as Rgb))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.enableVertexAttribArray(0)
      gl.enableVertexAttribArray(1)
      loose.paint(above, view)
    },
    dispose() {
      gl.deleteProgram(field.program)
      loose.dispose()
    },
  }
}
