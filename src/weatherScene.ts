import type { WeatherKind } from './weather'

/**
 * The weather scene under a day card, drawn on a 2D canvas: a coloured sky, the weather itself
 * (sun, moon, clouds, haze, rain, snow, hail, lightning), then a mask that keeps it strongest in
 * the card's top-right corner and fades it out toward the bottom left, where the to-dos are. The
 * card's own background shows through the faded part, so text keeps its usual colours in light
 * and dark themes alike.
 *
 * Everything moves as a function of time alone (no state between frames), so a still card is
 * just one frame at a fixed moment, and an animated one can pause and resume anywhere.
 */

export interface SceneOptions {
  kind: WeatherKind
  night: boolean
  /** The card is on a dark surface: the scene can be a little stronger without hurting text. */
  dark: boolean
  /** Varies the layout between cards, so a week of rain is not five identical cards. */
  seed: number
}

/** The moment a still card shows: late enough that every falling thing is spread out. */
export const STILL_TIME = 7.3

/** The sky, from the corner the weather comes from to the far side. Colours follow the reference widget. */
const SKY: Record<WeatherKind | 'night', [string, string]> = {
  clear: ['#f8a25a', '#ee6c5a'],
  night: ['#4a63d9', '#1e2a6e'],
  partly: ['#86b9f2', '#3d7fd9'],
  cloudy: ['#a9c5e8', '#5b8bd0'],
  fog: ['#ffd49e', '#f4a259'],
  drizzle: ['#968fe6', '#5b55c9'],
  rain: ['#7d72e2', '#4a3fb8'],
  'heavy-rain': ['#5d5cad', '#2d2f6b'],
  snow: ['#86d6f8', '#2aa7e8'],
  'heavy-snow': ['#64aef2', '#1f6fd1'],
  storm: ['#6e62b8', '#2a2550'],
  hail: ['#40558f', '#1a2547'],
}

/** A small seeded random source, so a card's layout is the same on every frame and every load. */
function random(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const KIND_SEED: Record<WeatherKind, number> = {
  clear: 1, partly: 2, cloudy: 3, fog: 4, drizzle: 5, rain: 6, 'heavy-rain': 7, snow: 8, 'heavy-snow': 9, storm: 10, hail: 11,
}

/** Wraps a position into [-pad, size + pad), for things that leave one edge and come back at the other. */
const wrap = (v: number, size: number, pad: number) => ((((v + pad) % (size + 2 * pad)) + size + 2 * pad) % (size + 2 * pad)) - pad

/* ————— the pieces ————— */

function sky(ctx: CanvasRenderingContext2D, w: number, h: number, [near, far]: [string, string]) {
  const g = ctx.createLinearGradient(w, 0, w * 0.15, h)
  g.addColorStop(0, near)
  g.addColorStop(1, far)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
}

/** The sun in the corner, half off the card, with the soft rings the reference draws around it. */
function sun(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, scale = 1) {
  const r = Math.min(w, h) * 0.16 * scale
  const cx = w - r * 0.9
  const cy = r * 0.35
  const pulse = 1 + Math.sin(t * 0.9) * 0.04
  for (let i = 3; i >= 1; i--) {
    ctx.fillStyle = `rgba(255, 236, 170, ${0.1 + 0.04 * (3 - i)})`
    ctx.beginPath()
    ctx.arc(cx, cy, r * (1 + i * 0.75) * pulse, 0, Math.PI * 2)
    ctx.fill()
  }
  const glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r)
  glow.addColorStop(0, '#fff3c4')
  glow.addColorStop(1, '#ffd65c')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
}

