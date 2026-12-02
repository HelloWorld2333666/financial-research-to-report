// Decorative line work drawn as editable vector shapes in the deck identity (DESIGN-DEVICES A1–A3, private library): the
// sweeping line fan of the references' covers and closing pages, a loose honeycomb of outline hexagons bleeding off a
// corner, and a single diagonal accent line separating a photograph from the content. Never data-bearing; our own
// geometry, not copied artwork.
import { path, type Mark } from '../composite'
import type { Language } from './language'
import { vividAt } from './language'

export type PatternKind = 'fan' | 'hexagons' | 'diagonal' | 'elbow'
export type PatternPlace = 'right' | 'left' | 'corner' | 'corner-tl' | 'top' | 'full'
type Box = { x: number; y: number; w: number; h: number }

/** The box a pattern occupies on a W × H slide. */
export function patternBox(place: PatternPlace | undefined, W: number, H: number): Box {
  switch (place) {
    case 'left': return { x: 0, y: 0, w: W * 0.5, h: H }
    case 'corner': return { x: W * 0.55, y: H * 0.42, w: W * 0.45, h: H * 0.58 }
    case 'corner-tl': return { x: 0, y: 0, w: W * 0.42, h: H * 0.5 }
    case 'top': return { x: 0, y: 0, w: W, h: H * 0.45 }
    case 'full': return { x: 0, y: 0, w: W, h: H }
    default: return { x: W * 0.55, y: 0, w: W * 0.45, h: H } // clear of a cover title (7 of 12 columns)
  }
}

const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, '0')
const blend = (a: string, b: string, t: number) => '#' + [1, 3, 5].map((i) => hex2(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)).join('').toUpperCase()

/** The marks of a pattern in box b (design-space px). */
export function patternMarks(kind: PatternKind, b: Box, L: Language, opts: { density?: number; mirror?: boolean } = {}): Mark[] {
  const P = (L as any).primary ?? L.color.navy, focus = (L.color as any).focus ?? vividAt(P, 0.1), accent = (L.color as any).accent ?? vividAt(P, 0.28)
  const dark = !!(L as any).dark
  if (kind === 'fan') {
    // string art (u19, closing pages): two families of straight lines whose crossings draw curves.
    // A: from the top edge (spread over the box) down to the bottom edge, reversed, so they pinch into a waist and sweep
    //    to the lower left; B: from the top edge to the right edge, so a second curve flares out to the right.
    // Colour runs from the pale accent to the focus; lines are hairlines.
    const n = Math.round(44 * (opts.density ?? 1)), fx = (x: number) => (opts.mirror ? b.x + b.w - (x - b.x) : x)
    const pale = blend(accent, '#FFFFFF', 0.35), buckets = 8
    const fam = (name: string, k0: number, A: (t: number) => [number, number], Z: (t: number) => [number, number], count: number) => {
      const runs: [number, number][][][] = Array.from({ length: buckets }, () => [])
      for (let i = 0; i < count; i++) { const t = i / (count - 1), a0 = A(t), z = Z(t); runs[Math.min(buckets - 1, Math.floor(t * buckets))]!.push([[fx(a0[0]), a0[1]], [fx(z[0]), z[1]]]) }
      return runs.map((r, k) => path(`frr-pattern fan ${name} ${k}`, r, blend(pale, focus, Math.min(1, k0 + (k / (buckets - 1)) * (1 - k0))), 0.6)).filter((m) => (m as any).paths.length)
    }
    return [
      ...fam('a', 0, (t) => [b.x + b.w * (0.02 + 0.6 * t), b.y], (t) => [b.x + b.w * (0.34 - 0.3 * t), b.y + b.h], n),
      ...fam('b', 0.3, (t) => [b.x + b.w * (0.3 + 0.68 * t), b.y], (t) => [b.x + b.w * (0.3 + 0.7 * t * t), b.y + b.h * (1 - 0.45 * t)], Math.round(n * 0.9)),
    ]
  }
  if (kind === 'hexagons') {
    // a loose honeycomb (pointy-top hexagons) anchored to the box's bottom-right corner, thinning out away from it
    // anchored to the slide corner the box touches (left or right, top or bottom)
    const r = Math.max(30, Math.min(b.w, b.h) / 6.5), wx = Math.sqrt(3) * r, right = b.x > 0, bottom = b.y > 0
    const cx0 = right ? b.x + b.w : b.x, cy0 = bottom ? b.y + b.h : b.y, sx = right ? -1 : 1, sy = bottom ? -1 : 1
    const cells: [number, number][] = []
    for (let row = 0; row < 6; row++) for (let col = 0; col < 7; col++) {
      const x = cx0 + sx * (col * wx + (row % 2 ? wx / 2 : 0)), y = cy0 + sy * row * 1.5 * r
      const d = Math.hypot((cx0 - x) / b.w, (cy0 - y) / b.h)
      if (d < 0.95 && ((row * 7 + col) * 37) % 11 < 8) cells.push([x, y]) // a deterministic sparse pick
    }
    const ring = ([x, y]: [number, number]) => { const pts = Array.from({ length: 7 }, (_, k) => { const a = Math.PI / 6 + (k * Math.PI) / 3; return [x + r * Math.cos(a), y + r * Math.sin(a)] as [number, number] }); return pts }
    const col = dark ? blend(L.color.paper, '#FFFFFF', 0.38) : blend(L.color.paper, P, 0.28)
    return [path('frr-pattern hexagons', cells.map(ring), col, 0.9)]
  }
  if (kind === 'elbow') {
    // a divider's bent accent line (library section pages): down-and-right from the top edge, then level to the right edge
    const x0 = opts.mirror ? b.x + b.w * 0.6 : b.x + b.w * 0.4, xm = opts.mirror ? b.x + b.w * 0.48 : b.x + b.w * 0.52, ym = b.y + b.h * 0.46
    return [path('frr-pattern elbow', [[[x0, b.y], [xm, ym], [opts.mirror ? b.x : b.x + b.w, ym]]], accent, 2)]
  }
  // diagonal: one thin accent line across the box, from its top edge right of centre to its bottom edge left of centre
  const x0 = opts.mirror ? b.x + b.w * 0.36 : b.x + b.w * 0.66, x1 = opts.mirror ? b.x + b.w * 0.6 : b.x + b.w * 0.4
  return [path('frr-pattern diagonal', [[[x0, b.y], [x1, b.y + b.h]]], accent, 2)]
}
