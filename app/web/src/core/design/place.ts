// Where cards and labels go around points (callouts on maps): near their point, clear of everything else, leaders crossing
// nothing. Pure geometry, shared by every map that pins figures.
export type Rect = [number, number, number, number]
export type Pt = [number, number]
type Seg = [number, number, number, number]
export interface PlaceOpts { w: number; h: number; area: Rect; avoid?: Rect[]; /** kept clear around every other point */ clear?: number; pad?: number; step?: number }
const hits = (a: Rect, b: Rect) => a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1]
const cross = (s: Seg, t: Seg) => {
  const d = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  return d(s[0], s[1], s[2], s[3], t[0], t[1]) * d(s[0], s[1], s[2], s[3], t[2], t[3]) < 0 && d(t[0], t[1], t[2], t[3], s[0], s[1]) * d(t[0], t[1], t[2], t[3], s[2], s[3]) < 0
}
const segHit = (s: Seg, r: Rect) => { const n = 24; for (let i = 0; i <= n; i++) { const x = s[0] + ((s[2] - s[0]) * i) / n, y = s[1] + ((s[3] - s[1]) * i) / n; if (x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3]) return true } return false }
/** The straight leader from a card's nearest edge point to its point. */
export const leader = (r: Rect, p: Pt): [Pt, Pt] => [[Math.min(r[0] + r[2], Math.max(r[0], p[0])), Math.min(r[1] + r[3], Math.max(r[1], p[1]))], p]

/** A top-left corner for each point's card, in input order; null only when the area itself is full. */
export function placeCards(points: Pt[], o: PlaceOpts): (Pt | null)[] {
  const pad = o.pad ?? 8, clear = o.clear ?? 20, step = o.step ?? 12, out: (Pt | null)[] = points.map(() => null), cards: Rect[] = [], segs: Seg[] = []
  // the most crowded points choose first
  const crowd = points.map((p) => points.reduce((a, q) => a + (q === p ? 0 : 1 / (1 + Math.hypot(p[0] - q[0], p[1] - q[1]))), 0))
  const order = points.map((_, i) => i).sort((a, b) => crowd[b]! - crowd[a]!)
  for (const i of order) {
    const p = points[i]!; let best: [number, number, number] | null = null
    for (let y = o.area[1]; y <= o.area[1] + o.area[3] - o.h; y += step) for (let x = o.area[0]; x <= o.area[0] + o.area[2] - o.w; x += step) {
      const r: Rect = [x, y, o.w, o.h], fat: Rect = [x - pad, y - pad, o.w + 2 * pad, o.h + 2 * pad]
      if ((o.avoid ?? []).some((q) => hits(fat, q)) || cards.some((q) => hits(fat, q))) continue
      const [a, b] = leader(r, p), s: Seg = [a[0], a[1], b[0], b[1]]
      let cost = Math.hypot(a[0] - p[0], a[1] - p[1]) + 0.15 * Math.hypot(x + o.w / 2 - p[0], y + o.h / 2 - p[1])
      for (const q of points) if (hits(fat, [q[0] - clear, q[1] - clear, 2 * clear, 2 * clear])) cost += q === p ? 500 : 900 // never over a country it talks about
      for (const q of cards) if (segHit(s, q)) cost += 600
      for (const t of segs) { if (cross(s, t)) cost += 350; if (segHit(t, fat)) cost += 600 }
      points.forEach((q, j) => { if (j !== i && segHit(s, [q[0] - 4, q[1] - 4, 8, 8])) cost += 150 })
      if (!best || cost < best[2]) best = [x, y, cost]
    }
    if (!best) continue
    out[i] = [best[0], best[1]]
    const r: Rect = [best[0], best[1], o.w, o.h], [a, b] = leader(r, p)
    cards.push(r); segs.push([a[0], a[1], b[0], b[1]])
  }
  return out
}