/** A pale moon with halos, and a few stars that twinkle. */
function moon(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, rand: () => number) {
  const r = Math.min(w, h) * 0.12
  const cx = w - r * 1.4
  const cy = r * 0.9
  for (let i = 3; i >= 1; i--) {
    ctx.fillStyle = `rgba(190, 205, 255, ${0.06 + 0.03 * (3 - i)})`
    ctx.beginPath()
    ctx.arc(cx, cy, r * (1 + i * 0.8), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#fbeec0'
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 18; i++) {
    const x = rand() * w
    const y = rand() * h * 0.7
    const tw = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(t * (0.8 + rand() * 1.6) + rand() * 6.28))
    ctx.fillStyle = `rgba(255, 255, 255, ${tw})`
    ctx.beginPath()
    ctx.arc(x, y, 0.6 + rand() * 0.9, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** One soft cloud: a row of overlapping puffs on a flat base. */
function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, alpha: number) {
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`
  ctx.beginPath()
  ctx.arc(x, y, size * 0.5, Math.PI * 0.5, Math.PI * 1.5)
  ctx.arc(x + size * 0.45, y - size * 0.42, size * 0.55, Math.PI, Math.PI * 1.85)
  ctx.arc(x + size * 1.05, y - size * 0.3, size * 0.45, Math.PI * 1.2, Math.PI * 1.95)
  ctx.arc(x + size * 1.4, y, size * 0.5, Math.PI * 1.5, Math.PI * 0.5)
  ctx.closePath()
  ctx.fill()
}

function clouds(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, rand: () => number, count: number, alpha: number) {
  for (let i = 0; i < count; i++) {
    const size = Math.min(w, h) * (0.16 + rand() * 0.14)
    const speed = 4 + rand() * 7
    const x = wrap(w * rand() + speed * t, w, size * 1.6)
    const y = h * (0.12 + rand() * 0.32)
    cloud(ctx, x, y, size, alpha * (0.7 + rand() * 0.3))
  }
}

/** Haze: slow, wavy bands of light, like the reference's "Hazy" card. */
function haze(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, rand: () => number) {
  for (let band = 0; band < 3; band++) {
    const base = h * (0.3 + band * 0.18)
    const amp = h * (0.04 + rand() * 0.04)
    const k = (Math.PI * 2) / (w * (0.7 + rand() * 0.6))
    const phase = rand() * 6.28
    const speed = 0.25 + rand() * 0.3
    ctx.fillStyle = `rgba(255, 255, 255, ${0.16 + band * 0.04})`
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, base + Math.sin(x * k + phase + t * speed) * amp)
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.fill()
  }
}

/** Slanted streaks falling from the corner side. */
function rain(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, rand: () => number, count: number, length: number, speed: number, alpha: number) {
  const slant = 0.28
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`
  ctx.lineWidth = 1.1
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < count; i++) {
    const v = speed * (0.8 + rand() * 0.4)
    const y = wrap(rand() * h + v * t, h, length)
    const x = wrap(rand() * w - y * slant, w, length)
    const len = length * (0.7 + rand() * 0.6)
    ctx.moveTo(x, y)
    ctx.lineTo(x - len * slant, y + len)
  }
  ctx.stroke()
}

/** Drifting flakes (or, larger and faster, hailstones). */
function flakes(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, rand: () => number, count: number, size: [number, number], speed: number, sway: number, alpha: number) {
  for (let i = 0; i < count; i++) {
    const r = size[0] + rand() * (size[1] - size[0])
    const v = speed * (0.7 + rand() * 0.6)
    const phase = rand() * 6.28
    const y = wrap(rand() * h + v * t, h, r * 2)
    const x = wrap(rand() * w + Math.sin(t * 0.8 + phase) * sway, w, r * 2)
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * (0.6 + rand() * 0.4)})`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** A brief, soft flash every few seconds (never in a still frame). */
function lightning(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, still: boolean) {
  if (still) return
  const cycle = t % 6.5
  if (cycle > 0.45) return
  const a = cycle < 0.08 ? 0.35 : cycle < 0.16 ? 0.1 : cycle < 0.24 ? 0.28 : 0.28 * (1 - (cycle - 0.24) / 0.21)
  ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0, a)})`
  ctx.fillRect(0, 0, w, h)
}

/** Keep the scene strongest in the top-right corner and let it fade to almost nothing under the list. */
function fade(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
  const r = Math.hypot(w, h) * 0.95
  const g = ctx.createRadialGradient(w, 0, 0, w, 0, r)
  g.addColorStop(0, `rgba(0, 0, 0, ${strength})`)
  g.addColorStop(0.3, `rgba(0, 0, 0, ${strength * 0.72})`)
  g.addColorStop(0.62, `rgba(0, 0, 0, ${strength * 0.22})`)
  g.addColorStop(1, 'rgba(0, 0, 0, 0.03)')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
}

/* ————— the whole scene ————— */

/** Paint one frame. `ctx` is already scaled to CSS pixels; `w` and `h` are in CSS pixels. */
export function paintScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, o: SceneOptions, still: boolean) {
  ctx.clearRect(0, 0, w, h)
  if (w < 2 || h < 2) return
  const rand = random(KIND_SEED[o.kind] * 977 + o.seed * 131 + (o.night ? 7 : 0))
  const night = o.night && (o.kind === 'clear' || o.kind === 'partly')
  sky(ctx, w, h, night ? SKY.night : SKY[o.kind])

  switch (o.kind) {
    case 'clear':
      if (night) moon(ctx, w, h, t, rand)
      else sun(ctx, w, h, t)
      break
    case 'partly':
      if (night) moon(ctx, w, h, t, rand)
      else sun(ctx, w, h, t, 0.8)
      clouds(ctx, w, h, t, rand, 2, 0.55)
      break
    case 'cloudy':
      clouds(ctx, w, h, t, rand, 4, 0.5)
      break
    case 'fog':
      haze(ctx, w, h, t, rand)
      break
    case 'drizzle':
      clouds(ctx, w, h, t, rand, 2, 0.3)
      rain(ctx, w, h, t, rand, 26, 8, 170, 0.45)
      break
    case 'rain':
      rain(ctx, w, h, t, rand, 55, 14, 420, 0.5)
      break
    case 'heavy-rain':
      rain(ctx, w, h, t, rand, 95, 20, 640, 0.5)
      break
    case 'storm':
      rain(ctx, w, h, t, rand, 80, 18, 600, 0.5)
      lightning(ctx, w, h, t, still)
      break
    case 'snow':
      flakes(ctx, w, h, t, rand, 40, [1, 2.6], 26, 9, 0.85)
      break
    case 'heavy-snow':
      flakes(ctx, w, h, t, rand, 80, [1.2, 3.8], 38, 12, 0.9)
      break
    case 'hail':
      flakes(ctx, w, h, t, rand, 22, [2.2, 4.2], 230, 2, 0.85)
      break
  }

  // Light cards need a softer scene than dark ones for the same ink to stay easy to read.
  fade(ctx, w, h, o.dark ? 0.62 : 0.5)
}

/** Whether a colour (as #rgb or #rrggbb) is dark. */
export function isDarkColor(value: string): boolean {
  const hex = value.trim().replace('#', '')
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex
  if (!/^[0-9a-f]{6}$/i.test(full)) return false
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.5
}
