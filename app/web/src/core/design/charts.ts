// Designed charts (PD2): charts drawn by the design engine from a frr-viz/1 spec and its projection, in the slide's
// visual language: focus series emphasised, peers quiet, direct labels instead of legends, light horizontal grid only,
// controlled margins and label sizes, and annotations computed from the data. They follow the composite contract
// (composite.ts): every value is a mark named "frr-mark <series> <category> <value>", every value label
// "frr-label …", every category "frr-cat …", so the server checks the values and the client re-runs this layout to
// check positions and label texts. The spec (the chart's meaning) is unchanged; only the drawing is designed.
import { domain, dot, fmt, markName, niceTicks, path, rect, scale, spread, text, tw, type Mark, type Size } from '../composite'
import type { Projected, VizSpec } from '../viz'
import type { ElementStyle, Project } from '../types'
import { deepOf, isAmber, languageOf, vividAt, type Language } from './language'
import { NOTCHES } from '../ratings'
import { iconMarks } from './assets'

/** Families the design engine draws itself; anything else stays a native chart or a standard composite. */
// (a column chart is not redrawn as a line: that would override the user's choice of encoding)
// waterfall, doughnut and stacked or 100% stacked columns and bars are drawn in the identity too (audit 2026-12-01)
export const DESIGNED = new Set(['line', 'bar', 'dumbbell', 'waterfall', 'doughnut', 'column', 'slope', 'dot', 'lollipop', 'range', 'rating_timeline', 'multiples', 'yield_curve', 'heatmap'])
const stacked = (spec: VizSpec) => spec.subtype === 'stacked' || spec.subtype === 'percent'
// clustered columns are drawn by the design engine only when a plan built them (form 'grouped'; u04): a column chart the
// user picks by hand stays a native, editable chart
export const drawsDesigned = (spec: VizSpec, style?: ElementStyle) => style?.render === 'designed' && DESIGNED.has(spec.family)
  && (spec.family !== 'column' || stacked(spec) || style.form === 'grouped' || style.form === 'panels')

interface G { p: Project; spec: VizSpec; pr: Projected; W: number; H: number; L: Language; style: ElementStyle }
const PX = (pt: number) => (pt * 96) / 72
const lw = (t: string, pt: number, bold = false) => Math.ceil(tw(t, pt) * (bold ? 1.06 : 1))
const deltaUnit = (unit: string) => (/%/.test(unit) ? 'pp' : unit)
/** A period as a reader says it: "2025-10" is Oct 2025. */
export const sayPeriod = (t: string) => { const q = /^(\d{4})-(\d{2})$/.exec(t); return q ? `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+q[2]! - 1] ?? q[2]} ${q[1]}` : t }
const unitShort = (unit: string) => (unit.startsWith('% of ') || unit === '%' ? '%' : ` ${unit}`) // % of GDP, % of revenue

function axisText(g: G, name: string, box: { x: number; y: number; w: number; h: number }, t: string, align: 'l' | 'ctr' | 'r' = 'l') {
  const a = g.L.type.axis
  return text(name, box, t, a.pt, a.color, { align, font: a.font })
}

/** Time series: one line per series, the focus series heavy with every point marked and labelled at its end. */
/** The first projected period a dataset's source note states ("projections from 2026"). */
const noteYear = (d: any) => /projections? from (\d{4})/i.exec(d?.source_note ?? '')?.[1]
// a derived series takes the year of its entity's other series
const projectedFrom = (p: Project, id?: string) => { const d = id ? (p.datasets[id] as any) : undefined; return d ? noteYear(d) ?? (d.derived || /deriv/i.test(`${d.origin ?? ''}${d.source_note ?? ''}`) ? Object.values(p.datasets).filter((q: any) => q.geo === d.geo).map(noteYear).find(Boolean) : undefined) : undefined }

function line(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], n = pr.categories.length, mini = !!style.mini || !!style.spark, spark = !!style.spark
  const focus = Math.max(0, pr.series.findIndex((s) => s.dataset === style.emphasis))
  const last = (si: number) => { const v = pr.series[si]!.values; for (let i = v.length - 1; i >= 0; i--) if (v[i] != null) return i; return -1 }
  const endText = (si: number) => { const s = pr.series[si]!, i = last(si); return i < 0 ? '' : `${s.name}  ${fmt(p, s.values[i]!, s.cells[i]!)}${unitShort(pr.unit)}` }
  const lp = L.type.dataLabel.pt * (mini ? 0.95 : 1)
  const labelW = spark ? 8 : Math.max(...pr.series.map((_, si) => lw(endText(si), lp, true))) + 26
  const tickW = mini ? 0 : Math.max(...niceTicks(...domain(pr.series.flatMap((s) => s.values), false, 0.1)).map((t) => lw(String(t), L.type.axis.pt))) + 10
  const phases = !mini && style.phases?.length ? style.phases : null
  const x0 = tickW, x1 = W - labelW, y0 = mini ? 6 : phases ? 62 : 10, y1 = H - (mini ? 18 : 24)
  const d = domain(pr.series.flatMap((s) => s.values), false, mini ? 0.18 : 0.1)
  const ticks = niceTicks(d[0], d[1], mini ? 2 : 4), lo = Math.min(d[0], ticks[0]!), hi = Math.max(d[1], ticks[ticks.length - 1]!)
  const sy = scale(lo, hi, y1, y0), sx = (i: number) => (n === 1 ? (x0 + x1) / 2 : x0 + (i * (x1 - x0)) / (n - 1))
  // R3: a light band over the period the slide is about, labelled with the period only
  const bi = style.band ? [pr.categories.indexOf(style.band.from), pr.categories.indexOf(style.band.to)] : null
  if (bi && bi[0]! >= 0 && bi[1]! >= bi[0]! && !mini) {
    const half = n > 1 ? (x1 - x0) / (n - 1) / 2 : 20, bx0 = Math.max(x0, sx(bi[0]!) - half), bx1 = Math.min(x1, sx(bi[1]!) + half)
    out.push(rect('frr-band period', { x: bx0, y: y0, w: bx1 - bx0, h: y1 - y0 }, L.color.surface))
    const t = style.band!.from === style.band!.to ? style.band!.from : `${style.band!.from}–${style.band!.to}`
    out.push(text('frr-band label', { x: bx0 + 6, y: y0 + 2, w: Math.max(40, bx1 - bx0 - 12), h: 14 }, t, L.type.axis.pt, L.color.muted, { font: L.type.axis.font, bold: true }))
  }
  // named phases (library biopharma funding page): a serif title in the accent over each phase, an arrow spanning it, and a
  // dashed boundary between phases down through the plot
  if (phases) {
    const half = n > 1 ? (x1 - x0) / (n - 1) / 2 : 20, cp = chartPalette(L)
    phases.forEach((ph, k) => {
      const a = pr.categories.indexOf(ph.from), b = pr.categories.indexOf(ph.to)
      if (a < 0 || b < a) return
      const xa = Math.max(x0, sx(a) - (a ? half : 0)), xb = Math.min(x1, sx(b) + (b < n - 1 ? half : 0))
      out.push(text(`frr-phase ${k}`, { x: xa + 6, y: 0, w: xb - xa - 8, h: 26 }, ph.label, 15, cp.focus, { bold: true, font: (/Source Serif 4/.test(L.type.heroSmall.font) ? 'Source Serif 4' : L.type.heroSmall.font) }))
      out.push(path(`frr-phase arrow ${k}`, [[[xa + 6, 34], [xb - 6, 34]], [[xb - 14, 29], [xb - 6, 34], [xb - 14, 39]]], cp.focus, 1.5))
      if (k > 0) out.push(path(`frr-phase edge ${k}`, [[[xa, 2], [xa, y1]]], L.color.muted, 0.75, true))
    })
  }
  if (!mini) {
    for (const t of ticks) {
      out.push(path(`frr-grid y${t}`, [[[x0, sy(t)], [x1, sy(t)]]], L.color.grid, L.chart.gridWidth))
      out.push(axisText(g, `frr-tick y${t}`, { x: 0, y: sy(t) - 7, w: x0 - 8, h: 14 }, String(t).replace('-', '−'), 'r'))
    }
  }
  out.push(path('frr-baseline', [[[x0, y1], [x1, y1]]], L.color.hair, 1))
  pr.categories.forEach((c, i) => { if (!mini || i === 0 || i === n - 1) out.push(axisText(g, `frr-cat ${i}`, { x: sx(i) - 30, y: y1 + 5, w: 60, h: 14 }, c, 'ctr')) })
  const order = pr.series.map((_, i) => i).filter((i) => i !== focus).concat(focus)
  // calibrated (u06/u09): a named focus in the vivid accent, otherwise the structure colour; peers solid, never washed out
  const cp = chartPalette(L), peerCol = (k: number) => ((L as any).dark ? ['#FFFFFF', '#8E98A2', '#C9D0D6', '#6C7782'] : [cp.dark, '#9AA0A6', tint(cp.dark, 0.45), cp.accentSoft])[k % 4]!
  const colOf = new Map(order.map((si, k) => [si, si === focus ? (style.emphasis ? cp.accent : cp.dark) : peerCol(k)]))
  for (const si of order) {
    const s = pr.series[si]!, col = colOf.get(si)!, isF = si === focus
    const runs: [number, number][][] = []; let cur: [number, number][] = []
    s.values.forEach((v, i) => { if (v == null) { if (cur.length) runs.push(cur); cur = [] } else cur.push([sx(i), sy(v)]) })
    if (cur.length) runs.push(cur)
    // projections are dashed (rule): the first projected period is stated by the dataset's own source note
    const fromP = projectedFrom(p, s.dataset), xp = fromP ? pr.categories.findIndex((t) => t >= fromP) : -1
    const cut = xp > 0 ? sx(xp - 1) : Infinity, wide = isF ? L.chart.focusWidth + 1.25 : L.chart.peerWidth + 0.5
    const solid = runs.map((r) => r.filter((q) => q[0] <= cut + 0.5)).filter((r) => r.length > 1), dashed = xp >= 0 ? runs.map((r) => r.filter((q) => q[0] >= (xp > 0 ? cut : -1) - 0.5)).filter((r) => r.length > 1) : []
    if (solid.length && xp !== 0) out.push(path(`frr-line ${si}`, solid, col, wide))
    if (dashed.length) out.push(path(`frr-line projected ${si}`, dashed, col, wide, true))
    if (dashed.length && si === order[0] && !mini) out.push(axisText(g, 'frr-note projection', { x: x1 - 130, y: y0 - (phases ? 0 : 8), w: 130, h: 14 }, 'Dashed: projection', 'r'))
    s.values.forEach((v, i) => { if (v != null) out.push(dot(markName(si, i, v), sx(i), sy(v), isF ? L.chart.focusDot : L.chart.peerDot, col, `${s.name}, ${pr.categories[i]}: ${fmt(p, v, s.cells[i]!)} ${pr.unit}`)) })
  }
  // end labels, pushed apart vertically; the focus label bold in the structure colour
  const ends = pr.series.map((_, si) => last(si)), ys = spread(ends.map((i, si) => (i < 0 ? -1e6 : sy(pr.series[si]!.values[i]!))), PX(lp) * 1.25, y0, y1)
  if (!spark) pr.series.forEach((s, si) => {
    const i = ends[si]!; if (i < 0) return
    const t = endText(si), isF = si === focus
    out.push(text(`frr-label ${si} ${i}`, { x: x1 + 10, y: ys[si]! - 8, w: lw(t, lp, isF) + 4, h: 16 }, t, lp, isF ? cp.focus : L.color.ink, { bold: isF, font: L.type.dataLabel.font }))
  })
  // R3: one callout on the focus series' highest or lowest value, when that isn't its last point (the end label shows it)
  if (style.callout && !mini) {
    const s = pr.series[focus]!, idx = s.values.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0)
    const i = idx.reduce((a, b) => ((style.callout === 'max' ? s.values[b]! > s.values[a]! : s.values[b]! < s.values[a]!) ? b : a), idx[0] ?? -1)
    if (i >= 0 && i !== ends[focus]) {
      const v = s.values[i]!, t = `${style.callout === 'max' ? 'High' : 'Low'} ${pr.categories[i]}: ${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`, w = lw(t, L.type.caption.pt, true) + 4
      // beside the point with a short horizontal leader: to the right unless that runs past the plot
      const right = sx(i) + 26 + w <= x1, yc = Math.min(Math.max(sy(v), y0 + 8), y1 - 8)
      const lx0 = right ? sx(i) + 7 : sx(i) - 7, lx1 = right ? sx(i) + 20 : sx(i) - 20
      out.push(path('frr-callout leader', [[[lx0, yc], [lx1, yc]]], L.color.gold, 1))
      out.push(text(`frr-label callout`, { x: right ? lx1 + 4 : lx1 - 4 - w, y: yc - 7, w, h: 14 }, t, L.type.caption.pt, L.color.navy, { bold: true, font: L.type.caption.font, align: right ? 'l' : 'r' }))
    }
  }
  // annotation: the focus series' start value, and its change over the period
  if (style.annotate === 'change' && !mini) {
    const s = pr.series[focus]!, i0 = s.values.findIndex((v) => v != null), i1 = ends[focus]!
    if (i0 >= 0 && i1 > i0) {
      const a = s.values[i0]!, b = s.values[i1]!, t0 = `${fmt(p, a, s.cells[i0]!)}${unitShort(pr.unit)}`
      const above = sy(a) - 26 > y0
      out.push(text(`frr-label ${focus} start`, { x: sx(i0) - 4, y: above ? sy(a) - 24 : sy(a) + 8, w: lw(t0, L.type.dataLabel.pt) + 4, h: 16 }, t0, L.type.dataLabel.pt, L.color.navy, { font: L.type.dataLabel.font }))
      const dlt = `${b - a > 0 ? '+' : ''}${fmt(p, b - a, s.cells[i1]!)} ${deltaUnit(pr.unit)} since ${pr.categories[i0]}`.replace('+−', '−')
      const dw = lw(dlt, L.type.caption.pt, true) + 4
      out.push(text(`frr-label ${focus} delta`, { x: x1 + 10, y: Math.max(y0 - 16, ys[focus]! - 26), w: dw, h: 14 }, dlt, L.type.caption.pt, L.color.gold, { bold: true, font: L.type.caption.font }))
    }
  }
  // annotation: the gap between the focus series and a reference series, bracketed at the first and last period
  const ri = style.reference ? pr.series.findIndex((x) => x.dataset === style.reference) : -1
  if (style.annotate === 'gap' && ri >= 0 && !mini) {
    const F = pr.series[focus]!, R = pr.series[ri]!
    const both = pr.categories.map((_, i) => i).filter((i) => F.values[i] != null && R.values[i] != null)
    for (const [k, i] of [[0, both[0]], [1, both[both.length - 1]]] as [number, number | undefined][]) {
      if (i == null || (k === 1 && i === both[0])) continue
      const yf = sy(F.values[i]!), yr = sy(R.values[i]!), x = sx(i) + (k === 0 ? 14 : -14), strong = k === 1
      out.push(path(`frr-bracket ${k}`, [[[x - 4, yf + 6], [x, yf + 6], [x, yr - 6], [x - 4, yr - 6]].map(([a, b]) => [k === 0 ? 2 * x - a : a, b] as [number, number])], strong ? L.color.gold : L.color.goldSoft, strong ? 1.5 : 1))
      const t = `${fmt(p, F.values[i]! - R.values[i]!, F.cells[i]!)} ${deltaUnit(pr.unit)}`, tw0 = lw(t, L.type.dataLabel.pt, strong) + 4
      out.push(text(`frr-label gap ${k}`, { x: k === 0 ? x + 8 : x - 8 - tw0, y: (yf + yr) / 2 - 8, w: tw0, h: 16 }, t, L.type.dataLabel.pt, strong ? L.color.gold : L.color.muted, { bold: strong, align: k === 0 ? 'l' : 'r', font: L.type.dataLabel.font }))
    }
  }
  const gaps = pr.series.flatMap((s) => pr.categories.filter((_, i) => s.values[i] == null).map((c) => `${s.name} ${c}`))
  if (gaps.length && !mini) out.push(axisText(g, 'frr-gap note', { x: x0, y: H - 12, w: W - x0, h: 12 }, `No value: ${gaps.join(', ')}`))
  return out
}

/** Ranking: one bar per entity in the view's order, values written at the bar ends, the focus entity in navy on a tinted row. */
const tint = (h: string, t: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) + (255 - parseInt(h.slice(i, i + 2), 16)) * t).toString(16).padStart(2, '0')).join('')

function rankBar(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], s = pr.series[0]!, n = pr.categories.length
  const focusName = style.emphasis ? p.datasets[style.emphasis]?.entity : undefined
  const flagW = style.flags ? 30 : 0, np = 12, vp = L.type.dataLabel.pt, pad = style.panel ? 18 : (style as any).groups ? 12 : 0, rankW = style.ranks ? 30 : 0
  if (style.panel) out.push(rect('frr-panel', { x: 0, y: 0, w: W, h: H }, L.color.surface))
  const nameW = pad + rankW + flagW + Math.max(...pr.categories.map((c) => lw(c, np, c === focusName))) + 18
  const vals = s.values.map((v, i) => (v == null ? 'n/a' : `${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`))
  const valW = Math.max(...vals.map((v) => lw(v, vp, true))) + 14
  const neg = s.values.some((v) => v != null && v < 0), pos = s.values.some((v) => v != null && v > 0)
  // row stripes by group (survey bars): a colour key over the rows says what each stripe means
  const gr = (style as any).groups as Record<string, string> | undefined, keyH = gr ? keyRow(out, L, W, [...new Set(Object.values(gr))].map((q) => [q, groupCol(L, gr, q)] as [string, string])) : 0
  const top = 6 + pad + keyH, bot = H - 6 - pad, rowH = (bot - top) / n, barH = rowH * L.chart.barHeight
  const x0 = nameW + (neg ? valW : 0), x1 = W - pad - (pos ? valW : 4)
  const d = domain(s.values, true, 0.02), sx = scale(d[0], d[1], x0, x1), z = sx(0)
  pr.categories.forEach((c, i) => {
    const v = s.values[i], yc = top + rowH * (i + 0.5), isF = c === focusName
    if (isF) out.push(rect('frr-band focus', { x: pad ? pad / 2 : 0, y: top + rowH * i + 1, w: W - pad, h: rowH - 2 }, style.panel ? L.color.surfaceDeep : L.color.surface))
    if (rankW) out.push(text(`frr-rank ${i}`, { x: pad, y: yc - 9, w: rankW - 6, h: 18 }, String(i + 1), np, isF ? L.color.navy : L.color.muted, { align: 'l', bold: isF, font: L.type.dataLabel.font }))
    const fl = style.flags ? flag(out, p, c, pad + rankW, yc - 7, 21, 14) : false
    const grp = (style as any).groups?.[c]
    if (grp) out.push(rect(`frr-stripe ${i}`, { x: 0, y: top + rowH * i + rowH * 0.1, w: 6, h: rowH * 0.8 }, groupCol(L, (style as any).groups, grp)))
    out.push(text(`frr-cat ${i}`, { x: pad + rankW + (fl ? flagW : 0), y: yc - 9, w: nameW - 12 - pad - rankW - (fl ? flagW : 0), h: 18 }, c, np, isF ? L.color.navy : L.color.ink, { align: fl ? 'l' : 'r', bold: isF, font: L.type.body.font }))
    if (v == null) { out.push(axisText(g, `frr-gap ${i}`, { x: x0, y: yc - 7, w: 80, h: 14 }, 'no value')); return }
    const a = Math.min(z, sx(v)), b = Math.max(z, sx(v))
    // signs: falls in a muted tint of the identity's alert colour, rises in the neutral peer grey; the focus keeps the structure colour
    // calibrated (STYLE-SPEC §1.2): a long ranking (9+ rows) is a deep field with the focus in the accent (u09); a short one
    // is light grey with the focus in the electric focus colour (u06); no focus: all deep; falls (signs) in a muted alert tint
    const cp = chartPalette(L), long = n >= 9, field = !focusName || long ? cp.dark : cp.rest
    const fill = isF ? (long ? cp.accent : cp.focus) : style.signs && v < 0 ? cp.fall : field
    out.push(rect(markName(0, i, v), { x: a, y: yc - barH / 2, w: Math.max(1, b - a), h: barH }, fill, `${c}: ${vals[i]}`))
    const t = vals[i]!, w = lw(t, vp, isF) + 2
    out.push(text(`frr-label 0 ${i}`, v < 0 ? { x: a - 8 - w, y: yc - 8, w, h: 16 } : { x: b + 8, y: yc - 8, w, h: 16 }, t, vp, isF ? L.color.navy : L.color.ink, { align: v < 0 ? 'r' : 'l', bold: isF, font: L.type.dataLabel.font }))
  })
  out.push(path('frr-zero', [[[z, top - 2], [z, bot]]], L.color.muted, 1))
  return out
}

/** Change between two periods per entity: a quiet start point, a solid end point, the focus row emphasised. */
function dumbbell(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]]
  const focusName = style.emphasis ? p.datasets[style.emphasis]?.entity : undefined
  const order = pr.categories.map((_, i) => i).sort((a, b) => (A.values[a] == null || B.values[a] == null ? 1 : 0) - (A.values[b] == null || B.values[b] == null ? 1 : 0) || (B.values[a] ?? 0) - (B.values[b] ?? 0))
  const flagW = style.flags ? 30 : 0, np = style.flags ? K.cat : 10.5, nameW = flagW + Math.max(...pr.categories.map((c) => lw(c, np, c === focusName))) + 18
  // few rows get taller rows (up to 96 px), and the block sits centred with its key directly above it
  const cap = pr.categories.length <= 4 ? 96 : 64, rowH = Math.min(cap, (H - 66) / pr.categories.length), top = 40 + Math.max(0, (H - 66 - rowH * pr.categories.length) / 2), bot = top + rowH * pr.categories.length
  const d = domain([...A.values, ...B.values], false, 0.12), ticks = niceTicks(d[0], d[1], 4), lo = Math.min(d[0], ticks[0]!), hi = Math.max(d[1], ticks[ticks.length - 1]!)
  const x0 = nameW + 50, x1 = W - 60, sx = scale(lo, hi, x0, x1)
  for (const t of ticks) {
    out.push(path(`frr-grid x${t}`, [[[sx(t), top - 4], [sx(t), bot]]], t === 0 ? L.color.muted : L.color.grid, t === 0 ? 1 : L.chart.gridWidth))
    out.push(axisText(g, `frr-tick x${t}`, { x: sx(t) - 24, y: bot + 6, w: 48, h: 14 }, String(t).replace('-', '−'), 'ctr'))
  }
  // key, written once at the top
  const ky = top - 26, kx0 = Math.min(x0, W - 152)
  out.push({ ...dot('frr-key a', kx0, ky + 7, 4.5, L.color.paper), stroke: L.color.muted, strokeW: 1.25 } as Mark)
  out.push(axisText(g, 'frr-key a text', { x: kx0 + 10, y: ky, w: 60, h: 14 }, A.name), dot('frr-key b', kx0 + 80, ky + 7, 4.5, chartPalette(L).dark), axisText(g, 'frr-key b text', { x: kx0 + 90, y: ky, w: 60, h: 14 }, B.name))
  order.forEach((i, row) => {
    const yc = top + rowH * (row + 0.5), c = pr.categories[i]!, isF = c === focusName, a = A.values[i], b = B.values[i]
    if (isF) out.push(rect('frr-band focus', { x: 0, y: top + rowH * row + 1, w: W, h: rowH - 2 }, L.color.surface))
    const fl = style.flags ? flag(out, p, c, 0, yc - 7, 21, 14) : false
    out.push(text(`frr-cat ${i}`, { x: fl ? flagW : 0, y: yc - 9, w: nameW - 12 - (fl ? flagW : 0), h: 18 }, c, np, isF ? L.color.navy : L.color.ink, { align: fl ? 'l' : 'r', bold: isF, font: L.type.body.font }))
    const cp = chartPalette(L)
    if (a != null && b != null) out.push(path(`frr-link ${i}`, [[[sx(a), yc], [sx(b), yc]]], isF ? cp.accent : cp.rest, isF ? 4 : 3))
    const col = isF ? L.color.navy : L.color.ink
    if (a != null) out.push({ ...dot(markName(0, i, a), sx(a), yc, 6, L.color.paper, `${c}, ${A.name}: ${fmt(p, a, A.cells[i]!)} ${pr.unit}`), stroke: isF ? cp.accent : cp.dark, strokeW: 2 } as Mark)
    if (b != null) out.push(dot(markName(1, i, b), sx(b), yc, 7, isF ? cp.accent : cp.dark, `${c}, ${B.name}: ${fmt(p, b, B.cells[i]!)} ${pr.unit}`))
    if (b != null) {
      const t = `${fmt(p, b, B.cells[i]!)}${unitShort(pr.unit)}`, right = a == null || b >= a, w = lw(t, L.type.dataLabel.pt, isF) + 2
      const xa = a == null ? sx(b) : sx(Math.min(a, b)), xb = a == null ? sx(b) : sx(Math.max(a, b))
      out.push(text(`frr-label 1 ${i}`, right ? { x: xb + 10, y: yc - 8, w, h: 16 } : { x: xa - 10 - w, y: yc - 8, w, h: 16 }, t, L.type.dataLabel.pt, col, { align: right ? 'l' : 'r', bold: isF, font: L.type.dataLabel.font }))
    } else out.push(axisText(g, `frr-gap 1 ${i}`, { x: x1 + 4, y: yc - 7, w: 56, h: 14 }, `${B.name} n/a`))
  })
  return out
}

/** National flags as native striped shapes (public-domain designs, drawn here), used as category markers beside names. */
const FLAGS: Record<string, { dir: 'v' | 'h'; c: string[]; w?: number[] }> = {
  FR: { dir: 'v', c: ['#0055A4', '#FFFFFF', '#EF4135'] }, DE: { dir: 'h', c: ['#000000', '#DD0000', '#FFCE00'] }, IT: { dir: 'v', c: ['#009246', '#FFFFFF', '#CE2B37'] },
  BE: { dir: 'v', c: ['#000000', '#FDDA24', '#EF3340'] }, NL: { dir: 'h', c: ['#AE1C28', '#FFFFFF', '#21468B'] }, AT: { dir: 'h', c: ['#ED2939', '#FFFFFF', '#ED2939'] },
  ES: { dir: 'h', c: ['#AA151B', '#F1BF00', '#AA151B'], w: [1, 2, 1] }, PT: { dir: 'v', c: ['#006600', '#FF0000'], w: [2, 3] }, IE: { dir: 'v', c: ['#169B62', '#FFFFFF', '#FF883E'] },
}
const geoOf = (p: Project, entity: string) => Object.values(p.datasets).find((d) => d.entity === entity)?.geo?.toUpperCase()
function flag(out: Mark[], p: Project, entity: string, x: number, y: number, w = 18, h = 12) {
  const geo = geoOf(p, entity) ?? '', f = FLAGS[geo]
  if (geo === 'JP') { out.push({ ...rect(`frr-flag ${entity} field`, { x, y, w, h }, '#FFFFFF'), stroke: '#B4BBC4', strokeW: 0.75 } as Mark, dot(`frr-flag ${entity} disc`, x + w / 2, y + h / 2, h * 0.3, '#BC002D')); return true }
  // no native design: an empty, named slot; the build places the flag picture from the asset library over it
  if (!f) { if (!geo) return false; out.push({ ...rect(`frr-flagslot ${geo}`, { x, y: y - 1.5, w, h: h + 3 }, 'none') } as Mark); return true }
  const ws = f.w ?? f.c.map(() => 1), sum = ws.reduce((a, b) => a + b, 0)
  let at = 0
  f.c.forEach((col, i) => {
    const part = ws[i]! / sum
    out.push(rect(`frr-flag ${entity} ${i}`, f.dir === 'v' ? { x: x + at * w, y, w: part * w, h } : { x, y: y + at * h, w, h: part * h }, col))
    at += part
  })
  out.push({ ...rect(`frr-flag ${entity} frame`, { x, y, w, h }, 'none'), stroke: '#D6D0C6', strokeW: 0.75 } as Mark)
  return true
}

/** Gate E: a two-period comparison for one focus entity as two columns, the increment highlighted in the primary colour
 *  (or the decrease shown as an outlined ghost), with the change written large above. Every value is a named mark. */
function deltaColumns(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]]
  const i = Math.max(0, pr.categories.findIndex((c) => c === (style.emphasis ? p.datasets[style.emphasis]?.entity : undefined)))
  const a = A.values[i], b = B.values[i]
  if (a == null || b == null) return [axisText(g, 'frr-gap', { x: 0, y: H / 2, w: W, h: 14 }, 'no value')]
  const u = unitShort(pr.unit), top = 116, base = H - 28
  // peers (u11): with `flags` and further entities, their latest values stand beside the second column on an accent rule
  const peers = style.flags ? pr.categories.map((c, k) => ({ c, k, v: B.values[k] })).filter((q) => q.k !== i && q.v != null).slice(0, 4) : []
  const peerW = peers.length ? 118 : 0, colW = Math.min(110, (W - peerW) * 0.34), gap = Math.min(70, (W - peerW) * 0.14)
  const x0 = peers.length ? 16 : (W - (2 * colW + gap)) / 2, x1 = x0 + colW + gap
  const lo = Math.min(0, a, b), hi = Math.max(0, a, b), sy = scale(lo, hi === lo ? lo + 1 : hi, base, top), z = sy(0)
  const col = (x: number, v: number) => ({ x, y: Math.min(z, sy(v)), w: colW, h: Math.max(1, Math.abs(sy(v) - z)) })
  // calibrated (u11): both levels in the structure colour, the increment in the vivid accent
  const cp = chartPalette(L)
  out.push(rect(markName(0, i, a), col(x0, a), cp.dark, `${A.name}: ${fmt(p, a, A.cells[i]!)}${u}`))
  out.push(rect(markName(1, i, b), col(x1, b), cp.dark, `${B.name}: ${fmt(p, b, B.cells[i]!)}${u}`))
  const up = Math.abs(b) > Math.abs(a)
  if (up) out.push(rect('frr-delta increment', { x: x1, y: Math.min(sy(a), sy(b)), w: colW, h: Math.abs(sy(b) - sy(a)) }, cp.accent))
  else out.push({ ...rect('frr-delta ghost', { x: x1, y: Math.min(sy(a), sy(b)), w: colW, h: Math.abs(sy(b) - sy(a)) }, 'none'), stroke: cp.accent, strokeW: 2 } as Mark)
  const lp = L.type.dataLabel.pt
  for (const [k, x, v, S] of [[0, x0, a, A], [1, x1, b, B]] as [number, number, number, typeof A][]) {
    const t = `${fmt(p, v, S.cells[i]!)}${u}`, yv = v >= 0 ? Math.min(sy(v), up && k === 1 ? sy(b) : sy(v)) - 22 : sy(v) + 6
    out.push(text(`frr-label ${k} ${i}`, { x, y: yv, w: colW, h: 18 }, t, lp, L.color.ink, { bold: k === 1, align: 'ctr', font: L.type.dataLabel.font }))
    out.push(axisText(g, `frr-cat ${k}`, { x, y: base + 8, w: colW, h: 14 }, S.name, 'ctr'))
  }
  out.push(path('frr-baseline', [[[x0 - 16, z], [x1 + colW + 16, z]]], L.color.ink, 1))
  // the change, large, with a short rising (or falling) leader from the first column's top to the second's
  const ch = b - a, ct = `${ch > 0 ? '+' : ''}${fmt(p, ch, B.cells[i]!)} ${deltaUnit(pr.unit)}`.replace('-', '−')
  bigDelta(out, L, ct, x0 + colW * 0.3, ch >= 0 ? 78 : 14, x1 + colW * 0.8, ch >= 0 ? 14 : 78)
  if (peers.length) {
    const px = x1 + colW + 20, ph = 46, py = top - 4
    out.push(rect('frr-peer rule', { x: px, y: py, w: 4, h: ph * peers.length - 6 }, cp.accent))
    peers.forEach((q, n) => {
      const y = py + n * ph
      flag(out, p, q.c, px + 14, y + 4, 30, 20)
      out.push(text(`frr-label 1 ${q.k}`, { x: px + 52, y: y - 2, w: 66, h: 18 }, `${fmt(p, q.v!, B.cells[q.k]!)}${u}`, lp, L.color.ink, { font: L.type.dataLabel.font }))
      out.push(text(`frr-cat peer ${q.k}`, { x: px + 52, y: y + 17, w: 70, h: 16 }, q.c, K.small, L.color.muted, { font: L.type.body.font }))
    })
  }
  return out
}

/** Gate E: a compact benchmark list: flag, entity, the latest value (a named mark) and the change; the focus row tinted. */
function benchList(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]]
  const focusName = style.emphasis ? p.datasets[style.emphasis]?.entity : undefined, n = pr.categories.length
  const order = pr.categories.map((_, i) => i).sort((x, y) => (pr.categories[x] === focusName ? -1 : pr.categories[y] === focusName ? 1 : (B.values[y] ?? 0) - (B.values[x] ?? 0)))
  const u = unitShort(pr.unit), du = deltaUnit(pr.unit), tp = L.type.cell.pt, head = 26, rowH = Math.min(64, (H - head) / n)
  const chgW = 78, valW = 70, aX = W - chgW - 2 * valW - 12, bX = W - chgW - valW - 6
  for (const [t, x, w, al] of [[A.name, aX, valW, 'r'], [B.name, bX, valW, 'r'], ['Change', W - chgW, chgW, 'r']] as [string, number, number, 'l' | 'r'][])
    if (t) out.push(text(`frr-head ${t}`, { x, y: head - 20, w, h: 16 }, t, L.type.cellHead.pt, L.color.muted, { bold: true, align: al, font: L.type.cellHead.font }))
  out.push(path('frr-head rule', [[[0, head], [W, head]]], L.color.rule ?? L.color.ink, 1))
  order.forEach((i, row) => {
    const t0 = head + row * rowH, yc = t0 + rowH / 2, c = pr.categories[i]!, isF = c === focusName, a = A.values[i], b = B.values[i]
    if (isF) out.push(rect('frr-band focus', { x: 0, y: t0 + 1, w: W, h: rowH - 2 }, L.color.surfaceDeep))
    if (row > 0) out.push(path(`frr-row ${row}`, [[[0, t0], [W, t0]]], L.color.hair, 0.75))
    const hasFlag = flag(out, p, c, 6, yc - 6)
    out.push(text(`frr-cat ${i}`, { x: hasFlag ? 34 : 6, y: yc - 9, w: aX - 40, h: 18 }, c, tp, isF ? L.color.navy : L.color.ink, { bold: isF, font: L.type.cell.font }))
    if (a != null) out.push({ ...text(markName(0, i, a), { x: aX, y: yc - 9, w: valW, h: 18 }, `${fmt(p, a, A.cells[i]!)}${u}`, tp, L.color.muted, { align: 'r', font: L.type.cell.font }) } as Mark)
    if (b != null) out.push({ ...text(markName(1, i, b), { x: bX, y: yc - 10, w: valW, h: 20 }, `${fmt(p, b, B.cells[i]!)}${u}`, tp + 0.5, isF ? L.color.navy : L.color.ink, { bold: true, align: 'r', font: L.type.cell.font }) } as Mark)
    if (a != null && b != null) {
      const ch = b - a, t = `${ch > 0 ? '+' : ''}${fmt(p, ch, B.cells[i]!)} ${du}`.replace('-', '−')
      out.push(text(`frr-label chg ${i}`, { x: W - chgW, y: yc - 9, w: chgW, h: 18 }, t, tp, isF ? L.color.navy : L.color.muted, { bold: isF, align: 'r', font: L.type.cell.font }))
    }
  })
  return out
}

/** Gate E: a two-period comparison as a ranked table. Rows run in the message's direction (largest deficit, i.e. lowest
 *  balance, first); columns: rank, entity, a bar of the latest value with its label, the earlier value, the change.
 *  Both periods' values are named marks (the earlier one a text mark), so integrity checks every figure in the table. */
function rankTable(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]]
  const focusName = style.emphasis ? p.datasets[style.emphasis]?.entity : undefined, n = pr.categories.length
  const desc = style.order === 'desc', order = pr.categories.map((_, i) => i).sort((a, b) => desc ? (B.values[b] ?? -Infinity) - (B.values[a] ?? -Infinity) : (B.values[a] ?? Infinity) - (B.values[b] ?? Infinity))
  const tp = L.type.cell.pt, hp = L.type.cellHead.pt, vp = L.type.dataLabel.pt, ink = L.color.ink
  const u = unitShort(pr.unit), du = deltaUnit(pr.unit)
  const rankW = 26, nameW = Math.max(...pr.categories.map((c) => lw(c, tp, c === focusName))) + 16 + (style.flags ? 26 : 0), prevW = Math.max(lw(A.name, hp, true), 58) + 14, chgW = Math.max(lw('Change', hp, true), 78) + 22
  const barX0 = rankW + nameW, barX1 = W - prevW - chgW - 12, head = 30, rowH = (H - head) / n, barH = Math.min(32, rowH * L.chart.barHeight)
  const valW = Math.max(...B.values.map((v, i) => (v == null ? 0 : lw(`${fmt(p, v, B.cells[i]!)}${u}`, vp, true)))) + 12
  const neg = B.values.some((v) => v != null && v < 0), pos = B.values.some((v) => v != null && v > 0)
  const d = domain(B.values, true, 0.02), sx = scale(d[0], d[1], barX0 + (neg ? valW : 0), barX1 - (pos ? valW : 0)), z = sx(0)
  const ht = (name: string, x: number, w: number, t: string, align: 'l' | 'r' | 'ctr' = 'l') => out.push(text(name, { x, y: head - 22, w, h: 18 }, t, hp, ink, { bold: true, align, font: L.type.cellHead.font }))
  // monthly periods read as "Oct 2026" (e.g. two editions of a forecast), not "2026-10"
  const pn = (s: string) => { const m = /^(\d{4})-(\d{2})$/.exec(s); return m ? `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1]} ${m[1]}` : s }
  ht('frr-head rank', 0, rankW, '#'), ht('frr-head bar', barX0, barX1 - barX0, pn(B.name), 'r'), ht('frr-head prev', barX1 + 12, prevW, pn(A.name), 'r'), ht('frr-head chg', W - chgW, chgW, 'Change', 'r')
  out.push(path('frr-head rule', [[[0, head], [W, head]]], ink, 1))
  order.forEach((i, row) => {
    const top = head + row * rowH, yc = top + rowH / 2, c = pr.categories[i]!, isF = c === focusName, a = A.values[i], b = B.values[i]
    if (isF) out.push(rect('frr-band focus', { x: 0, y: top + 1, w: W, h: rowH - 2 }, L.color.surfaceDeep))
    if (row > 0) out.push(path(`frr-row ${row}`, [[[0, top], [W, top]]], L.color.hair, 0.75))
    out.push(text(`frr-rank ${i}`, { x: 4, y: yc - 9, w: rankW - 4, h: 18 }, String(row + 1), tp, isF ? L.color.navy : L.color.muted, { bold: isF, font: L.type.cell.font }))
    const fl = style.flags ? flag(out, p, c, rankW, yc - 6) : false
    out.push(text(`frr-cat ${i}`, { x: rankW + (fl ? 26 : 0), y: yc - 9, w: nameW - 8, h: 18 }, c, tp, isF ? L.color.navy : ink, { bold: isF, font: L.type.cell.font }))
    if (b != null) {
      const x0 = Math.min(z, sx(b)), x1 = Math.max(z, sx(b)), t = `${fmt(p, b, B.cells[i]!)}${u}`, w = lw(t, vp, isF) + 2
      out.push(rect(markName(1, i, b), { x: x0, y: yc - barH / 2, w: Math.max(1, x1 - x0), h: barH }, isF ? chartPalette(L).accent : chartPalette(L).dark, `${c}, ${B.name}: ${t}`))
      // the value inside the bar at its outer end when it fits (white on the focus bar), else just outside it
      const inside = x1 - x0 > w + 18
      out.push(text(`frr-label 1 ${i}`, inside ? (b < 0 ? { x: x0 + 9, y: yc - 9, w, h: 18 } : { x: x1 - 9 - w, y: yc - 9, w, h: 18 }) : (b < 0 ? { x: x0 - 8 - w, y: yc - 9, w, h: 18 } : { x: x1 + 8, y: yc - 9, w, h: 18 }),
        t, vp, inside ? '#FFFFFF' : ink, { bold: isF, align: inside ? (b < 0 ? 'l' : 'r') : (b < 0 ? 'r' : 'l'), font: L.type.dataLabel.font }))
    } else out.push(axisText(g, `frr-gap 1 ${i}`, { x: barX0, y: yc - 7, w: 80, h: 14 }, 'no value'))
    if (a != null) out.push({ ...text(markName(0, i, a), { x: barX1 + 12, y: yc - 9, w: prevW, h: 18 }, `${fmt(p, a, A.cells[i]!)}${u}`, tp, L.color.muted, { align: 'r', font: L.type.cell.font }) } as Mark)
    if (a != null && b != null) {
      const ch = b - a, t = `${ch > 0 ? '▲ +' : ch < 0 ? '▼ ' : ''}${fmt(p, ch, B.cells[i]!)} ${du}`.replace('-', '−')
      out.push(text(`frr-label chg ${i}`, { x: W - chgW, y: yc - 9, w: chgW, h: 18 }, t, tp, ch < 0 ? L.color.navy : L.color.muted, { align: 'r', bold: isF, font: L.type.cell.font }))
    }
  })
  out.push(path('frr-zero', [[[z, head + 4], [z, H - 2]]], L.color.muted, 0.75))
  return out
}

// ---------------------------------------------------------------- calibrated visual weight (2026-12-01)
// Measured against the user's reference slides (private library, user-refs u01–u20): solid, saturated marks (bars about
// two thirds of their band), labels at 12 pt in ink rather than small grey type, the structure colour plus ONE vivid second
// colour, grey only for a remainder or "other", conclusions written large on the chart (serif delta with an arrow), and
// exhibits that fill their module. Every designed chart below reads its sizes and colours from here.
export const K = { cat: 12, val: 12, small: 10.5, key: 10.5, big: 24, band: 0.66, barBand: 0.7 }
/** The vivid second colour when an identity names none: the primary's hue, saturated, at the references' cyan luminance. */
export const vivid = (hex: string) => vividAt(hex, 0.28)
/** The chart palette of a language, in the references' roles (STYLE-SPEC §1): a deep near-black shade (dark series,
 *  the field of a long ranking), an electric focus (the focus bar or series), a lighter vivid accent (second series, the
 *  focus in a deep field, big figures on dark), its pale tint (third series), light grey for "other", mid grey for a
 *  benchmark, and a muted alert tint for falls. */
export function chartPalette(L: Language) {
  const P = (L as any).primary ?? L.color.navy, accent = (L.color as any).accent ?? (isAmber(P) ? vividAt(P, 0.42) : vivid(P)), focus = (L.color as any).focus ?? (isAmber(P) ? vividAt(P, 0.2) : vividAt(P, 0.1)), amber = isAmber(P)
  if ((L as any).dark) { // on a dark page (u10, u12, library s22/s25/s30): white fields, the accent for the focus, blue-grey for "other"
    const paper = L.color.paper, up = (t: number) => tint(paper, t)
    void up
    return { dark: '#FFFFFF', struct: '#FFFFFF', focus: accent, accent, accentSoft: tint(accent, 0.45), peer: '#B4BCC4', rest: '#A7AFB8', rest2: '#717C87', bench: '#8E98A2', fall: tint((L as any).alert ?? '#B4232F', 0.3) }
  }
  return { dark: deepOf(P), struct: amber ? '#2F4A6D' : P, focus, accent, accentSoft: tint(accent, 0.6), peer: amber ? '#8FA0B5' : tint(P, 0.42), rest: '#E3E5E8', rest2: '#CDD1D6', bench: '#A6A9AE',
    fall: tint((L as any).alert ?? '#B4232F', 0.22) }
}
/** Parts of a whole, in order: structure colour, accent, soft accent, then greys (never a rainbow). */
/** Ordered parts (maturity buckets): dark to light, so the order reads in the colour too. */
export const rampColors = (L: Language, n: number) => { const c = chartPalette(L), base = [c.dark, c.focus, c.accent, c.accentSoft, c.rest2]; return Array.from({ length: n }, (_, k) => base[k] ?? tint(c.rest2, 0.4)) }
export const partColors = (L: Language, n: number) => { const c = chartPalette(L), base = [c.dark, c.accent, c.focus, c.accentSoft, c.rest]; return Array.from({ length: n }, (_, k) => base[k] ?? tint(c.dark, Math.min(0.85, 0.3 + 0.1 * k))) }
/** Text on a fill: white on dark fills, ink on light ones. */
export const onFill = (hex: string, L: Language) => { const n = parseInt(hex.slice(1), 16), y = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); return y < 165 ? '#FFFFFF' : (L as any).dark ? L.color.paper : L.color.ink }
const serif = (L: Language) => (/Source Serif 4/.test(L.type.heroSmall.font) ? 'Source Serif 4' : L.type.heroSmall.font)
/** The conclusion written on the chart: a large delta with an arrow from (x0, y0) to (x1, y1) (T39/T41, u11). */
function bigDelta(out: Mark[], L: Language, t: string, x0: number, y0: number, x1: number, y1: number) {
  const c = chartPalette(L), dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len
  out.push(path('frr-delta arrow', [[[x0, y0], [x1, y1]], [[x1 - 9 * ux + 5 * uy, y1 - 9 * uy - 5 * ux], [x1, y1], [x1 - 9 * ux - 5 * uy, y1 - 9 * uy + 5 * ux]]], L.color.ink, 1.5))
  const w = lw(t, K.big, true) + 8, mx = (x0 + x1) / 2, my = (y0 + y1) / 2
  out.push(rect('frr-delta knock', { x: mx - w / 2, y: my - PX(K.big) * 0.62, w, h: PX(K.big) * 1.24 }, L.color.paper))
  out.push(text('frr-label delta', { x: mx - w / 2, y: my - PX(K.big) * 0.62, w, h: PX(K.big) * 1.24 }, t, K.big, c.dark, { align: 'ctr', bold: true, font: serif(L) }))
}

/** Words wrapped into lines no wider than w at pt (greedy; a word longer than w gets its own line). */
function wrapLines(t: string, pt: number, w: number, bold = false): string[] {
  const out: string[] = []; let cur = ''
  for (const word of t.split(/\s+/).filter(Boolean)) { const next = cur ? `${cur} ${word}` : word; if (cur && lw(next, pt, bold) > w) { out.push(cur); cur = word } else cur = next }
  if (cur) out.push(cur)
  return out
}
/** A text written on as many lines as it needs within box.w (one named mark per line: the first keeps the name, the
 *  others add "+k"); returns the height used. Composite text does not wrap by itself. */
function textLines(out: Mark[], name: string, box: { x: number; y: number; w: number }, t: string, pt: number, color: string, o: { bold?: boolean; align?: 'l' | 'ctr' | 'r'; font?: string } = {}): number {
  const lines = wrapLines(t, pt, box.w, !!o.bold), lh = PX(pt) * 1.25
  lines.forEach((ln, k) => out.push(text(k ? `${name} +${k}` : name, { x: box.x, y: box.y + k * lh, w: box.w, h: lh + 2 }, ln, pt, color, o)))
  return lines.length * lh
}
const linesNeeded = (ts: string[], pt: number, w: number, bold = false) => Math.max(1, ...ts.map((t) => wrapLines(t, pt, w, bold).length))

/** Waterfall (T27, V14): levels in the structure colour, rises in the accent, falls in a muted alert tint, thin connectors,
 *  values on the bars at 12 pt, the largest change emphasised; a visible axis break when the steps are small next to the level. */
function waterfall(g: G): Mark[] {
  const { pr, p, W, H, L } = g, out: Mark[] = [], s = pr.series[0]!, kinds = pr.kinds!, n = s.values.length, c = chartPalette(L)
  const levels: [number, number][] = []
  let run = 0
  s.values.forEach((v, i) => { if (kinds[i] === 'total') { run = v ?? run; levels.push([0, v ?? 0]) } else { const a = run; run += v ?? 0; levels.push([a, run]) } })
  const wcol = (v: number) => ((v >= 0) === (g.style.good !== 'fall') ? c.accent : c.fall)
  const keyH = keyRow(out, L, W, [['Level', c.dark], ['Rise', wcol(1)], ['Fall', wcol(-1)]])
  // notes written over groups of columns (a disc with a trend arrow, a bold lead, a rule and a line down to the columns)
  const notes = (g.style.notes ?? []).map((q) => { const ix = pr.categories.map((t) => t.replace(/ change$/, '')), a = ix.findIndex((t, i) => t === q.from && (kinds[i] === 'delta' || !ix.some((u, j) => u === q.from && kinds[j] === 'delta'))), b = ix.findIndex((t, i) => t === q.to && (kinds[i] === 'delta' || !ix.some((u, j) => u === q.to && kinds[j] === 'delta'))); return { ...q, a, b } }).filter((q) => q.a >= 0 && q.b >= q.a).sort((p1, p2) => p1.a - p2.a)
  const noteW = notes.length ? Math.min(250, W / notes.length - 14) : 0, noteOf = (q: (typeof notes)[0]) => wrapLines(`${q.lead} ${q.text ?? ''}`, 11.5, noteW - 46, true).length
  const noteH = notes.length ? Math.max(40, Math.max(...notes.map(noteOf)) * PX(11.5) * 1.25 + 12) : 0
  const y0 = 28 + keyH + (notes.length ? noteH + 14 : 0), y1 = H - 44
  const run2 = levels.flatMap(([a, b], i) => (kinds[i] === 'total' ? [b] : [a, b])), lmin = Math.min(...run2), lmax = Math.max(...run2)
  const broken = lmin > 0 && (lmax - lmin) / lmax < 0.35
  const floor = broken ? Math.max(0, lmin - Math.max((lmax - lmin) * 0.9, lmax * 0.04)) : 0
  const d = domain(broken ? [floor, ...run2] : levels.flat(), !broken, 0.04), sy = scale(broken ? floor : Math.min(0, d[0]), d[1], y1, y0)
  const band = W / n, bw = Math.min(110, band * K.band)
  const deltas = s.values.map((v, i) => (kinds[i] === 'delta' && v != null ? Math.abs(v) : -1)), big = deltas.indexOf(Math.max(...deltas))
  for (let i = 0; i < n; i++) {
    const v = s.values[i], cell = s.cells[i]!, [a, b] = levels[i]!, cx = band * (i + 0.5), total = kinds[i] === 'total'
    const cat = total ? pr.categories[i]! : pr.categories[i]!.replace(/ change$/, '')
    out.push(text(`frr-cat ${i}`, { x: cx - band / 2, y: y1 + 8, w: band, h: 18 }, total && i > 0 && cat === pr.categories[i - 1] ? 'Now' : cat, K.cat, L.color.ink, { align: 'ctr', bold: total, font: L.type.body.font }))
    if (v == null) { out.push(axisText(g, `frr-gap 0 ${i}`, { x: cx - band / 2, y: sy(a) - 18, w: band, h: 14 }, 'n/a', 'ctr')); continue }
    const ya = total && broken ? y1 : sy(a), top = Math.min(ya, sy(b)), h = Math.max(2, Math.abs(ya - sy(b)))
    const fill = total ? c.dark : (v >= 0) === (g.style.good !== 'fall') ? c.accent : c.fall
    out.push(rect(markName(0, i, v), { x: cx - bw / 2, y: top, w: bw, h }, fill, `${cat}: ${fmt(p, v, cell, !total)} ${total ? pr.unit : deltaUnit(pr.unit)}`))
    if (total && broken) out.push(path(`frr-break ${i}`, [[[cx - bw / 2 - 3, y1 - 16], [cx + bw / 2 + 3, y1 - 23]], [[cx - bw / 2 - 3, y1 - 10], [cx + bw / 2 + 3, y1 - 17]]], L.color.paper, 3))
    const t = total ? `${fmt(p, v, cell)}${unitShort(pr.unit)}` : fmt(p, v, cell, true), strong = total || i === big
    const up = total ? b >= 0 : v >= 0
    out.push(text(`frr-label 0 ${i}`, up ? { x: cx - band / 2, y: top - 22, w: band, h: 18 } : { x: cx - band / 2, y: top + h + 4, w: band, h: 18 }, t, K.val, L.color.ink, { align: 'ctr', bold: strong, font: L.type.dataLabel.font }))
    if (i < n - 1) out.push(path(`frr-link ${i}`, [[[cx + bw / 2, sy(b)], [cx + band - bw / 2, sy(b)]]], L.color.muted, 0.75))
  }
  let nx = 0
  notes.forEach((q, ni) => {
    const mid = band * ((q.a + q.b) / 2 + 0.5), left = notes.length - ni - 1, x = Math.max(nx, Math.min(W - noteW * (left + 1) - 14 * left, mid - noteW / 2)), ny = keyH + 6, r0 = 16, col = q.trend === 'up' ? wcol(1) : q.trend === 'down' ? wcol(-1) : '#9AA1A9'
    nx = x + noteW + 14
    out.push(dot(`frr-note disc ${ni}`, x + r0, ny + r0 + 2, r0, col))
    const ax = x + r0, ay = ny + r0 + 2, dy = q.trend === 'up' ? -1 : q.trend === 'down' ? 1 : 0
    out.push(path(`frr-note arrow ${ni}`, dy ? [[[ax, ay - 8 * dy], [ax, ay + 8 * dy]], [[ax - 5, ay + 3 * dy], [ax, ay + 8 * dy], [ax + 5, ay + 3 * dy]]] : [[[ax - 8, ay], [ax + 8, ay]], [[ax + 3, ay - 5], [ax + 8, ay], [ax + 3, ay + 5]]], '#FFFFFF', 1.75))
    const lh = textLines(out, `frr-note lead ${ni}`, { x: x + 42, y: ny, w: noteW - 46 }, q.lead, 11.5, L.color.ink, { bold: true, font: L.type.body.font })
    if (q.text) textLines(out, `frr-note text ${ni}`, { x: x + 42, y: ny + lh, w: noteW - 46 }, q.text, 11.5, L.color.ink, { font: L.type.body.font })
    const ry = keyH + noteH + 4, tops = levels.slice(q.a, q.b + 1).map(([u, v]) => Math.min(sy(Math.max(u, floor)), sy(v))), to = Math.min(...tops) - 26, bx0 = band * q.a + 6, bx1 = band * (q.b + 1) - 6
    out.push(path(`frr-note rule ${ni}`, [[[x, ry], [x + noteW, ry]]], L.color.muted, 0.75))
    const lx = Math.min(x + noteW - 6, Math.max(x + 6, mid))
    if (to > ry + 8) out.push(path(`frr-note line ${ni}`, q.b > q.a ? [[[lx, ry], [lx, to - 6]], [[bx0, to], [bx0, to - 6], [bx1, to - 6], [bx1, to]]] : [[[lx, ry], [mid, to]]], L.color.muted, 0.75))
  })
  out.push(path('frr-baseline', [[[0, broken ? y1 : sy(0)], [W, broken ? y1 : sy(0)]]], L.color.ink, 1))
  out.push(axisText(g, 'frr-unit', { x: 0, y: H - 14, w: W, h: 14 }, `${W < 560 ? '' : 'Levels in ' + pr.unit + '; '}${W < 560 ? 'Changes' : 'changes'} in ${deltaUnit(pr.unit)}${broken ? `; level bars shortened${W < 560 ? ' (axis not from zero)' : ' (axis does not start at zero)'}` : ''}`))
  return out
}

/** Ring polygon from angle a0 to a1 (radians, clockwise from 12 o'clock). */
export function arc(cx: number, cy: number, R: number, r: number, a0: number, a1: number): [number, number][] {
  const k = Math.max(2, Math.ceil(((a1 - a0) / (2 * Math.PI)) * 120)), pt = (rad: number, a: number): [number, number] => [cx + rad * Math.sin(a), cy - rad * Math.cos(a)]
  const outer = Array.from({ length: k + 1 }, (_, j) => pt(R, a0 + ((a1 - a0) * j) / k)), inner = Array.from({ length: k + 1 }, (_, j) => pt(r, a1 - ((a1 - a0) * j) / k))
  return [...outer, ...inner, outer[0]!]
}

/** Donut (T01/T02, V01): with a focus part, that part in the structure colour and the rest a grey remainder, its share as a
 *  large serif figure in the centre (u01); without, structure colour, accent and greys with the total in the centre. A key
 *  beside the ring gives each part's value and share at 12 pt. */
function doughnut(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], s = pr.series[0]!, n = pr.categories.length, c = chartPalette(L)
  const vals = s.values.map((v) => v ?? 0), sum = vals.reduce((a, b) => a + b, 0)
  const fi = style.emphasis ? s.cells.findIndex((x) => !!x && 'dataset' in x && x.dataset === style.emphasis) : -1
  const share = (v: number) => (sum > 0 ? (100 * v) / sum : 0), pct = (v: number) => `${Math.round(share(v))}%`
  const colors = fi >= 0 ? vals.map((_, i) => (i === fi ? c.dark : i % 2 ? c.rest2 : c.rest)) : partColors(L, n)
  const D = Math.min(H - 8, W * 0.5), R = D / 2, r = R * 0.56, cx = R + 2, cy = H / 2
  let a = 0
  vals.forEach((v, i) => {
    if (s.values[i] == null || v <= 0) return
    const a1 = a + (2 * Math.PI * v) / sum
    const seg = path(markName(0, i, s.values[i]!), [arc(cx, cy, R, r, a, a1)], L.color.paper, 2, false, `${pr.categories[i]}: ${fmt(p, s.values[i]!, s.cells[i]!)}${unitShort(pr.unit)} (${pct(v)})`)
    out.push({ ...seg, fill: colors[i]!, closed: true } as Mark)
    a = a1
  })
  const fig = fi >= 0 ? pct(vals[fi]!) : `${fmt(p, sum, s.cells.find(Boolean) ?? null)}${unitShort(pr.unit)}`
  const fpt = Math.min(44, (r * 1.5 * 72) / 96 / Math.max(2, fig.length * 0.56))
  out.push(text('frr-label centre', { x: cx - r, y: cy - PX(fpt) * 0.72, w: 2 * r, h: PX(fpt) * 1.2 }, fig, fpt, c.focus, { align: 'ctr', font: serif(L), bold: true }))
  const sub = fi >= 0 ? pr.categories[fi]! : 'total'
  out.push(text('frr-label centre note', { x: cx - r * 0.86, y: cy + PX(fpt) * 0.5, w: r * 1.72, h: 30 }, sub, K.small, L.color.ink, { align: 'ctr', font: L.type.caption.font }))
  const kx = cx + R + 30, kw = W - kx, rowH = Math.min(46, (H - 8) / n), ky = cy - (rowH * n) / 2
  const valW = Math.max(...vals.map((v, i) => lw(`${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`, K.val, true))) + 10, shW = lw('100%', K.val, true) + 8
  pr.categories.forEach((cat, i) => {
    const y = ky + rowH * (i + 0.5), isF = i === fi
    out.push(rect(`frr-key ${i}`, { x: kx, y: y - 6, w: 12, h: 12 }, colors[i]!))
    out.push(text(`frr-cat ${i}`, { x: kx + 20, y: y - 9, w: Math.max(40, kw - 20 - valW - shW), h: 18 }, cat, K.cat, L.color.ink, { bold: isF, font: L.type.body.font }))
    const t = s.values[i] == null ? 'n/a' : `${fmt(p, s.values[i]!, s.cells[i]!)}${unitShort(pr.unit)}`
    out.push(text(`frr-label 0 ${i}`, { x: W - valW - shW, y: y - 9, w: valW, h: 18 }, t, K.val, L.color.ink, { align: 'r', bold: isF, font: L.type.dataLabel.font }))
    out.push(text(`frr-label share ${i}`, { x: W - shW, y: y - 9, w: shW, h: 18 }, s.values[i] == null ? '' : pct(vals[i]!), K.val, L.color.muted, { align: 'r', font: L.type.dataLabel.font }))
    if (i < n - 1) out.push(path(`frr-rule ${i}`, [[[kx, ky + rowH * (i + 1)], [W, ky + rowH * (i + 1)]]], L.color.hair, 0.75))
  })
  return out
}

/** Stacked or 100% stacked columns (T06, V04) and bars (T05; u02, u11): solid parts in structure colour, accent and greys
 *  (or the focus part in the accent against greys), values inside the parts in white or ink, totals at the ends, part names
 *  beside the last column or as a key above the bars; `annotate: change` writes the change in the total as a large delta
 *  with an arrow (u11). */
function stackedChart(g: G): Mark[] {
  const { pr, p, W, H, L, spec, style } = g, out: Mark[] = [], n = pr.categories.length, m = pr.series.length, c = chartPalette(L)
  const pctMode = spec.subtype === 'percent', horiz = spec.family === 'bar', vp = K.small + 0.5
  const fi = style.emphasis ? pr.series.findIndex((s) => s.dataset === style.emphasis) : -1
  const colors = fi >= 0 ? pr.series.map((_, k) => (k === fi ? c.accent : k % 2 ? c.rest2 : c.rest)) : spec.view.transform === 'buckets' ? rampColors(L, m) : partColors(L, m)
  const tot = pr.categories.map((_, i) => pr.series.reduce((a, s) => a + Math.max(0, s.values[i] ?? 0), 0))
  const neg = pr.categories.map((_, i) => pr.series.reduce((a, s) => a + Math.min(0, s.values[i] ?? 0), 0))
  const valueOf = (v: number, i: number) => (pctMode ? (tot[i]! - neg[i]! > 0 ? (100 * v) / (tot[i]! - neg[i]!) : 0) : v)
  const label = (si: number, i: number) => { const v = pr.series[si]!.values[i]!; return pctMode ? `${Math.round(valueOf(Math.abs(v), i))}%` : fmt(p, v, pr.series[si]!.cells[i]!) }
  const lo = pctMode ? Math.min(0, ...neg.map((x, i) => valueOf(x, i))) : Math.min(0, ...neg), hi = pctMode ? 100 : Math.max(...tot)
  const missing: string[] = []
  const ents = new Set(pr.series.map((s) => (s.dataset ? p.datasets[s.dataset]?.entity : s.name)))
  const nameOf = (s: Projected['series'][0]) => {
    const d = s.dataset ? p.datasets[s.dataset] : undefined, b = (d as any)?.measure?.bucket?.label as string | undefined
    return b ? b.charAt(0).toUpperCase() + b.slice(1) : ents.size === 1 && d?.title?.includes(' · ') ? d.title.split(' · ').slice(1).join(' · ') : s.name
  }
  if (!horiz) {
    const delta = style.annotate === 'change' && !pctMode && n >= 2
    const nameW = Math.min(W * 0.34, Math.max(...pr.series.map((s) => lw(nameOf(s), vp, true))) + 18 + ((style as any).trends ? 26 : 0))
    const catL = linesNeeded(pr.categories, K.cat, (W - nameW) / n - 6)
    const x0 = 0, x1 = W - nameW, y0 = pctMode ? 8 : delta ? 30 + PX(K.big) * 1.3 : 28, y1 = H - 12 - catL * PX(K.cat) * 1.25, band = (x1 - x0) / n, bw = Math.min(96, band * K.band)
    const sy = scale(lo, hi, y1, y0)
    const mids: number[] = new Array(m).fill(NaN), tops: number[] = [], segMid: number[][] = []
    pr.categories.forEach((cat, i) => {
      const cx = x0 + band * (i + 0.5); let up = 0, down = 0
      textLines(out, `frr-cat ${i}`, { x: cx - band / 2 + 3, y: y1 + 6, w: band - 6 }, cat, K.cat, L.color.ink, { align: 'ctr', font: L.type.body.font })
      pr.series.forEach((s, si) => {
        const v = s.values[i]; if (v == null) { missing.push(`${s.name} ${cat}`); return }
        const vv = valueOf(v, i), a = v >= 0 ? up : down, b = a + vv; if (v >= 0) up = b; else down = b
        const top = Math.min(sy(a), sy(b)), h = Math.abs(sy(a) - sy(b))
        out.push(rect(markName(si, i, v), { x: cx - bw / 2, y: top, w: bw, h: Math.max(0.5, h) }, colors[si]!, `${s.name}, ${cat}: ${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`))
        if (h >= PX(vp) + 5 && bw >= lw(label(si, i), vp) + 6) out.push(text(`frr-label ${si} ${i}`, { x: cx - bw / 2, y: top + h / 2 - 9, w: bw, h: 18 }, label(si, i), vp, onFill(colors[si]!, L), { align: 'ctr', font: L.type.dataLabel.font }))
        if (i === n - 1) mids[si] = top + h / 2
        ;(segMid[i] ??= [])[si] = top + h / 2
      })
      tops.push(sy(up))
      if (!pctMode) out.push(text(`frr-label total ${i}`, { x: cx - band / 2, y: sy(up) - 22, w: band, h: 18 }, fmt(p, tot[i]! + neg[i]!, pr.series[0]!.cells[i] ?? null), K.val, L.color.ink, { align: 'ctr', bold: true, font: L.type.dataLabel.font }))
    })
    if (delta) {
      const a = tot[0]! + neg[0]!, b = tot[n - 1]! + neg[n - 1]!, t = `${fmt(p, b - a, pr.series[0]!.cells[n - 1] ?? null, true)} ${deltaUnit(pr.unit)}`
      bigDelta(out, L, t, x0 + band * 0.5, Math.min(...tops) - 34, x0 + band * (n - 0.5), Math.min(...tops) - 34 - (b >= a ? 10 : -10))
    }
    out.push(path('frr-baseline', [[[x0, sy(0)], [x1, sy(0)]]], L.color.ink, 1))
    const ys = spread(mids.map((y) => (Number.isNaN(y) ? -1e6 : y)), PX(vp) * 1.35, y0, y1), lx = x1 - band / 2 + bw / 2 + 12
    // trend arrows (mobility survey page, D3): beside every part of every column that has an earlier column of the same
    // entity ("Spain, 2025" after "Spain, 2020"), a plain arrow saying which way that part moved; neutral grey-ink unless
    // `good` says which way is better; a key over the chart names the comparison
    const tr = !!(style as any).trends && n >= 2, pre = (q: string) => q.split(', ')[0]!, aw = 20
    if (tr) {
      let any = false
      pr.categories.forEach((cat, i) => {
        const j0 = pr.categories.findIndex((q) => pre(q) === pre(cat)); if (j0 < 0 || j0 >= i) return
        const ax = x0 + band * (i + 0.5) + bw / 2 + 6
        pr.series.forEach((s, si) => {
          const v0 = s.values[j0], v1 = s.values[i], y = segMid[i]?.[si]; if (v0 == null || v1 == null || y == null) return
          const dd = valueOf(v1, i) - valueOf(v0, j0), dir = Math.abs(dd) < 0.5 ? 0 : dd > 0 ? 1 : -1, good = style.good && dir ? ((dir > 0) === (style.good === 'rise') ? 1 : -1) : 0
          const col = good > 0 ? '#2E8B57' : good < 0 ? '#C8102E' : dir === 0 ? '#8A929C' : c.dark, q = 7
          const pts: [number, number][][] = dir === 0 ? [[[ax, y], [ax + aw - 4, y]], [[ax + aw - 10, y - 5], [ax + aw - 4, y], [ax + aw - 10, y + 5]]] : [[[ax + aw / 2 - 3, y + dir * q], [ax + aw / 2 - 3, y - dir * q]], [[ax + aw / 2 - 8, y - dir * (q - 5)], [ax + aw / 2 - 3, y - dir * q], [ax + aw / 2 + 2, y - dir * (q - 5)]]]
          out.push({ ...path(`frr-trend ${si} ${i}`, pts, col, 2), descr: `${nameOf(s)}, ${cat}: ${dir > 0 ? 'up' : dir < 0 ? 'down' : 'flat'}` } as Mark); any = true
        })
      })
      if (any) { const since = pr.categories[0]!.split(', ')[1] ?? pr.categories[0]!, t = `Change since ${since}`; out.push(path('frr-trend key', [[[W - lw(t, vp) - 26, 10], [W - lw(t, vp) - 26, 0]], [[W - lw(t, vp) - 30, 4], [W - lw(t, vp) - 26, 0], [W - lw(t, vp) - 22, 4]]], c.dark, 1.5), text('frr-trend key text', { x: W - lw(t, vp) - 16, y: -3, w: lw(t, vp) + 16, h: 16 }, t, vp, L.color.ink, { font: L.type.dataLabel.font })) }
    }
    const lx2 = lx + (tr ? aw + 4 : 0)
    pr.series.forEach((s, si) => { if (!Number.isNaN(mids[si]!)) out.push(text(`frr-series ${si}`, { x: lx2, y: ys[si]! - 9, w: W - lx2, h: 18 }, nameOf(s), vp, L.color.ink, { bold: si === fi, font: L.type.dataLabel.font })) })
  } else {
    const keyH = keyRow(out, L, W, pr.series.map((q, si) => { const t0 = nameOf(q); return [t0.charAt(0).toUpperCase() + t0.slice(1), colors[si]!] as [string, string] }))
    const flagW = style.flags ? 30 : 0, nameW = Math.max(...pr.categories.map((cat) => lw(cat, K.cat))) + 18 + flagW
    const totW = pctMode ? 6 : Math.max(...tot.map((t, i) => lw(fmt(p, t + neg[i]!, null), K.val, true))) + 14
    const top = keyH + 8, rowH = (H - top - 4) / n, barH = rowH * K.barBand, x0 = nameW, x1 = W - totW, sx = scale(lo, hi, x0, x1)
    pr.categories.forEach((cat, i) => {
      const yc = top + rowH * (i + 0.5); let right = 0, left = 0
      const fl = style.flags ? flag(out, p, cat, 0, yc - 7, 21, 14) : false
      out.push(text(`frr-cat ${i}`, { x: fl ? flagW : 0, y: yc - 9, w: nameW - 12 - (fl ? flagW : 0), h: 18 }, cat, K.cat, L.color.ink, { align: 'l', font: L.type.body.font }))
      pr.series.forEach((s, si) => {
        const v = s.values[i]; if (v == null) { missing.push(`${s.name} ${cat}`); return }
        const vv = valueOf(v, i), a = v >= 0 ? right : left, b = a + vv; if (v >= 0) right = b; else left = b
        const xa = Math.min(sx(a), sx(b)), w = Math.abs(sx(a) - sx(b))
        out.push({ ...rect(markName(si, i, v), { x: xa, y: yc - barH / 2, w: Math.max(0.5, w), h: barH }, colors[si]!, `${s.name}, ${cat}: ${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`), stroke: L.color.paper, strokeW: 1 } as Mark)
        if (w >= lw(label(si, i), vp) + 8 && barH >= PX(vp) + 2) out.push(text(`frr-label ${si} ${i}`, { x: xa, y: yc - 9, w, h: 18 }, label(si, i), vp, onFill(colors[si]!, L), { align: 'ctr', font: L.type.dataLabel.font }))
      })
      if (!pctMode) out.push(text(`frr-label total ${i}`, { x: sx(right) + 8, y: yc - 9, w: totW, h: 18 }, fmt(p, tot[i]! + neg[i]!, null), K.val, L.color.ink, { bold: true, font: L.type.dataLabel.font }))
    })
    out.push(path('frr-zero', [[[sx(0), top - 2], [sx(0), H - 4]]], L.color.ink, 1))
  }
  if (missing.length) out.push(axisText(g, 'frr-gap note', { x: 0, y: H - 12, w: W, h: 12 }, `No value: ${missing.join(', ')}`))
  return out
}

const focusEntity = (g: G) => (g.style.emphasis ? g.p.datasets[g.style.emphasis]?.entity : undefined)

/** Slope (T13 variant, V06): the focus line heavy in the accent, peers solid in a quieter tone of the structure colour (or,
 *  with `signs`, rises and falls told apart); names and values at both ends at 12 pt, pushed apart; the focus change written
 *  after its name (annotate: change); flags. */
function slopeChart(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]], c = chartPalette(L)
  const fe = focusEntity(g)
  let lp = K.val, flags = !!style.flags
  const lt = (i: number) => (A.values[i] == null ? '' : `${pr.categories[i]}  ${fmt(p, A.values[i]!, A.cells[i]!)}`)
  const chg = (i: number) => (style.annotate === 'change' && pr.categories[i] === fe && A.values[i] != null && B.values[i] != null ? `  ${fmt(p, B.values[i]! - A.values[i]!, B.cells[i]!, true)} ${deltaUnit(pr.unit)}` : '')
  const rt = (i: number) => (B.values[i] == null ? '' : `${fmt(p, B.values[i]!, B.cells[i]!)}  ${pr.categories[i]}${chg(i)}`)
  const widths = () => [Math.max(...pr.categories.map((_, i) => lw(lt(i), lp, pr.categories[i] === fe))) + 34 + (flags ? 38 : 0), Math.max(...pr.categories.map((_, i) => lw(rt(i), lp, pr.categories[i] === fe))) + 14 + (flags ? 28 : 0)] as [number, number]
  let [lW, rW] = widths()
  // a narrow module gives up flags, then size, before names leave the box
  if (lW + rW > W - 120 && flags) { flags = false; [lW, rW] = widths() }
  if (lW + rW > W - 120) { lp = K.small; [lW, rW] = widths() }
  const xL = Math.max(Math.min(W * 0.42, lW + 8), Math.min(lW, W * 0.6)), xR = Math.max(xL + 60, W - rW - 8), y0 = 34, y1 = H - 14
  const d = domain([...A.values, ...B.values], false, 0.04), sy = scale(d[0], d[1], y1, y0)
  out.push(text('frr-period 0', { x: xL - 80, y: 0, w: 160, h: 20 }, sayPeriod(A.name), K.cat, L.color.ink, { bold: true, align: 'ctr', font: L.type.body.font }))
  out.push(text('frr-period 1', { x: xR - 80, y: 0, w: 160, h: 20 }, sayPeriod(B.name), K.cat, L.color.ink, { bold: true, align: 'ctr', font: L.type.body.font }))
  out.push(path('frr-axis 0', [[[xL, y0 - 8], [xL, y1]]], L.color.ink, 1), path('frr-axis 1', [[[xR, y0 - 8], [xR, y1]]], L.color.ink, 1))
  const colOf = (i: number) => (pr.categories[i] === fe ? c.accent : style.signs && A.values[i] != null && B.values[i] != null ? (B.values[i]! >= A.values[i]! ? c.dark : c.fall) : fe ? c.peer : c.dark)
  const gap = PX(lp) * 1.32, ly = spread(A.values.map((v) => (v == null ? -1e6 : sy(v))), gap, y0, y1), ry = spread(B.values.map((v) => (v == null ? -1e6 : sy(v))), gap, y0, y1)
  const order = pr.categories.map((_, i) => i).sort((a, b) => (pr.categories[a] === fe ? 1 : 0) - (pr.categories[b] === fe ? 1 : 0))
  for (const i of order) {
    const a = A.values[i], b = B.values[i], isF = pr.categories[i] === fe, col = colOf(i)
    if (a != null && b != null) out.push(path(`frr-link ${i}`, [[[xL, sy(a)], [xR, sy(b)]]], col, isF ? 4.5 : 2.5))
    if (a != null) out.push(dot(markName(0, i, a), xL, sy(a), isF ? 6.5 : 4.5, col, `${pr.categories[i]}, ${A.name}: ${fmt(p, a, A.cells[i]!)}${unitShort(pr.unit)}`))
    if (b != null) out.push(dot(markName(1, i, b), xR, sy(b), isF ? 6.5 : 4.5, col, `${pr.categories[i]}, ${B.name}: ${fmt(p, b, B.cells[i]!)}${unitShort(pr.unit)}`))
    const tc = isF ? c.dark : L.color.ink
    if (a != null) {
      const tw0 = lw(lt(i), lp, isF), tx = xL - 26 - tw0
      out.push(text(`frr-label 0 ${i}`, { x: tx, y: ly[i]! - 9, w: tw0, h: 18 }, lt(i), lp, tc, { align: 'r', bold: isF, font: L.type.dataLabel.font }))
      if (flags) flag(out, p, pr.categories[i]!, tx - 36, ly[i]! - 7, 21, 14)
      if (Math.abs(ly[i]! - sy(a)) > 5) out.push(path(`frr-leader 0 ${i}`, [[[xL - 22, ly[i]!], [xL - 7, sy(a)]]], L.color.muted, 0.75)) // a label pushed off its dot
    }
    if (b != null) {
      const fl = flags ? flag(out, p, pr.categories[i]!, xR + 12, ry[i]! - 7, 21, 14) : false
      out.push(text(`frr-label 1 ${i}`, { x: xR + 12 + (fl ? 28 : 0), y: ry[i]! - 9, w: lw(rt(i), lp, isF), h: 18 }, rt(i), lp, tc, { bold: isF, font: L.type.dataLabel.font }))
    }
  }
  const gaps = [0, 1].flatMap((si) => pr.categories.filter((_, i) => pr.series[si]!.values[i] == null).map((e) => `${e} (${pr.series[si]!.name})`))
  if (gaps.length) out.push(axisText(g, 'frr-gap note', { x: 0, y: H - 12, w: W, h: 12 }, `No value: ${gaps.join(', ')}`))
  return out
}

/** Dot plot or lollipop (V05 alternatives to bars; u09): solid dots in the structure colour, the focus entity larger in the
 *  accent on a tinted row, 12 pt names and values, flags optional, and a dashed benchmark line labelled with its entity when
 *  `reference` names a dataset among the rows (T44). */
function dotChart(g: G, stem: boolean): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], s = pr.series[0]!, n = pr.categories.length, fe = focusEntity(g), c = chartPalette(L)
  const flagW = style.flags ? 30 : 0
  const nameW = flagW + Math.max(...pr.categories.map((cat) => lw(cat, K.cat, cat === fe))) + 18
  const vals = s.values.map((v, i) => (v == null ? 'n/a' : `${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`)), valW = Math.max(...vals.map((v) => lw(v, K.val, true))) + 14
  const refEnt = style.reference ? p.datasets[style.reference]?.entity : undefined, ri = refEnt ? pr.categories.indexOf(refEnt) : -1
  const top = ri >= 0 ? 26 : 4, bot = H - 4, rowH = (bot - top) / n, neg = s.values.some((v) => v != null && v < 0)
  const x0 = nameW + (neg ? valW : 10), x1 = W - valW
  const d = domain(s.values, stem, 0.04), sx = scale(d[0], d[1], x0, x1), z = sx(Math.max(d[0], Math.min(0, d[1])))
  if (ri >= 0 && s.values[ri] != null) {
    const xr = sx(s.values[ri]!), t = `${refEnt} ${vals[ri]}`, w = lw(t, K.small, true)
    out.push(path('frr-reference', [[[xr, top - 6], [xr, bot]]], L.color.ink, 1, true))
    out.push(text('frr-reference label', { x: Math.min(W - w, Math.max(x0, xr - w / 2)), y: 2, w, h: 16 }, t, K.small, L.color.ink, { bold: true, font: L.type.caption.font, align: 'ctr' }))
  }
  pr.categories.forEach((cat, i) => {
    const v = s.values[i], yc = top + rowH * (i + 0.5), isF = cat === fe, r = Math.min(isF ? 9 : 7, rowH / 2.8)
    if (isF) out.push(rect('frr-band focus', { x: 0, y: top + rowH * i + 1, w: W, h: rowH - 2 }, L.color.surface))
    const fl = style.flags ? flag(out, p, cat, 0, yc - 7, 21, 14) : false
    out.push(text(`frr-cat ${i}`, { x: fl ? flagW : 0, y: yc - 9, w: nameW - 14 - (fl ? flagW : 0), h: 18 }, cat, K.cat, L.color.ink, { align: fl ? 'l' : 'r', bold: isF, font: L.type.body.font }))
    if (!stem) out.push(path(`frr-guide ${i}`, [[[x0, yc], [x1, yc]]], L.color.hair, 1))
    if (v == null) { out.push(axisText(g, `frr-gap ${i}`, { x: x0, y: yc - 7, w: 80, h: 14 }, 'no value')); return }
    const x = sx(v), col = isF ? c.accent : i === ri ? L.color.muted : c.dark
    if (stem) out.push(path(`frr-stem ${i}`, [[[z, yc], [x, yc]]], col, isF ? 3.5 : 2.5))
    out.push(dot(markName(0, i, v), x, yc, r, col, `${cat}: ${vals[i]}`))
    const t = vals[i]!, w = lw(t, K.val, isF) + 2, left = v < 0 && stem
    out.push(text(`frr-label 0 ${i}`, left ? { x: x - r - 7 - w, y: yc - 9, w, h: 18 } : { x: x + r + 7, y: yc - 9, w, h: 18 }, t, K.val, L.color.ink, { align: left ? 'r' : 'l', bold: isF, font: L.type.dataLabel.font }))
  })
  if (stem || neg) out.push(path('frr-zero', [[[z, top - 2], [z, bot]]], L.color.ink, 1))
  return out
}

/** Range (T42, V16): each entity's lowest-to-highest band in a soft accent and its latest value as a solid dot, sorted by it;
 *  the latest value in 12 pt in its own column at the right, extremes at the band ends unless the dot sits on one, a key in words. */
function rangeChart(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], [Lo, Hi, E] = pr.series as [Projected['series'][0], Projected['series'][0], Projected['series'][0]], c = chartPalette(L)
  const fe = focusEntity(g), n = pr.categories.length, cp = K.small, flagW = style.flags ? 30 : 0
  const order = pr.categories.map((_, i) => i).sort((a, b) => (E.values[b] ?? -Infinity) - (E.values[a] ?? -Infinity))
  const nameW = flagW + Math.max(...pr.categories.map((cat) => lw(cat, K.cat, cat === fe))) + 18
  const ext = (i: number, si: 0 | 1) => { const S = si ? Hi : Lo, v = S.values[i]; return v == null ? '' : fmt(p, v, S.cells[i]!) }
  const loW = Math.max(...pr.categories.map((_, i) => lw(ext(i, 0), cp))) + 10, hiW = Math.max(...pr.categories.map((_, i) => lw(ext(i, 1), cp))) + 10
  // the latest value gets its own column at the right (labels above the dots collided with the row above)
  const latest = (i: number) => (E.values[i] == null ? '' : `${fmt(p, E.values[i]!, E.cells[i]!)}${unitShort(pr.unit)}`)
  const colW = Math.max(lw(E.name, K.val, true), ...pr.categories.map((_, i) => lw(latest(i), K.val, true))) + 18
  const top = 30, bot = H - 2, rowH = (bot - top) / n, x0 = nameW + loW, x1 = W - colW - hiW
  const d = domain([...Lo.values, ...Hi.values], false, 0.02), sx = scale(d[0], d[1], x0, x1)
  const keyT = `lowest to highest, ${pr.periods![0]}–${pr.periods![1]}`
  out.push(rect('frr-key band', { x: 0, y: 6, w: 26, h: 10 }, c.accentSoft), text('frr-key band text', { x: 32, y: 2, w: lw(keyT, K.key) + 6, h: 18 }, keyT, K.key, L.color.ink, { font: L.type.caption.font }))
  const kx = 32 + lw(keyT, K.key) + 26
  out.push(dot('frr-key dot', kx + 6, 11, 6, c.dark), text('frr-key dot text', { x: kx + 17, y: 2, w: 140, h: 18 }, E.name, K.key, L.color.ink, { font: L.type.caption.font }))
  out.push(text('frr-column head', { x: W - colW, y: 2, w: colW, h: 18 }, E.name, K.val, L.color.ink, { align: 'r', bold: true, font: L.type.dataLabel.font }))
  order.forEach((i, row) => {
    const cat = pr.categories[i]!, yc = top + rowH * (row + 0.5), isF = cat === fe, lo = Lo.values[i], hi = Hi.values[i], e = E.values[i]
    if (isF) out.push(rect('frr-band focus', { x: 0, y: top + rowH * row + 1, w: W, h: rowH - 2 }, L.color.surface))
    const fl = style.flags ? flag(out, p, cat, 0, yc - 7, 21, 14) : false
    out.push(text(`frr-cat ${i}`, { x: fl ? flagW : 0, y: yc - 9, w: nameW - 14 - (fl ? flagW : 0), h: 18 }, cat, K.cat, L.color.ink, { align: fl ? 'l' : 'r', bold: isF, font: L.type.body.font }))
    if (lo == null || hi == null) { out.push(axisText(g, `frr-gap 0 ${i}`, { x: x0, y: yc - 7, w: 80, h: 14 }, 'no value')); return }
    const h = Math.min(14, rowH * 0.4)
    out.push(rect(`frr-band ${i}`, { x: sx(lo), y: yc - h / 2, w: Math.max(3, sx(hi) - sx(lo)), h }, isF ? tint(c.accent, 0.3) : c.accentSoft))
    out.push(rect(markName(0, i, lo), { x: sx(lo) - 1, y: yc - h / 2, w: 2, h }, c.dark, `${cat} lowest: ${ext(i, 0)}`))
    out.push(rect(markName(1, i, hi), { x: sx(hi) - 1, y: yc - h / 2, w: 2, h }, c.dark, `${cat} highest: ${ext(i, 1)}`))
    const near = (x: number) => e != null && Math.abs(sx(e) - x) < 16
    if (!near(sx(lo))) out.push(text(`frr-label 0 ${i}`, { x: sx(lo) - 7 - lw(ext(i, 0), cp), y: yc - 8, w: lw(ext(i, 0), cp), h: 16 }, ext(i, 0), cp, L.color.muted, { align: 'r', font: L.type.caption.font }))
    if (!near(sx(hi))) out.push(text(`frr-label 1 ${i}`, { x: sx(hi) + 7, y: yc - 8, w: lw(ext(i, 1), cp), h: 16 }, ext(i, 1), cp, L.color.muted, { font: L.type.caption.font }))
    if (e != null) {
      const x = sx(e), t = latest(i)
      out.push(dot(markName(2, i, e), x, yc, isF ? 9 : 7.5, isF ? c.accent : c.dark, `${cat}, ${E.name}: ${t}`))
      out.push(text(`frr-label 2 ${i}`, { x: W - colW, y: yc - 9, w: colW, h: 18 }, t, K.val, L.color.ink, { align: 'r', bold: isF, font: L.type.dataLabel.font }))
    }
  })
  return out
}

/** Rating timeline (T21): each agency's rating as a heavy step line on the notch scale (structure colour, accent, soft accent),
 *  each action a dot with its rating and outlook, agencies named at the line ends at 12 pt, lines on a shared notch drawn
 *  apart, years named in the middle of their span; dates to the day or the month. */
function ratingChart(g: G): Mark[] {
  const { pr, W, H, L } = g, out: Mark[] = [], pts = pr.ratings!, cp = K.small + 0.5, c = chartPalette(L)
  const notches = pts.map((x) => x.notch), lo = Math.max(0, Math.min(...notches) - 1), hi = Math.min(NOTCHES.length - 1, Math.max(...notches) + 1)
  const agencies = [...new Set(pts.map((x) => x.agency))]
  const last = (ag: string) => pts.filter((x) => x.agency === ag).at(-1)!
  const endT = (ag: string) => { const x = last(ag); return `${ag}  ${x.rating}${x.outlook ? ` ${x.outlook}` : ''}` }
  const endW = Math.min(W * 0.32, Math.max(...agencies.map((a) => lw(endT(a), K.val, true))) + 18)
  const x0 = 52, x1 = W - endW, y0 = 22, y1 = H - 44
  const t = (d: string) => Date.parse(`${/^\d{4}$/.test(d) ? `${d}-07-01` : /^\d{4}-\d{2}$/.test(d) ? `${d}-15` : d}T00:00:00Z`) / 86400000 // month or year precision: the middle of it
  let t0 = Math.min(...pts.map((x) => t(x.date))), t1 = Math.max(...pts.map((x) => t(x.date)))
  t0 -= Math.max(60, (t1 - t0) * 0.06); t1 += Math.max(60, (t1 - t0) * 0.04)
  const sx = scale(t0, t1, x0, x1), sy = (nn: number) => y0 + ((nn - lo) / (hi - lo || 1)) * (y1 - y0)
  for (let nn = lo; nn <= hi; nn++) {
    out.push(path(`frr-grid n${nn}`, [[[x0, sy(nn)], [x1, sy(nn)]]], L.color.hair, 0.75))
    out.push(text(`frr-tick n${nn}`, { x: 0, y: sy(nn) - 9, w: x0 - 12, h: 18 }, NOTCHES[nn]!, K.small, L.color.ink, { align: 'r', font: L.type.axis.font }))
  }
  for (let y = new Date(t0 * 86400000).getUTCFullYear(); y <= new Date(t1 * 86400000).getUTCFullYear(); y++) {
    const a = Math.max(x0, sx(t(`${y}-01-01`))), b = Math.min(x1, sx(t(`${y + 1}-01-01`)))
    if (a > x0) out.push(path(`frr-year ${y}`, [[[a, y0 - 8], [a, y1]]], L.color.muted, 0.75, true))
    if (b - a >= (sx(t('2001-01-01')) - sx(t('2000-01-01'))) / 4) out.push(text(`frr-year ${y} text`, { x: (a + b) / 2 - 30, y: y1 + 8, w: 60, h: 18 }, String(y), K.cat, L.color.ink, { align: 'ctr', bold: true, font: L.type.body.font }))
  }
  out.push(path('frr-baseline', [[[x0, y1], [x1, y1]]], L.color.ink, 1))
  const cols = [c.dark, c.accent, c.accentSoft, c.rest]
  const off = (k: number) => (agencies.length > 1 ? (k - (agencies.length - 1) / 2) * 5 : 0)
  const ends: number[] = []
  agencies.forEach((ag, k) => {
    const col = cols[k % cols.length]!, mine = pts.filter((x) => x.agency === ag), line: [number, number][] = []
    mine.forEach((x, i) => { const X = sx(t(x.date)), Y = sy(x.notch) + off(k); if (i) line.push([X, line[line.length - 1]![1]]); line.push([X, Y]) })
    line.push([x1, line[line.length - 1]![1]])
    out.push(path(`frr-line ${k}`, [line], col, 4))
    mine.forEach((x, j) => {
      const X = sx(t(x.date)), Y = sy(x.notch) + off(k), lab = `${x.rating}${x.outlook ? ` ${x.outlook}` : ''}`, w = lw(lab, cp, true)
      const prev = j ? mine[j - 1]!.notch : x.notch, up = x.notch < prev ? true : x.notch > prev ? false : k % 2 === 0
      out.push(dot(`frr-rating ${x.evidence} ${x.notch}`, X, Y, 7, col, `${ag}, ${x.date}: ${x.action} ${lab}`))
      out.push(text(`frr-label ${x.evidence}`, { x: Math.max(0, X - w / 2), y: up ? Y - 26 : Y + 10, w, h: 16 }, lab, cp, L.color.ink, { align: 'ctr', bold: true, font: L.type.caption.font }))
    })
    ends.push(sy(last(ag).notch) + off(k))
  })
  const ys = spread(ends, PX(K.val) * 1.45, y0, y1)
  agencies.forEach((ag, k) => out.push(text(`frr-series ${k}`, { x: x1 + 12, y: ys[k]! - 9, w: endW - 12, h: 18 }, endT(ag), K.val, L.color.ink, { bold: k === 0, font: L.type.dataLabel.font })))
  const undated = pr.undated?.length ? ` ${pr.undated.length} undated action${pr.undated.length === 1 ? '' : 's'} not placed.` : ''
  out.push(axisText(g, 'frr-note', { x: 0, y: H - 16, w: W, h: 14 }, `Long-term rating notches (ordinal); each point is an agency action with its release as evidence.${undated}`))
  return out
}

/** Grouped columns (T15, V05/V07; u04): one cluster per category, one solid column per series (structure colour, accent,
 *  soft accent, greys; or a single series in the structure colour with the focus entity in the accent), values above at
 *  12 pt, a key in words; with two series and `annotate: change`, a row of pills under the clusters gives each change. */
function groupedChart(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], n = pr.categories.length, m = pr.series.length, c = chartPalette(L)
  const fe = focusEntity(g), pills = style.annotate === 'change' && m === 2 && pr.periods?.length === 2 // only when the two series are two periods of the same entities
  // one series: light grey with the focus in the electric focus colour (u06), or all deep without a focus
  const colors = m === 1 ? pr.categories.map((cat) => (cat === fe ? c.focus : fe ? c.rest : c.dark)) : partColors(L, m)
  const colorOf = (si: number, i: number) => (m === 1 ? colors[i]! : colors[si]!)
  const band0 = W / n, catPt = linesNeeded(pr.categories, K.cat, band0 - 6) > 2 ? K.small : K.cat, catL = linesNeeded(pr.categories, catPt, band0 - 6)
  const keyH = m > 1 ? 24 : 0, pillH = pills ? 40 : 0, y0 = keyH + 24, y1 = H - 12 - catL * PX(catPt) * 1.25 - pillH
  if (m > 1) {
    let kx = W
    for (let si = m - 1; si >= 0; si--) { const t = pr.series[si]!.name, w = lw(t, K.key) + 6; kx -= w; out.push(text(`frr-series ${si}`, { x: kx, y: 0, w, h: 18 }, t, K.key, L.color.ink, { font: L.type.dataLabel.font })); kx -= 18; out.push(rect(`frr-key ${si}`, { x: kx, y: 3, w: 12, h: 12 }, colors[si]!)); kx -= 14 }
  }
  const vals = pr.series.flatMap((s) => s.values), d = domain(vals, true, 0.02), sy = scale(Math.min(0, d[0]), Math.max(0, d[1]), y1, y0), z = sy(0)
  const band = W / n, inner = band * 0.78, cw = Math.min(84, inner / m)
  pr.categories.forEach((cat, i) => {
    const cx = band * (i + 0.5), gx = cx - (cw * m) / 2
    textLines(out, `frr-cat ${i}`, { x: cx - band / 2 + 3, y: y1 + 6, w: band - 6 }, cat, catPt, L.color.ink, { align: 'ctr', bold: m === 1 && cat === fe, font: L.type.body.font })
    pr.series.forEach((s, si) => {
      const v = s.values[i]; if (v == null) return
      const x = gx + si * cw + 1, top = Math.min(z, sy(v)), h = Math.max(1, Math.abs(sy(v) - z)), t = fmt(p, v, s.cells[i]!)
      out.push(rect(markName(si, i, v), { x, y: top, w: cw - 2, h }, colorOf(si, i), `${s.name}, ${cat}: ${t}${unitShort(pr.unit)}`))
      out.push(text(`frr-label ${si} ${i}`, v >= 0 ? { x: x - 10, y: top - 21, w: cw + 18, h: 18 } : { x: x - 10, y: top + h + 3, w: cw + 18, h: 18 }, t, K.val, L.color.ink, { align: 'ctr', font: L.type.dataLabel.font }))
    })
    if (pills) {
      const [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]], a = A.values[i], b = B.values[i]
      if (a != null && b != null) {
        const t = `${fmt(p, b - a, B.cells[i]!, true)} ${deltaUnit(pr.unit)}`, w = lw(t, K.val, true) + 26, py = H - pillH + 4
        out.push(rect(`frr-pill ${i}`, { x: cx - w / 2, y: py, w, h: 28 }, c.rest2), text(`frr-label pill ${i}`, { x: cx - w / 2, y: py + 5, w, h: 18 }, t, K.val, L.color.ink, { align: 'ctr', bold: true, font: L.type.dataLabel.font }))
      }
    }
  })
  out.push(path('frr-baseline', [[[0, z], [W, z]]], L.color.ink, 1))
  return out
}

/** Country panels (u06): one small column chart per country on one shared scale, the focus country as a tall panel on the
 *  right on a scale of its own (said so on the panel). Fields light grey; in every panel the largest column takes the focus
 *  colour and the bucket named by `reference` the pale accent; flag and bold name over a rule; values above, regular. */
function panelsChart(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], c = chartPalette(L), fe = focusEntity(g), m = pr.series.length
  const pale = (L as any).dark ? c.accentSoft : tint(c.accent, 0.5)
  const fi = fe ? pr.categories.indexOf(fe) : -1, small = pr.categories.map((_, i) => i).filter((i) => i !== fi)
  const refLabel = style.reference ? (p.datasets[style.reference] as any)?.measure?.bucket?.label as string | undefined : undefined, ri = pr.series.findIndex((s) => s.name === refLabel)
  const short = (t: string) => { const n = t.match(/\d+/g) ?? []; return /less/i.test(t) && n[0] ? `≤${n[0]}` : /over|more/i.test(t) && n[0] ? `>${n[0]}` : n.length > 1 ? `${n[0]}–${n[1]}` : t }
  // the key, top right
  let kx = W
  for (const [t, col] of [...(ri >= 0 ? [[refLabel!, pale]] : []), ['Largest block', c.focus], ['Other', (L as any).dark ? c.rest2 : '#DFE1E4']] as [string, string][]) {
    const w = lw(t, K.small) + 20; kx -= w
    out.push(rect(`frr-key ${t}`, { x: kx, y: 4, w: 12, h: 12 }, col), text(`frr-series ${t}`, { x: kx + 17, y: 1, w: w - 14, h: 18 }, t, K.small, L.color.ink, { font: L.type.body.font })); kx -= 16
  }
  // `titles`: a name per row of small panels over a dashed rule (u07: groups of countries)
  const rowT = style.titles?.length ? 26 : 0, top = 32, axis = 24, gapC = 18, fw = fi >= 0 ? W * 0.23 : 0, sw = W - (fw ? fw + 2 * gapC : 0)
  const nc = Math.min(3, Math.max(1, small.length)), nr = Math.max(1, Math.ceil(small.length / nc)), pw = (sw - gapC * (nc - 1)) / nc, ph = (H - top - axis - 22 * (nr - 1)) / nr - rowT
  const maxOf = (is: number[]) => Math.max(...is.flatMap((i) => pr.series.map((s) => s.values[i] ?? 0)), 0.0001), smax = maxOf(small)
  const panel = (i: number, x: number, y: number, w: number, h: number, max: number, names: boolean, big: boolean) => {
    const fl = flag(out, p, pr.categories[i]!, x, y + 2, big ? 33 : 27, big ? 22 : 18), off = fl ? (big ? 42 : 35) : 0
    out.push(text(`frr-cat ${i}`, { x: x + off, y: y + (big ? 3 : 1), w: w - off, h: 20 }, pr.categories[i]!, big ? 14 : 12.5, L.color.ink, { bold: true, font: L.type.body.font }))
    const ry = y + (big ? 32 : 27); out.push(path(`frr-rule ${i}`, [[[x, ry], [x + w, ry]]], L.color.muted, 0.75))
    const base = y + h, y0 = ry + (big ? 46 : 24), sy = scale(0, max, base, y0), band = w / m, bw = band * 0.72, vals = pr.series.map((s) => s.values[i]), top1 = Math.max(...vals.map((v) => v ?? -1)), li = vals.findIndex((v) => v === top1)
    pr.series.forEach((s, si) => {
      const v = s.values[i], bx = x + band * si + (band - bw) / 2
      if (names) out.push(text(`frr-axis ${i} ${si}`, { x: x + band * si - 4, y: base + 5, w: band + 8, h: 16 }, short(s.name), big ? K.small : 10, L.color.ink, { align: 'ctr', font: L.type.axis.font }))
      if (v == null) { out.push(axisText(g, `frr-gap ${si} ${i}`, { x: bx - 8, y: base - 18, w: bw + 16, h: 14 }, 'n/a', 'ctr')); return }
      const t = fmt(p, v, s.cells[i]!), yv = sy(v)
      out.push(rect(markName(si, i, v), { x: bx, y: yv, w: bw, h: Math.max(0.5, base - yv) }, si === li ? c.focus : si === ri ? pale : (L as any).dark ? c.rest2 : '#DFE1E4', `${pr.categories[i]}, ${s.name}: ${t}${unitShort(pr.unit)}`))
      out.push(text(`frr-label ${si} ${i}`, { x: x + band * si - 6, y: yv - 18, w: band + 12, h: 16 }, t, big ? 12 : K.small, L.color.ink, { align: 'ctr', font: L.type.dataLabel.font }))
    })
    out.push(path(`frr-baseline ${i}`, [[[x, base], [x + w, base]]], L.color.ink, 1))
    if (big) out.push(text('frr-note scale', { x, y: ry + 5, w, h: 16 }, 'Drawn on a larger scale', K.small - 1, L.color.muted, { font: L.type.caption.font }))
  }
  small.forEach((i, k) => { const r = Math.floor(k / nc), q = k % nc; panel(i, q * (pw + gapC), top + r * (ph + 22 + rowT) + rowT, pw, ph, smax, r === nr - 1 || k + nc >= small.length, false) })
  style.titles?.slice(0, nr).forEach((t, r) => { const ty = top + r * (ph + 22 + rowT); out.push(text(`frr-rowhead ${r}`, { x: 0, y: ty - 4, w: sw, h: 18 }, t, K.cat, L.color.ink, { font: L.type.body.font }), path(`frr-rule group ${r}`, [[[0, ty + 18], [sw, ty + 18]]], L.color.muted, 0.75, true)) })
  if (fi >= 0) {
    const x = sw + 2 * gapC
    out.push(path('frr-divider', [[[sw + gapC, top], [sw + gapC, H - axis + 8]]], L.color.hair, 1))
    panel(fi, x, top, fw, H - top - axis, maxOf([fi]), true, true)
  }
  return out
}

/** One whole as a single column, opened into what stands on its right (u16): two focus parts in the accent (`emphasis`) and
 *  the deep shade (`reference`), the rest grey, the total on top, part names beside it, and a bracket from the focus parts to
 *  the full height of the tables. */
function openedColumn(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], s = pr.series[0]!, n = pr.categories.length, c = chartPalette(L)
  const bucketOf = (id?: string) => (id ? ((p.datasets[id] as any)?.measure?.bucket?.label as string | undefined) ?? p.datasets[id]?.entity : undefined)
  const ai = pr.categories.indexOf(bucketOf(style.emphasis) ?? ''), di = pr.categories.indexOf(bucketOf(style.reference) ?? '')
  const vals = s.values.map((v) => v ?? 0), total = vals.reduce((a, b) => a + b, 0) || 1, top = 30, base = H - 6, bw = Math.min(84, W * 0.27), brW = 46, sy = (v: number) => base - ((base - top) * v) / total
  let at = 0; const mids: number[] = [], spans: [number, number][] = []
  vals.forEach((v, i) => {
    const y1 = sy(at), y0 = sy(at + v), h = y1 - y0, fill = i === ai ? c.accent : i === di ? c.dark : '#C4C7CC'; at += v
    mids.push((y0 + y1) / 2); spans.push([y0, y1])
    out.push({ ...rect(markName(0, i, v), { x: 0, y: y0, w: bw, h: Math.max(0.5, h) }, fill, `${pr.categories[i]}: ${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`), stroke: L.color.paper, strokeW: 1 } as Mark)
    if (h >= 15) out.push(text(`frr-label 0 ${i}`, { x: 0, y: (y0 + y1) / 2 - 9, w: bw, h: 18 }, fmt(p, v, s.cells[i]!), K.val, onFill(fill, L), { align: 'ctr', font: L.type.dataLabel.font }))
  })
  out.push(text('frr-label total', { x: 0, y: top - 24, w: bw, h: 18 }, fmt(p, total, null), K.val, L.color.ink, { align: 'ctr', bold: true, font: L.type.dataLabel.font }))
  out.push(path('frr-baseline', [[[-4, base], [bw + 4, base]]], L.color.ink, 1))
  const ys = spread(mids, 19, top, base - 8)
  pr.categories.forEach((cat, i) => { const t = cat.charAt(0).toUpperCase() + cat.slice(1), f = i === ai || i === di; out.push(text(`frr-cat ${i}`, { x: bw + 10, y: ys[i]! - 9, w: W - bw - brW - 14, h: 18 }, t, K.small + 0.5, L.color.ink, { bold: f, font: L.type.body.font })) })
  const foc = [ai, di].filter((i) => i >= 0)
  if (foc.length) {
    const y0 = Math.min(...foc.map((i) => spans[i]![0])), y1 = Math.max(...foc.map((i) => spans[i]![1])), xa = W - brW, ym = (y0 + y1) / 2
    out.push(path('frr-bracket parts', [[[xa - 8, y0 + 2], [xa, y0 + 2], [xa, y1 - 2], [xa - 8, y1 - 2]], [[xa, ym], [W - 10, ym]]], L.color.muted, 1))
    out.push(path('frr-bracket tables', [[[W - 2, 2], [W - 10, 2], [W - 10, base], [W - 2, base]]], L.color.muted, 1))
  }
  return out
}

/** A table of bars (u16): flag and name, the later value as a bar in the colour of the part it opens (`part`), the change
 *  since the earlier period in a column of its own; rules between rows, sorted by the later value. */
function barTable(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]], c = chartPalette(L), fe = focusEntity(g)
  const fill = style.part === 'dark' ? c.dark : c.accent, idx = pr.categories.map((_, i) => i).sort((a, b) => (B.values[b] ?? -1) - (B.values[a] ?? -1))
  const nameW = Math.min(W * 0.42, Math.max(...pr.categories.map((t) => lw(t, K.cat, true))) + 52), chTexts = pr.categories.map((_, i) => { const a0 = A.values[i], b0 = B.values[i]; return a0 == null || b0 == null ? 'n/a' : `${fmt(p, b0 - a0, B.cells[i]!, true)} ${deltaUnit(pr.unit)}` }), chW = Math.max(84, ...chTexts.map((t) => lw(t, K.val, true) + 14)), x0 = nameW, x1 = W - chW - Math.max(8, ...B.values.map((v, i) => (v == null ? 8 : lw(fmt(p, v, B.cells[i]!), K.val) * 0.6))), head = 40, rowH = (H - head - 4) / idx.length, barH = Math.min(30, rowH * 0.66)
  const max = Math.max(...B.values.map((v) => v ?? 0), 0.0001), sx = scale(0, max, x0, x1)
  const hd = (name: string, x: number, w: number, t: string, align: 'l' | 'r') => textLines(out, name, { x, y: head - 6 - linesNeeded([t], K.small + 0.5, w, true) * PX(K.small + 0.5) * 1.25, w }, t, K.small + 0.5, L.color.ink, { bold: true, align, font: L.type.body.font })
  hd('frr-colhead name', 0, nameW - 8, 'Country', 'l'); hd('frr-colhead bar', x0, x1 - x0, B.name, 'l'); hd('frr-colhead change', W - chW, chW, `Change since ${A.name}`, 'r')
  out.push(path('frr-rule head', [[[0, head], [W, head]]], L.color.muted, 1))
  idx.forEach((i, r) => {
    const yc = head + rowH * (r + 0.5), v = B.values[i], isF = pr.categories[i] === fe
    if (isF) out.push(rect('frr-band focus', { x: 0, y: yc - rowH / 2 + 1, w: W, h: rowH - 2 }, L.color.surface))
    const fl = flag(out, p, pr.categories[i]!, 4, yc - 9, 27, 18)
    { const nl = wrapLines(pr.categories[i]!, K.cat, nameW - 46, isF).length, np = nl > 1 ? K.small : K.cat; textLines(out, `frr-cat ${i}`, { x: fl ? 40 : 4, y: yc - (Math.min(2, wrapLines(pr.categories[i]!, np, nameW - 46, isF).length) * PX(np) * 1.25) / 2, w: nameW - 46 }, pr.categories[i]!, np, L.color.ink, { bold: isF, font: L.type.body.font }) } // a long name takes two lines
    if (v == null) out.push(axisText(g, `frr-gap ${i}`, { x: x0 + 6, y: yc - 7, w: 60, h: 14 }, 'n/a'))
    else {
      const t = fmt(p, v, B.cells[i]!), w = Math.max(1, sx(v) - x0), tw0 = lw(t, K.val) + 4, inside = w > tw0 + 8
      const own = fe && !isF && style.part !== 'dark' && !(L as any).dark ? tint(fill, 0.5) : fill
      out.push(rect(markName(1, i, v), { x: x0, y: yc - barH / 2, w, h: barH }, own, `${pr.categories[i]}, ${B.name}: ${t}${unitShort(pr.unit)}`))
      out.push(text(`frr-label 1 ${i}`, inside ? { x: x0, y: yc - 9, w, h: 18 } : { x: x0 + w + 6, y: yc - 9, w: tw0, h: 18 }, t, K.val, inside ? onFill(own, L) : L.color.ink, { align: inside ? 'ctr' : 'l', bold: isF, font: L.type.dataLabel.font }))
    }
    const a = A.values[i], ct = a == null || v == null ? 'n/a' : `${fmt(p, v - a, B.cells[i]!, true)} ${deltaUnit(pr.unit)}`
    out.push(text(`frr-label change ${i}`, { x: W - chW, y: yc - 9, w: chW - 4, h: 18 }, ct, K.val, L.color.ink, { align: 'r', bold: isF, font: L.type.dataLabel.font }))
    if (r < idx.length - 1) out.push(path(`frr-rule ${i}`, [[[0, head + rowH * (r + 1)], [W, head + rowH * (r + 1)]]], L.color.hair, 0.75))
  })
  out.push(path('frr-zero', [[[x0, head], [x0, H - 4]]], L.color.ink, 1))
  return out
}

/** From then to now: one arrow per entity on one scale, sorted by the change (largest rise first), the change large at the right.
 *  For a claim about who moved most. The focus takes the accent, any entity above it the dark colour, the rest grey. */
function arrowsChart(g: G): Mark[] {
  const { pr, p, W, H, L } = g, out: Mark[] = [], [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]], c = chartPalette(L), fe = focusEntity(g), dark = (L as any).dark
  const ch = (i: number) => (A.values[i] == null || B.values[i] == null ? null : B.values[i]! - A.values[i]!), idx = pr.categories.map((_, i) => i).sort((a, b) => (ch(b) ?? -1e9) - (ch(a) ?? -1e9))
  const grey = dark ? '#8A94A6' : '#A9B0B8', fi = idx.findIndex((i) => pr.categories[i] === fe), colOf = (r: number) => (r === fi ? c.accent : r < fi ? (dark ? '#FFFFFF' : c.dark) : grey)
  const nameW = Math.min(W * 0.3, Math.max(...pr.categories.map((t) => lw(t, K.cat, true))) + 46), chW = 104, x0 = nameW + 34, x1 = W - chW - 40, top = 30, rowH = (H - top - 4) / idx.length
  // entities far beyond the rest get their own stretch after a visible break, so the others keep their size
  const span = idx.filter((i) => ch(i) != null).map((i) => ({ i, lo: Math.min(A.values[i]!, B.values[i]!), hi: Math.max(A.values[i]!, B.values[i]!) })).sort((a, b) => a.hi - b.hi)
  let cut = span.length; for (let q = Math.max(3, span.length - 2); q < span.length; q++) { const mx = Math.max(...span.slice(0, q).map((z) => z.hi)), mn = Math.min(...span.slice(q).map((z) => z.lo)); if (mn > 1.6 * mx && mx > 0) { cut = q; break } }
  const main = span.slice(0, cut), tail = span.slice(cut), far = new Set(tail.map((z) => z.i)), xb0 = tail.length ? x0 + (x1 - x0) * 0.66 : x1, xt0 = x0 + (x1 - x0) * 0.66 + 86
  const sMain = scale(Math.min(...main.map((z) => z.lo)), Math.max(...main.map((z) => z.hi)), x0, xb0), sTail = tail.length ? scale(Math.min(...tail.map((z) => z.lo)), Math.max(...tail.map((z) => z.hi)), xt0, x1) : sMain
  if (tail.length) { out.push(path('frr-break a', [[[xb0 + 34, top], [xb0 + 34, H - 4]]], L.color.muted, 0.75)); out.push(text('frr-note break', { x: xb0 + 38, y: 4, w: x1 - xb0, h: 18 }, 'other scale', K.small, L.color.muted, { font: L.type.body.font })) }
  out.push(text('frr-colhead move', { x: x0 - 34, y: 4, w: (tail.length ? xb0 - x0 : x1 - x0) + 60, h: 18 }, `${sayPeriod(A.name)} (dot) to ${sayPeriod(B.name)} (arrow)`, K.small, L.color.ink, { bold: true, font: L.type.body.font }), text('frr-colhead change', { x: W - chW, y: 4, w: chW, h: 18 }, 'Change', K.small, L.color.ink, { bold: true, align: 'r', font: L.type.body.font }))
  out.push(path('frr-rule head', [[[0, top - 4], [W, top - 4]]], L.color.muted, 1))
  idx.forEach((i, r) => {
    const yc = top + rowH * (r + 0.5), a = A.values[i], b = B.values[i], isF = r === fi, col = colOf(r), strong = r <= fi
    if (isF) out.push(rect('frr-band focus', { x: 0, y: yc - rowH / 2 + 1, w: W, h: rowH - 2 }, L.color.surface))
    const fl = flag(out, p, pr.categories[i]!, 4, yc - 9, 27, 18)
    out.push(text(`frr-cat ${i}`, { x: fl ? 40 : 4, y: yc - 9, w: nameW - (fl ? 40 : 4), h: 18 }, pr.categories[i]!, K.cat, L.color.ink, { bold: strong, font: L.type.body.font }))
    if (a == null || b == null) { out.push(axisText(g, `frr-gap ${i}`, { x: x0, y: yc - 7, w: 60, h: 14 }, 'n/a')); return }
    const sx = far.has(i) ? sTail : sMain, xa = sx(a), xb = sx(b), d = xb >= xa ? 1 : -1, hd = Math.min(11, Math.max(5, Math.abs(xb - xa) * 0.6)), th = strong ? 5 : 3.5
    if (Math.abs(xb - xa) > 1) out.push(path(`frr-stem ${i}`, [[[xa, yc], [xb - d * hd * 0.8, yc]]], col, th))
    const tri: [number, number][] = [[xb, yc], [xb - d * hd, yc - 7], [xb - d * hd, yc + 7], [xb, yc]]
    out.push({ name: markName(0, i, a), kind: 'ellipse', box: { x: xa - 5, y: yc - 5, w: 10, h: 10 }, fill: L.color.paper, stroke: col, strokeW: 2, title: `${pr.categories[i]}, ${A.name}: ${fmt(p, a, A.cells[i]!)}${unitShort(pr.unit)}` } as unknown as Mark)
    out.push({ ...path(markName(1, i, b), [tri], col, 0.5), fill: col, title: `${pr.categories[i]}, ${B.name}: ${fmt(p, b, B.cells[i]!)}${unitShort(pr.unit)}` } as unknown as Mark)
    const ta = fmt(p, a, A.cells[i]!), tb = fmt(p, b, B.cells[i]!), lab = (n: string, x: number, t: string, left: boolean, bold: boolean) => out.push(text(n, { x: left ? x - 44 : x, y: yc - 8, w: 44, h: 16 }, t, K.small, L.color.ink, { align: left ? 'r' : 'l', bold, font: L.type.dataLabel.font }))
    lab(`frr-label 0 ${i}`, d > 0 ? xa - 9 : xa + 9, ta, d > 0, false); lab(`frr-label 1 ${i}`, d > 0 ? xb + 6 : xb - 6, tb, d < 0, strong)
    out.push(text(`frr-label change ${i}`, { x: W - chW, y: yc - 11, w: chW - 2, h: 22 }, `${fmt(p, b - a, B.cells[i]!, true)} ${deltaUnit(pr.unit)}`, strong ? 15 : K.val, strong ? (isF ? c.focus : L.color.ink) : L.color.ink, { align: 'r', bold: strong, font: strong ? L.type.headline?.font ?? L.type.body.font : L.type.dataLabel.font }))
    if (r < idx.length - 1) out.push(path(`frr-rule ${i}`, [[[0, top + rowH * (r + 1)], [W, top + rowH * (r + 1)]]], L.color.hair, 0.75))
  })
  return out
}

/** The change itself: one bar per entity from zero, right for a rise and left for a fall, sorted; both levels as text. For a claim about
 *  the size of changes when the levels differ too much for one scale. */
function changeBars(g: G): Mark[] {
  const { pr, p, W, H, L } = g, out: Mark[] = [], [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]], c = chartPalette(L), fe = focusEntity(g), dark = (L as any).dark
  const ch = (i: number) => (A.values[i] == null || B.values[i] == null ? null : B.values[i]! - A.values[i]!), idx = pr.categories.map((_, i) => i).sort((a, b) => (ch(b) ?? -1e9) - (ch(a) ?? -1e9)), vals = idx.map(ch).filter((v): v is number => v != null)
  const nameW = Math.min(W * (W < 480 ? 0.4 : 0.26), Math.max(...pr.categories.map((t) => lw(t, K.cat, true))) + 46), lvW = W < 480 ? 0 : 112, x0 = nameW + 12 + (vals.some((v) => v < 0) ? 60 : 0), x1 = W - lvW - (vals.some((v) => v > 0) || lvW ? 64 : 12), top = 30, rowH = (H - top - 4) / idx.length, barH = Math.min(26, rowH * 0.62)
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals, 1e-9), sx = scale(lo, hi, x0, x1), z = sx(0)
  const hx = lvW ? z : nameW
  out.push(text('frr-colhead change', { x: hx, y: 4, w: W - lvW - hx, h: 18 }, `Change, ${sayPeriod(A.name)} to ${sayPeriod(B.name)}`, K.small, L.color.ink, { bold: true, font: L.type.body.font }), ...(lvW ? [text('frr-colhead levels', { x: W - lvW, y: 4, w: lvW, h: 18 }, 'From and to', K.small, L.color.ink, { bold: true, align: 'r', font: L.type.body.font })] : []), path('frr-rule head', [[[0, top - 4], [W, top - 4]]], L.color.muted, 1))
  idx.forEach((i, r) => {
    const yc = top + rowH * (r + 0.5), isF = pr.categories[i] === fe, v = ch(i), a = A.values[i], b = B.values[i]
    if (isF) out.push(rect('frr-band focus', { x: 0, y: yc - rowH / 2 + 1, w: W, h: rowH - 2 }, L.color.surface))
    const fl = flag(out, p, pr.categories[i]!, 4, yc - 9, 27, 18)
    out.push(text(`frr-cat ${i}`, { x: fl ? 40 : 4, y: yc - 9, w: nameW - (fl ? 40 : 4), h: 18 }, pr.categories[i]!, K.cat, L.color.ink, { bold: isF, font: L.type.body.font }))
    if (v == null) { out.push(axisText(g, `frr-gap ${i}`, { x: z + 6, y: yc - 7, w: 60, h: 14 }, 'n/a')); return }
    const x = Math.min(z, sx(v)), w = Math.max(1, Math.abs(sx(v) - z)), fill = isF ? c.accent : v < 0 ? (dark ? '#8A94A6' : '#A9B0B8') : c.dark, t = `${fmt(p, v, B.cells[i]!, true)}`
    out.push(rect(markName(1, i, b!), { x, y: yc - barH / 2, w, h: barH }, fill, `${pr.categories[i]}: ${fmt(p, a!, A.cells[i]!)} in ${sayPeriod(A.name)}, ${fmt(p, b!, B.cells[i]!)} in ${sayPeriod(B.name)}, change ${t} ${deltaUnit(pr.unit)}`))
    out.push(text(`frr-label change ${i}`, v < 0 ? { x: x - 60, y: yc - 9, w: 54, h: 18 } : { x: x + w + 6, y: yc - 9, w: 60, h: 18 }, t, K.val, L.color.ink, { bold: isF || r === 0, align: v < 0 ? 'r' : 'l', font: L.type.dataLabel.font }))
    if (lvW) out.push(text(`frr-label 1 ${i}`, { x: W - lvW, y: yc - 9, w: lvW - 4, h: 18 }, `${fmt(p, a!, A.cells[i]!)} to ${fmt(p, b!, B.cells[i]!)}`, K.val, L.color.ink, { align: 'r', font: L.type.dataLabel.font }))
    if (r < idx.length - 1) out.push(path(`frr-rule ${i}`, [[[0, top + rowH * (r + 1)], [W, top + rowH * (r + 1)]]], L.color.hair, 0.75))
  })
  out.push(path('frr-zero', [[[z, top - 2], [z, H - 4]]], L.color.ink, 1))
  return out
}

/** How much falls due first: one bar per entity from its parts, the first ones (up to `reference`) in colour with their sum in
 *  bold, the later parts pale; sorted by that sum. For a claim about the sum of the first parts. */
function dueBars(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], m = pr.series.length, c = chartPalette(L), fe = focusEntity(g), dark = (L as any).dark
  const rb = style.reference ? ((p.datasets[style.reference] as any)?.measure?.bucket?.label as string | undefined) : undefined, k = Math.min(m - 2, Math.max(0, pr.series.findIndex((s) => s.name === rb)))
  const first = k === 0 ? [c.accent] : pr.series.slice(0, k + 1).map((_, j) => (j === 0 ? c.dark : j === k ? c.accent : c.focus)), rest = dark ? '#3A4661' : '#E1E5EA'
  const keyH = keyRow(out, L, W, [...first.map((q, j) => [capit(pr.series[j]!.name), q] as [string, string]), ['Later', rest] as [string, string]])
  const sum = (i: number, n = k + 1) => pr.series.slice(0, n).reduce((a, s) => a + (s.values[i] ?? 0), 0), idx = pr.categories.map((_, i) => i).sort((a, b) => sum(b) - sum(a)), max = Math.max(...idx.map((i) => sum(i, m)), 0.0001)
  const nameW = Math.min(W * 0.26, Math.max(...pr.categories.map((t) => lw(t, K.cat, true))) + 52), sumW = 78, x0 = nameW + sumW + 12, sx = (v: number) => (v / max) * (W - x0 - 2), top = keyH + 30, rowH = (H - top - 4) / idx.length, barH = Math.min(40, rowH * 0.66)
  out.push(text('frr-colhead sum', { x: nameW, y: top - 24, w: sumW + 40, h: 18 }, 'Due first', K.small, L.color.ink, { bold: true, font: L.type.body.font }), path('frr-rule head', [[[0, top - 2], [W, top - 2]]], L.color.muted, 1))
  idx.forEach((i, r) => {
    const yc = top + rowH * (r + 0.5), isF = pr.categories[i] === fe
    if (isF) out.push(rect('frr-band focus', { x: 0, y: yc - rowH / 2 + 1, w: W, h: rowH - 2 }, L.color.surface))
    const fl = flag(out, p, pr.categories[i]!, 4, yc - 9, 27, 18)
    out.push(text(`frr-cat ${i}`, { x: fl ? 40 : 4, y: yc - 9, w: nameW - (fl ? 40 : 4), h: 18 }, pr.categories[i]!, K.cat, L.color.ink, { bold: isF, font: L.type.body.font }))
    const cell = pr.series[0]!.cells[i]!
    out.push(text(`frr-label sum ${i}`, { x: nameW, y: yc - (isF ? 15 : 11), w: sumW, h: isF ? 30 : 22 }, fmt(p, sum(i), cell), isF ? 20 : 14, isF ? c.focus : L.color.ink, { bold: true, font: L.type.headline?.font ?? L.type.body.font }))
    let x = x0
    pr.series.forEach((s, si) => {
      const v = s.values[i]; if (v == null) return
      const w = sx(v), base = si <= k ? first[si]! : rest, fill = si <= k && !isF ? tint(base, dark ? 0.1 : 0.42) : base, t = fmt(p, v, s.cells[i]!)
      if (v > 0) out.push({ ...rect(markName(si, i, v), { x, y: yc - barH / 2, w: Math.max(0.5, w), h: barH }, fill, `${pr.categories[i]}, ${s.name}: ${t}${unitShort(pr.unit)}`), stroke: L.color.paper, strokeW: 1 } as Mark)
      if (si <= k && w >= lw(t, K.val) + 8) out.push(text(`frr-label ${si} ${i}`, { x, y: yc - 9, w, h: 18 }, t, K.val, onFill(fill, L), { align: 'ctr', bold: isF, font: L.type.dataLabel.font }))
      x += w
    })
    if (r < idx.length - 1) out.push(path(`frr-rule ${i}`, [[[0, top + rowH * (r + 1)], [W, top + rowH * (r + 1)]]], L.color.hair, 0.75))
  })
  return out
}

/** Country panels of stacked columns (u07): two periods per country, parts in the order of the key, values inside, totals above;
 *  the focus country tall at the right on a larger scale (said so), group names over dashed rules (`titles`). */
function stackedPanels(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], per = pr.periods!, m = pr.series.length, cols = rampColors(L, Math.max(m, 2)).map((q, i) => (m <= 3 && i === m - 1 && m > 1 ? chartPalette(L).accent : q))
  const ents = [...new Set(pr.categories.map((q) => q.replace(/, [^,]*$/, '')))], fe = focusEntity(g), fi = fe ? ents.indexOf(fe) : -1, small = ents.map((_, i) => i).filter((i) => i !== fi)
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1), kh = keyRow(out, L, W, pr.series.map((s, si) => [cap(s.name), cols[si]!] as [string, string]))
  const rowT = style.titles?.length ? 26 : 0, top = kh + 6, axis = 22, gapC = 18, fw = fi >= 0 ? W * 0.22 : 0, sw = W - (fw ? fw + 2 * gapC : 0), nc = Math.min(3, Math.max(1, small.length)), nr = Math.max(1, Math.ceil(small.length / nc))
  const pw = (sw - gapC * (nc - 1)) / nc, rowGap = 14 + axis, ph = (H - top - axis - rowGap * (nr - 1)) / nr - rowT
  const tot = (e: number, k: number) => pr.series.reduce((a, s) => a + (s.values[e * per.length + k] ?? 0), 0), smax = Math.max(...small.flatMap((e) => per.map((_, k) => tot(e, k))), 0.0001)
  const panel = (e: number, x: number, y: number, w: number, h: number, max: number, big: boolean) => {
    const fl = flag(out, p, ents[e]!, x, y + 1, big ? 33 : 27, big ? 22 : 18), off = fl ? (big ? 42 : 35) : 0
    out.push(text(`frr-panel ${e}`, { x: x + off, y: y + (big ? 2 : 0), w: w - off, h: 20 }, ents[e]!, big ? 14 : 12.5, L.color.ink, { bold: true, font: L.type.body.font }))
    const ry = y + (big ? 31 : 25); out.push(path(`frr-rule ${e}`, [[[x, ry], [x + w, ry]]], L.color.muted, 0.75))
    const base = y + h, y0 = ry + (big ? 44 : 22), sy = scale(0, max, base, y0), band = w / per.length, bw = Math.min(big ? 72 : 58, band * 0.62)
    per.forEach((t, k) => {
      const cx = x + band * (k + 0.5), ci = e * per.length + k; let up = 0
      out.push(text(`frr-cat ${ci}`, { x: cx - band / 2, y: base + 4, w: band, h: 16 }, t, K.small, L.color.ink, { align: 'ctr', font: L.type.axis.font }))
      if (pr.series.some((s) => s.values[ci] == null)) { out.push(axisText(g, `frr-gap ${ci}`, { x: cx - band / 2, y: base - 18, w: band, h: 14 }, 'n/a', 'ctr')); return }
      pr.series.forEach((s, si) => {
        const v = s.values[ci]!, a = up; up += v; const yt = sy(up), hh = sy(a) - yt, t0 = fmt(p, v, s.cells[ci]!)
        out.push({ ...rect(markName(si, ci, v), { x: cx - bw / 2, y: yt, w: bw, h: Math.max(0.5, hh) }, cols[si]!, `${pr.categories[ci]}, ${s.name}: ${t0}${unitShort(pr.unit)}`), stroke: L.color.paper, strokeW: 0.75 } as Mark)
        if (hh >= 15) out.push(text(`frr-label ${si} ${ci}`, { x: cx - bw / 2, y: yt + hh / 2 - 8, w: bw, h: 16 }, t0, K.small, onFill(cols[si]!, L), { align: 'ctr', font: L.type.dataLabel.font }))
      })
      out.push(text(`frr-label total ${ci}`, { x: cx - band / 2, y: sy(up) - 18, w: band, h: 16 }, fmt(p, up, null), big ? 12 : K.small, L.color.ink, { align: 'ctr', bold: true, font: L.type.dataLabel.font }))
    })
    out.push(path(`frr-baseline ${e}`, [[[x, base], [x + w, base]]], L.color.ink, 1))
    if (big) out.push(text('frr-note scale', { x, y: ry + 4, w, h: 16 }, 'Drawn on a larger scale', K.small - 1, L.color.muted, { font: L.type.caption.font }))
  }
  small.forEach((e, i) => { const r = Math.floor(i / nc); panel(e, (i % nc) * (pw + gapC), top + r * (ph + rowGap + rowT) + rowT, pw, ph, smax, false) })
  style.titles?.slice(0, nr).forEach((t, r) => { const ty = top + r * (ph + rowGap + rowT); out.push(text(`frr-rowhead ${r}`, { x: 0, y: ty - 4, w: sw, h: 18 }, t, K.cat, L.color.ink, { font: L.type.body.font }), path(`frr-rule group ${r}`, [[[0, ty + 17], [sw, ty + 17]]], L.color.muted, 0.75, true)) })
  if (fi >= 0) { const x = sw + 2 * gapC; out.push(path('frr-divider', [[[sw + gapC, top], [sw + gapC, H - axis + 8]]], L.color.hair, 1)); panel(fi, x, top, fw, H - top - axis, Math.max(...per.map((_, k) => tot(fi, k))), true) }
  return out
}

/** Before-and-after columns with rows of changes under them (u04): pairs touch, the earlier one deep and the later one in the
 *  accent, values above; under each pair the change and the relative change in pale ellipses, coloured when `good` says which
 *  way is better. */
function pairsChart(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]], c = chartPalette(L), n = pr.categories.length, fe = focusEntity(g)
  const du = deltaUnit(pr.unit), rowsY = /^%$/.test(pr.unit.trim()) ? [0] : [0, 1], rowH = 46, headW = 108, foot = rowH * rowsY.length + 10, top = 44, band0 = (W - headW) / n, tall = pr.categories.some((q) => lw(q, K.cat, q === fe) + 34 > band0), nameH = tall ? 22 + linesNeeded(pr.categories, K.small, band0 - 2, true) * PX(K.small) * 1.25 : 28, base = H - foot - nameH - 6, band = band0, bw = Math.min(74, band * 0.36)
  const all = [...A.values, ...B.values].filter((v): v is number => v != null), sy = scale(Math.min(0, ...all), Math.max(0, ...all, 0.0001), base, top), z = sy(0)
  let kx = W
  for (const [t, col] of [[sayPeriod(B.name), c.accent], [sayPeriod(A.name), c.dark]] as [string, string][]) { const w = lw(t, K.val) + 22; kx -= w; out.push(rect(`frr-key ${t}`, { x: kx, y: 4, w: 14, h: 14 }, col), text(`frr-series ${t}`, { x: kx + 20, y: 2, w: w - 18, h: 18 }, t, K.val, L.color.ink, { font: L.type.body.font })); kx -= 14 }
  const green = '#1E7B4F', red = (L as any).alert ?? '#B4232F', pale = (L as any).dark ? L.color.surface : '#E6E7E9'
  pr.categories.forEach((cat, i) => {
    const cx = headW + band * (i + 0.5), a = A.values[i], b = B.values[i], isF = cat === fe
    for (const [k, v, S, x, col] of [[0, a, A, cx - bw, c.dark], [1, b, B, cx, c.accent]] as [number, number | null, typeof A, number, string][]) {
      if (v == null) { out.push(axisText(g, `frr-gap ${k} ${i}`, { x, y: z - 18, w: bw, h: 14 }, 'n/a', 'ctr')); continue }
      out.push(rect(markName(k, i, v), { x, y: Math.min(z, sy(v)), w: bw - 1, h: Math.max(0.5, Math.abs(sy(v) - z)) }, k === 1 && g.style.emphasis && cat !== focusEntity(g) ? tint(c.accent, (L as any).dark ? 0 : 0.5) : col, `${cat}, ${S.name}: ${fmt(p, v, S.cells[i]!)}${unitShort(pr.unit)}`))
      out.push(text(`frr-label ${k} ${i}`, { x: x - 8, y: v >= 0 ? sy(v) - 21 : sy(v) + 4, w: bw + 16, h: 18 }, fmt(p, v, S.cells[i]!), K.val, L.color.ink, { align: 'ctr', font: L.type.dataLabel.font }))
    }
    const nw = lw(cat, K.cat, isF)
    if (tall) { const fl = flag(out, p, cat, cx - 10, base + 7, 21, 14); textLines(out, `frr-cat ${i}`, { x: cx - band / 2 + 1, y: base + (fl ? 23 : 8), w: band - 2 }, cat, K.small, L.color.ink, { align: 'ctr', bold: isF, font: L.type.body.font }) }
    else {
      const fl = flag(out, p, cat, cx - (nw + 28) / 2, base + 10, 21, 14)
      out.push(text(`frr-cat ${i}`, { x: cx - (nw + 28) / 2 + (fl ? 27 : 0), y: base + 8, w: nw + 8, h: 18 }, cat, K.cat, L.color.ink, { bold: isF, font: L.type.body.font }))
    }
    if (a == null || b == null) return
    const texts = [`${fmt(p, b - a, B.cells[i]!, true)} ${du}`, a === 0 ? 'n/a' : `${b / a - 1 >= 0 ? '+' : '−'}${Math.abs(Math.round((b / a - 1) * 100))}%`]
    texts.slice(0, rowsY.length).forEach((t, r) => { // a rate has no meaningful relative change
      const ey = base + nameH + 8 + rowH * r + rowH / 2, ew = Math.min(lw(t, K.val) + 30, band - 2), better = style.good ? ((b > a) === (style.good === 'rise')) : null
      out.push({ name: `frr-ellipse ${r} ${i}`, kind: 'ellipse', box: { x: cx - ew / 2, y: ey - 15, w: ew, h: 30 }, fill: pale } as Mark)
      out.push(text(`frr-label change${r} ${i}`, { x: cx - ew / 2, y: ey - 9, w: ew, h: 18 }, t, K.val, r === 0 || better == null || b === a ? L.color.ink : better ? green : red, { align: 'ctr', font: L.type.dataLabel.font }))
    })
  })
  out.push(path('frr-baseline', [[[headW - 14, z], [W, z]]], L.color.ink, 1))
  ;[`Change, ${du}`, 'Relative change'].slice(0, rowsY.length).forEach((t, r) => {
    const ry = base + nameH + 8 + rowH * r
    textLines(out, `frr-rowhead ${r}`, { x: 0, y: ry + rowH / 2 - linesNeeded([t], K.cat, headW - 10, true) * PX(K.cat) * 0.625, w: headW - 10 }, t, K.cat, L.color.ink, { bold: true, font: L.type.body.font })
    if (r) out.push(path(`frr-rule row ${r}`, [[[0, ry], [W, ry]]], L.color.muted, 0.75))
  })
  return out
}

/** A row of colour keys ending at the right edge; returns its height (it wraps when it must). */
function keyRow(out: Mark[], L: Language, W: number, items: [string, string][], o: { x0?: number } = {}): number {
  const rows: [string, string, number][][] = [[]]; let used = 0
  for (const [t, col] of items) { const w = lw(t, K.key) + 36; if (used + w > W - (o.x0 ?? 0) && rows.at(-1)!.length) { rows.push([]); used = 0 } rows.at(-1)!.push([t, col, w]); used += w }
  rows.forEach((r, ri) => {
    let x = W - r.reduce((a, q) => a + q[2], 0) + 14
    for (const [t, col, w] of r) { out.push(rect(`frr-key ${t}`, { x, y: 3 + ri * 20, w: 13, h: 13 }, col), text(`frr-series ${t}`, { x: x + 18, y: ri * 20, w: w - 32, h: 18 }, t, K.key, L.color.ink, { font: L.type.body.font })); x += w }
  })
  return rows.length * 20 + 4
}

/** Share gauges (u01): one heavy flat-ended donut per country, the focus part dark against one grey remainder, the share in
 *  large serif in the hole; a bold mini title above each says what it shows, a hairline stands between them, and the colour
 *  key says what both colours mean. Every part is a named mark (the remainder's parts share one grey). */
function gaugeChart(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], n = pr.categories.length, m = pr.series.length, c = chartPalette(L)
  const fb = style.emphasis ? ((p.datasets[style.emphasis] as any)?.measure?.bucket?.label as string | undefined) : undefined, fi = Math.max(0, pr.series.findIndex((s) => s.name === fb))
  const grey = (L as any).dark ? c.rest2 : '#C9CBCF', cw = W / n, fName = pr.series[fi]!.name
  const kh = keyRow(out, L, W, [[style.keys?.[0] ?? fName.charAt(0).toUpperCase() + fName.slice(1), c.dark], [style.keys?.[1] ?? 'All the rest', grey]])
  const ts = pr.categories.map((cat, i) => style.titles?.[i] ?? cat), th = linesNeeded(ts, K.cat + 0.5, cw - 24, true) * PX(K.cat + 0.5) * 1.25
  const R = Math.max(24, Math.min((cw - 36) / 2, (H - kh - th - 16) / 2)), r = R * 0.55
  pr.categories.forEach((cat, i) => {
    const x = cw * i + (i ? 18 : 0), cx = cw * i + cw / 2, cy = kh + th + 10 + R
    textLines(out, `frr-cat ${i}`, { x, y: kh + 2, w: cw - 24 }, ts[i]!, K.cat + 0.5, L.color.ink, { bold: true, font: L.type.body.font })
    if (i) out.push(path(`frr-divider ${i}`, [[[cw * i, kh + 2], [cw * i, H - 4]]], L.color.hair, 1))
    const tot = pr.series.reduce((a, s) => a + (s.values[i] ?? 0), 0)
    if (tot <= 0 || pr.series.some((s) => s.values[i] == null)) { out.push(axisText(g, `frr-gap ${i}`, { x: cx - R, y: cy - 8, w: 2 * R, h: 16 }, 'no value', 'ctr')); return }
    let a = 0
    for (const si of [fi, ...pr.series.map((_, k) => k).filter((k) => k !== fi)]) {
      const v = pr.series[si]!.values[i]!, a1 = a + (2 * Math.PI * v) / tot, f = si === fi
      if (v > 0) out.push({ ...path(markName(si, i, v), [arc(cx, cy, R, r, a, a1)], f ? L.color.paper : grey, f ? 1 : 0.5, false, `${cat}, ${pr.series[si]!.name}: ${fmt(p, v, pr.series[si]!.cells[i]!)}${unitShort(pr.unit)}`), fill: f ? c.dark : grey, closed: true } as Mark)
      a = a1
    }
    const t = `${Math.round((100 * pr.series[fi]!.values[i]!) / tot)}%`, pt = Math.min(30, (r * 1.55 * 72) / 96 / 1.9)
    out.push(text(`frr-label share ${i}`, { x: cx - r, y: cy - PX(pt) * 0.64, w: 2 * r, h: PX(pt) * 1.25 }, t, pt, c.dark, { align: 'ctr', bold: true, font: serif(L) }))
  })
  return out
}

const capit = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
/** The parts of each entity as shares of its own total (null when a part is missing). */
const sharesOf = (pr: Projected, i: number) => { const v = pr.series.map((s) => s.values[i]); if (v.some((x) => x == null || x < 0)) return null; const t = v.reduce<number>((a, x) => a + x!, 0); return t > 0 ? v.map((x) => (100 * x!) / t) : null }

/** Staggered 100% bars: every row is shifted so the split between two parts (after the part `reference` names) stands on one
 *  vertical line; the sum on each side is written at the row's ends. */
function staggeredChart(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], n = pr.categories.length, m = pr.series.length, cols = rampColors(L, m), fe = focusEntity(g)
  const rb = style.reference ? ((p.datasets[style.reference] as any)?.measure?.bucket?.label as string | undefined) : undefined, k = Math.min(m - 2, Math.max(0, pr.series.findIndex((s) => s.name === rb)))
  const keyH = keyRow(out, L, W, pr.series.map((s, i) => [capit(s.name), cols[i]!] as [string, string]))
  const sh = pr.categories.map((_, i) => sharesOf(pr, i)), left = sh.map((q) => (q ? q.slice(0, k + 1).reduce((a, b) => a + b, 0) : 0)), right = sh.map((q, i) => (q ? 100 - left[i]! : 0))
  const flagW = style.flags ? 30 : 0, nameW = Math.min(W * 0.3, Math.max(...pr.categories.map((c) => lw(c, K.cat, true))) + 18 + flagW), endW = 46
  const scaleX = (W - nameW - 2 * endW) / Math.max(1, Math.max(...left) + Math.max(...right)), x0 = nameW + endW + Math.max(...left) * scaleX, top = keyH + 8, rowH = (H - top - 4) / n, barH = Math.min(38, rowH * 0.66)
  pr.categories.forEach((cat, i) => {
    const yc = top + rowH * (i + 0.5), isF = cat === fe, fl = style.flags ? flag(out, p, cat, 0, yc - 7, 21, 14) : false
    const nl = wrapLines(cat, K.cat, nameW - 14 - (fl ? flagW : 0), isF).length
    textLines(out, `frr-cat ${i}`, { x: fl ? flagW : 0, y: yc - (nl * PX(K.cat) * 1.25) / 2, w: nameW - 14 - (fl ? flagW : 0) }, cat, K.cat, L.color.ink, { bold: isF, font: L.type.body.font })
    const q = sh[i]
    if (!q) { out.push(axisText(g, `frr-gap ${i}`, { x: x0 - 30, y: yc - 7, w: 80, h: 14 }, 'no value')); return }
    let x = x0 - left[i]! * scaleX
    const xL = x
    q.forEach((v, si) => {
      const w = v * scaleX, val = pr.series[si]!.values[i]!, t = `${Math.round(v)}%`
      if (val > 0) out.push({ ...rect(markName(si, i, val), { x, y: yc - barH / 2, w: Math.max(0.5, w), h: barH }, cols[si]!, `${cat}, ${pr.series[si]!.name}: ${fmt(p, val, pr.series[si]!.cells[i]!)}${unitShort(pr.unit)}`), stroke: L.color.paper, strokeW: 1 } as Mark)
      if (w >= lw(t, K.val) + 8) out.push(text(`frr-label ${si} ${i}`, { x, y: yc - 9, w, h: 18 }, t, K.val, onFill(cols[si]!, L), { align: 'ctr', font: L.type.dataLabel.font }))
      x += w
    })
    out.push(text(`frr-label left ${i}`, { x: xL - endW, y: yc - 9, w: endW - 7, h: 18 }, `${Math.round(left[i]!)}%`, K.val, L.color.ink, { align: 'r', bold: true, font: L.type.dataLabel.font }))
    out.push(text(`frr-label right ${i}`, { x: x + 7, y: yc - 9, w: endW - 7, h: 18 }, `${100 - Math.round(left[i]!)}%`, K.val, L.color.ink, { bold: true, font: L.type.dataLabel.font }))
  })
  out.push(path('frr-zero', [[[x0, top - 4], [x0, H - 2]]], L.color.ink, 1.75))
  return out
}

/** Radar: one closed shape per entity (up to three) over the parts as spokes, on grey rings with their scale; every value is a
 *  dot and is written at the spoke's end for each entity. Falls back to 100% bars for fewer than three parts. */
function radarChart(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, n = pr.categories.length, m = pr.series.length
  if (m < 3 || n > 3) return stackedChart({ ...g, style: { ...style, form: undefined } as any })
  const out: Mark[] = [], c = chartPalette(L), fe = focusEntity(g), sh = pr.categories.map((_, i) => sharesOf(pr, i)), cols = n === 1 ? [c.focus] : n === 2 ? [c.focus, c.accent] : [c.focus, c.accent, '#8A929C']
  const order = pr.categories.map((_, i) => i).sort((a, b) => (pr.categories[a] === fe ? 1 : 0) - (pr.categories[b] === fe ? 1 : 0)), colOf = (i: number) => cols[[...order].reverse().indexOf(i)]!
  const keyH = keyRow(out, L, W, [...order].reverse().map((i) => [pr.categories[i]!, colOf(i)] as [string, string])), labW = Math.min(150, W * 0.2)
  const top0 = Math.max(...sh.flatMap((q) => q ?? [0]), 1), stepV = [5, 10, 20, 25].find((q) => Math.ceil(top0 / q) <= 5) ?? 25, rings = Math.max(2, Math.ceil(top0 / stepV)), max = rings * stepV, R = Math.max(50, Math.min((W - 2 * labW - 30) / 2, (H - keyH - 108) / 2)), cx = W / 2, cy = keyH + 54 + R
  const pt = (k: number, v: number): [number, number] => { const a = (2 * Math.PI * k) / m - Math.PI / 2; return [cx + (R * v * Math.cos(a)) / max, cy + (R * v * Math.sin(a)) / max] }
  const dark = (L as any).dark
  for (let q = rings; q >= 1; q--) out.push({ name: `frr-ring ${q}`, kind: 'ellipse', box: { x: cx - (R * q) / rings, y: cy - (R * q) / rings, w: (2 * R * q) / rings, h: (2 * R * q) / rings }, fill: dark ? tint(L.color.paper, 0.05 * (rings + 1 - q)) : tint('#D3D7DC', 1 - q / rings), stroke: dark ? L.color.paper : '#FFFFFF', strokeW: 1 } as Mark)
  for (let k = 0; k < m; k++) out.push(path(`frr-spoke ${k}`, [[[cx, cy], pt(k, max)]], dark ? '#6C7782' : '#B7BDC4', 0.75))
  for (const i of order) { const q = sh[i]; if (!q) continue; const poly = q.map((v, k) => pt(k, v)); out.push({ ...path(`frr-shape ${i}`, [[...poly, poly[0]!]], colOf(i), 3), closed: false } as Mark) }
  for (const i of order) sh[i]?.forEach((v, k) => { const val = pr.series[k]!.values[i]!, q = pt(k, v); out.push(dot(markName(k, i, val), q[0], q[1], 5.5, colOf(i), `${pr.categories[i]}, ${pr.series[k]!.name}: ${fmt(p, val, pr.series[k]!.cells[i]!)}${unitShort(pr.unit)}`)) })
  for (let q = 1; q <= rings - (hasIcTicks(style, pr) ? 1 : 0); q++) out.push(text(`frr-tick ${q}`, { x: cx + 4, y: cy - (R * q) / rings + 1, w: 40, h: 14 }, `${Math.round((max * q) / rings)}%`, K.small - 1, L.color.muted, { font: L.type.axis.font }))
  // icon discs on the outer ring at each axis (capability ring): one per axis named in draw.icons, the label pushed past it
  const icons = (style as any).icons ?? {}, dr = Math.min(20, R * 0.13), hasIc = pr.series.some((q) => icons[q.name])
  if (hasIc) pr.series.forEach((q, k) => { const key = icons[q.name]; if (!key) return; const [x, y] = pt(k, max); out.push({ name: `frr-icdisc ${k}`, kind: 'ellipse', box: { x: x - dr, y: y - dr, w: 2 * dr, h: 2 * dr }, fill: dark ? '#FFFFFF' : c.dark, stroke: dark ? c.dark : '#FFFFFF', strokeW: 2 } as Mark); const mk = iconMarks(`icon:${key}`, { x: x - dr * 0.58, y: y - dr * 0.58, w: dr * 1.16, h: dr * 1.16 }, dark ? c.dark : '#FFFFFF'); if (mk) out.push(...mk) })
  const off = hasIc ? dr + 10 : 14
  pr.series.forEach((s, k) => {
    const a = (2 * Math.PI * k) / m - Math.PI / 2, ex = cx + (R + off) * Math.cos(a), ey = cy + (R + off) * Math.sin(a), side = Math.abs(Math.cos(a)) < 0.25 ? 'ctr' : Math.cos(a) > 0 ? 'l' : 'r', bx = side === 'ctr' ? ex - labW / 2 : side === 'l' ? ex : ex - labW, up = Math.sin(a) < -0.6, by = up ? ey - 36 : Math.sin(a) > 0.6 ? ey : ey - 18
    out.push(text(`frr-cat ${k}`, { x: bx, y: by, w: labW, h: 18 }, capit(s.name), K.cat, L.color.ink, { align: side, bold: true, font: L.type.body.font }))
    out.push(text(`frr-label ${k}`, { x: bx, y: by + 18, w: labW, h: 18 }, [...order].reverse().map((i) => (sh[i] ? `${Math.round(sh[i]![k]!)}%` : 'n/a')).join('  |  '), K.val, L.color.ink, { align: side, font: L.type.dataLabel.font }))
  })
  return out
}

/** Half gauges: one half ring per entity from all its parts, the focus part first with its share large above, the flag and
 *  name under the hole. */
function halfGauges(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], n = pr.categories.length, m = pr.series.length, cols = rampColors(L, m), fe = focusEntity(g)
  const fb = style.emphasis ? ((p.datasets[style.emphasis] as any)?.measure?.bucket?.label as string | undefined) : undefined, fi = Math.max(0, pr.series.findIndex((s) => s.name === fb)), order = [fi, ...pr.series.map((_, k) => k).filter((k) => k !== fi)]
  const colOf = (si: number) => cols[order.indexOf(si)]!, keyH = keyRow(out, L, W, order.map((si) => [capit(pr.series[si]!.name), colOf(si)] as [string, string]))
  // the number of columns that gives the largest rings for this module
  const sizeAt = (q: number) => Math.min((W / q - 24) / 2, (H - keyH - 6) / Math.ceil(n / q) - 88), nc = Array.from({ length: n }, (_, k) => k + 1).reduce((a, q) => (sizeAt(q) > sizeAt(a) + 0.5 ? q : a), 1)
  const nr = Math.ceil(n / nc), cw = W / nc, ch = (H - keyH - 6) / nr, R = Math.max(30, sizeAt(nc)), r = R * 0.6
  pr.categories.forEach((cat, i) => {
    const cx = cw * ((i % nc) + 0.5), cy = keyH + 6 + ch * Math.floor(i / nc) + (ch - (R + 88)) / 2 + 44 + R, q = sharesOf(pr, i)
    if (!q) { out.push(axisText(g, `frr-gap ${i}`, { x: cx - 40, y: cy - 20, w: 80, h: 14 }, 'no value', 'ctr')); return }
    let a = -Math.PI / 2
    for (const si of order) {
      const a1 = a + Math.PI * (q[si]! / 100), v = pr.series[si]!.values[i]!
      if (v > 0) out.push({ ...path(markName(si, i, v), [arc(cx, cy, R, r, a, a1)], L.color.paper, 1.5, false, `${cat}, ${pr.series[si]!.name}: ${fmt(p, v, pr.series[si]!.cells[i]!)}${unitShort(pr.unit)}`), fill: colOf(si), closed: true } as Mark)
      a = a1
    }
    out.push(text(`frr-label share ${i}`, { x: cx - cw / 2, y: cy - R - 44, w: cw, h: 38 }, `${Math.round(q[fi]!)}%`, 24, colOf(fi), { align: 'ctr', bold: true, font: serif(L) }))
    const f = flag(out, p, cat, cx - 16, cy - 24, 33, 22)
    void f
    textLines(out, `frr-cat ${i}`, { x: cx - cw / 2 + 4, y: cy + 8, w: cw - 8 }, cat, K.cat, L.color.ink, { align: 'ctr', bold: cat === fe, font: L.type.body.font })
  })
  return out
}

/** A table of shares: parts down, entities across, a dark head with flags, the largest part of each entity filled. */
function heatTable(g: G): Mark[] {
  const { pr, p, W, H, L } = g, out: Mark[] = [], n = pr.categories.length, m = pr.series.length, c = chartPalette(L), hi = (L as any).dark ? c.accent : tint(c.accent, 0.45)
  const keyH = keyRow(out, L, W, [['Largest part of each total', hi]]), nameW = Math.min(W * 0.28, Math.max(...pr.series.map((s) => lw(capit(s.name), K.cat))) + 28), cw = (W - nameW) / n
  const headPt = K.cat, hl = linesNeeded(pr.categories, headPt, cw - 8, true), headH = 34 + hl * PX(headPt) * 1.25, top = keyH + 4, rowH = Math.min(58, (H - top - headH - 2) / m), headCol = (L as any).dark ? L.color.surfaceDeep : c.dark
  out.push(rect('frr-head', { x: 0, y: top, w: W, h: headH }, headCol))
  const best = pr.categories.map((_, i) => { const q = sharesOf(pr, i); return q ? q.indexOf(Math.max(...q)) : -1 })
  pr.categories.forEach((cat, i) => {
    const x = nameW + cw * i
    flag(out, p, cat, x + cw / 2 - 13, top + 7, 27, 18)
    textLines(out, `frr-colhead ${i}`, { x: x + 4, y: top + 28, w: cw - 8 }, cat, headPt, '#FFFFFF', { align: 'ctr', bold: true, font: L.type.body.font })
  })
  pr.series.forEach((s, si) => {
    const y = top + headH + rowH * si
    out.push(text(`frr-rowhead ${si}`, { x: 12, y: y + rowH / 2 - 9, w: nameW - 16, h: 18 }, capit(s.name), K.cat, L.color.ink, { font: L.type.body.font }))
    pr.categories.forEach((cat, i) => {
      const q = sharesOf(pr, i), v = s.values[i], x = nameW + cw * i, on = best[i] === si
      if (!q || v == null) { out.push(axisText(g, `frr-gap ${si} ${i}`, { x, y: y + rowH / 2 - 7, w: cw, h: 14 }, 'n/a', 'ctr')); return }
      out.push(rect(markName(si, i, v), { x, y, w: cw, h: rowH }, on ? hi : L.color.paper, `${cat}, ${s.name}: ${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`))
      out.push(text(`frr-label ${si} ${i}`, { x, y: y + rowH / 2 - 9, w: cw, h: 18 }, `${Math.round(q[si]!)}%`, K.val + 1, on ? onFill(hi, L) : L.color.ink, { align: 'ctr', bold: on, font: L.type.dataLabel.font }))
    })
  })
  const bot = top + headH + rowH * m, lines: [number, number][][] = []
  for (let r = 0; r <= m; r++) lines.push([[0, top + headH + rowH * r], [W, top + headH + rowH * r]])
  for (let k = 0; k <= n; k++) lines.push([[nameW + cw * k, top], [nameW + cw * k, bot]])
  lines.push([[0, top], [0, bot]])
  out.push(path('frr-grid', lines, (L as any).dark ? '#5C6875' : '#9AA0A6', 0.75))
  return out
}

/** Small multiples (T16, V08): one panel per series on the same scale; panel names (with flags) at 12 pt, the line heavy in
 *  the structure colour (the focus panel tinted, its line in the accent), first and last values written, nothing else. */
function multiplesChart(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], n = pr.series.length, c = chartPalette(L), m = pr.categories.length
  const cols = Math.min(4, n), rows = Math.ceil(n / cols), gap = 22, top = 0, bottom = H - 18
  const pw = (W - gap * (cols - 1)) / cols, ph = (bottom - top - gap * (rows - 1)) / rows
  const d = domain(pr.series.flatMap((s) => s.values), false, 0.08)
  pr.series.forEach((s, si) => {
    const r = Math.floor(si / cols), k = si % cols, px = k * (pw + gap), py = top + r * (ph + gap), isF = !!style.emphasis && s.dataset === style.emphasis
    if (isF) out.push(rect(`frr-panel focus ${si}`, { x: px - 6, y: py - 4, w: pw + 12, h: ph + 8 }, L.color.surface))
    const ent = s.dataset ? p.datasets[s.dataset]?.entity ?? s.name : s.name, fl = flag(out, p, ent, px, py + 3, 21, 14)
    out.push(text(`frr-panel ${si}`, { x: px + (fl ? 28 : 0), y: py, w: pw - (fl ? 28 : 0), h: 20 }, s.name, K.cat, L.color.ink, { bold: true, font: L.type.body.font }))
    const first = s.values.findIndex((v) => v != null), li = s.values.map((v) => v != null).lastIndexOf(true)
    const fw = first >= 0 ? lw(fmt(p, s.values[first]!, s.cells[first]!), K.small) + 8 : 0, lwid = li >= 0 ? lw(fmt(p, s.values[li]!, s.cells[li]!), K.val, true) + 8 : 0
    const x0 = px + fw, x1 = px + pw - lwid, y0 = py + 34, y1 = py + ph - 20
    const sy = scale(d[0], d[1], y1, y0), sx = (i: number) => x0 + (m === 1 ? (x1 - x0) / 2 : ((x1 - x0) * i) / (m - 1))
    out.push(path(`frr-axis ${si}`, [[[x0, y1], [x1, y1]]], L.color.ink, 0.75))
    if (d[0] < 0 && d[1] > 0) out.push(path(`frr-zero ${si}`, [[[x0, sy(0)], [x1, sy(0)]]], L.color.muted, 0.75, true))
    const runs: [number, number][][] = []; let cur: [number, number][] | null = null
    s.values.forEach((v, i) => { if (v == null) { cur = null; return } if (!cur) { cur = []; runs.push(cur) } cur.push([sx(i), sy(v)]) })
    const col = isF ? c.accent : c.dark, drawn = runs.filter((q) => q.length > 1)
    if (drawn.length) out.push(path(`frr-line ${si}`, drawn, col, 3))
    s.values.forEach((v, i) => { if (v != null) out.push(dot(markName(si, i, v), sx(i), sy(v), i === first || i === li ? 4.5 : 0.01, col, `${s.name}, ${pr.categories[i]}: ${fmt(p, v, s.cells[i]!)} ${pr.unit}`)) })
    if (first >= 0) { const t = fmt(p, s.values[first]!, s.cells[first]!); out.push(text(`frr-label ${si} ${first} first`, { x: px, y: sy(s.values[first]!) - 9, w: fw - 6, h: 18 }, t, K.small, L.color.muted, { align: 'r', font: L.type.dataLabel.font })) }
    if (li >= 0) { const t = fmt(p, s.values[li]!, s.cells[li]!); out.push(text(`frr-label ${si} ${li}`, { x: x1 + 6, y: sy(s.values[li]!) - 9, w: lwid, h: 18 }, t, K.val, L.color.ink, { bold: true, font: L.type.dataLabel.font })) }
    out.push(text(`frr-cat ${si} first`, { x: x0 - 24, y: y1 + 3, w: 48, h: 16 }, pr.categories[0]!, K.small, L.color.ink, { align: 'ctr', font: L.type.axis.font }))
    out.push(text(`frr-cat ${si} last`, { x: x1 - 24, y: y1 + 3, w: 48, h: 16 }, pr.categories.at(-1)!, K.small, L.color.ink, { align: 'ctr', font: L.type.axis.font }))
  })
  out.push(axisText(g, 'frr-note', { x: 0, y: H - 14, w: W, h: 14 }, `Same scale in every panel (${pr.unit}); gaps are periods without data`))
  return out
}

/** Yield curve (V07, curve): spot yields on a proportional maturity axis; curves heavy in the structure colour, accent and
 *  soft accent, named at their ends at 12 pt; tenors at 10.5 pt in ink. */
function yieldChart(g: G): Mark[] {
  const { pr, p, W, H, L } = g, out: Mark[] = [], tn = pr.tenors!, c = chartPalette(L), cols = partColors(L, pr.series.length)
  const ends = pr.series.map((s) => s.values.map((v) => v != null).lastIndexOf(true))
  const endT = (si: number) => (ends[si]! >= 0 ? `${pr.series[si]!.name}  ${fmt(p, pr.series[si]!.values[ends[si]!]!, pr.series[si]!.cells[ends[si]!]!)}%` : '')
  const endW = Math.max(...pr.series.map((_, si) => lw(endT(si), K.val, si === 0))) + 16
  const d = domain(pr.series.flatMap((s) => s.values), false, 0.08), ticks = niceTicks(d[0], d[1], 4), lo = Math.min(d[0], ticks[0]!), hi = Math.max(d[1], ticks.at(-1)!)
  const tickW = Math.max(...ticks.map((t) => lw(String(t), K.small))) + 10
  const x0 = tickW, x1 = W - endW, y0 = 10, y1 = H - 46, sy = scale(lo, hi, y1, y0), sx = scale(0, Math.max(...tn), x0, x1)
  for (const t of ticks) { out.push(path(`frr-grid y${t}`, [[[x0, sy(t)], [x1, sy(t)]]], L.color.hair, 0.75)); out.push(text(`frr-tick y${t}`, { x: 0, y: sy(t) - 9, w: x0 - 8, h: 18 }, String(t).replace('-', '−'), K.small, L.color.ink, { align: 'r', font: L.type.axis.font })) }
  for (const t of [1, 2, 5, 10, 20, 30].filter((t) => t >= Math.min(...tn) && t <= Math.max(...tn))) out.push(text(`frr-xtick ${t}`, { x: sx(t) - 22, y: y1 + 6, w: 44, h: 18 }, `${t}y`, K.small, L.color.ink, { align: 'ctr', font: L.type.axis.font }))
  out.push(path('frr-baseline', [[[x0, y1], [x1, y1]]], L.color.ink, 1))
  out.push(axisText(g, 'frr-xaxis', { x: x0, y: y1 + 26, w: x1 - x0, h: 14 }, `Remaining maturity in years (proportional axis); ${pr.unit}, spot rates`, 'ctr'))
  const endY = spread(pr.series.map((s, si) => (ends[si]! >= 0 ? sy(s.values[ends[si]!]!) : -1e6)), PX(K.val) * 1.4, y0, y1)
  pr.series.forEach((s, si) => {
    const col = cols[si]!, runs: [number, number][][] = []; let cur: [number, number][] | null = null
    s.values.forEach((v, i) => { if (v == null) { cur = null; return } if (!cur) { cur = []; runs.push(cur) } cur.push([sx(tn[i]!), sy(v)]) })
    const drawn = runs.filter((r) => r.length > 1)
    if (drawn.length) out.push(path(`frr-line ${si}`, drawn, col, si === 0 ? 4 : 3))
    s.values.forEach((v, i) => { if (v != null) out.push(dot(markName(si, i, v), sx(tn[i]!), sy(v), si === 0 ? 4.5 : 3.5, col, `${s.name}, ${tn[i]}-year: ${fmt(p, v, s.cells[i]!)}%`)) })
    if (ends[si]! >= 0) out.push(text(`frr-label ${si} ${ends[si]}`, { x: x1 + 10, y: endY[si]! - 9, w: endW - 10, h: 18 }, endT(si), K.val, L.color.ink, { bold: si === 0, font: L.type.dataLabel.font }))
  })
  void c
  return out
}

/** Sensitivity heatmap (T31, scenario grid): cells shaded by distance from today's ratio (above in the accent, below in the
 *  structure colour), values at 12 pt, assumptions as bold headers, and the arithmetic and inputs written under the grid. */
function heatmapChart(g: G): Mark[] {
  const { pr, p, W, H, L } = g, out: Mark[] = [], G0 = pr.grid!, c = chartPalette(L)
  const num = (v: number) => String(Number(v.toFixed(6))).replace('-', '−')
  const notes = [`Scenario arithmetic, not a forecast: debt(t+1) = debt(t) × (1 + i) / (1 + g) − primary balance, ${G0.years} years from ${G0.at}.`,
    `Verified ${G0.at} inputs (${G0.entity}): debt ${num(G0.start)}, balance ${num(G0.balance)}, interest ${num(G0.interest)} → primary balance ${num(G0.primary)}, held constant (${pr.unit}).`,
    `Shading: the further from today's ratio (${num(G0.start)}), the darker; above it in the accent colour, below it in the structure colour.`]
  const ap = L.type.axis.pt, notesH = notes.reduce((a, t) => a + wrapLines(t, ap, W).length * PX(ap) * 1.25 + 4, 8)
  const rows = pr.series.length, cols = pr.categories.length, rowHeadW = 150, y0 = 52
  const cw = Math.min(140, (W - rowHeadW - 8) / cols), ch = Math.min(46, (H - y0 - notesH - 8) / rows), x0 = rowHeadW
  out.push(text('frr-axis cols', { x: x0, y: 0, w: cw * cols, h: 18 }, 'Nominal GDP growth, g (assumed, % a year)', K.small, L.color.ink, { align: 'ctr', font: L.type.axis.font }))
  out.push(text('frr-axis rows', { x: 0, y: y0 - 26, w: x0 - 12, h: 18 }, 'Interest rate on debt, i', K.small, L.color.ink, { align: 'r', font: L.type.axis.font }))
  pr.categories.forEach((_, k) => out.push(text(`frr-colhead ${k}`, { x: x0 + k * cw, y: y0 - 26, w: cw, h: 20 }, `${num(G0.growth[k]!)}%`, K.cat, L.color.ink, { align: 'ctr', bold: true, font: L.type.body.font })))
  const all = pr.series.flatMap((s) => s.values).filter((v): v is number => v != null), span = Math.max(...all.map((v) => Math.abs(v - G0.start)), 1e-9)
  pr.series.forEach((s, si) => {
    out.push(text(`frr-rowhead ${si}`, { x: 0, y: y0 + si * ch + ch / 2 - 10, w: x0 - 12, h: 20 }, `${num(G0.rates[si]!)}%`, K.cat, L.color.ink, { align: 'r', bold: true, font: L.type.body.font }))
    s.values.forEach((v, k) => {
      if (v == null) return
      const t = (v - G0.start) / span, fill = t >= 0 ? tint(c.accent, 1 - Math.min(1, t) * 0.85) : tint(c.dark, 1 - Math.min(1, -t) * 0.85)
      const box = { x: x0 + k * cw + 1, y: y0 + si * ch + 1, w: cw - 2, h: ch - 2 }, label = fmt(p, v, s.cells[k]!)
      out.push(rect(markName(si, k, v), box, fill, `i ${num(G0.rates[si]!)}%, g ${num(G0.growth[k]!)}%: ${label} ${pr.unit}`))
      out.push(text(`frr-label ${si} ${k}`, { ...box, y: box.y + box.h / 2 - 9, h: 18 }, label, K.val, onFill(fill, L), { align: 'ctr', font: L.type.dataLabel.font }))
    })
  })
  let ny = y0 + rows * ch + 12
  notes.forEach((t, k) => { ny += textLines(out, `frr-note ${k + 1}`, { x: 0, y: ny, w: W }, t, ap, L.type.axis.color, { font: L.type.axis.font }) + 4 })
  return out
}

// ---------------------------------------------------------------- proportion exhibits (DESIGN-DEVICES C3–C6)
/** Squarified treemap rectangles for values (largest first), filling box b. */
function squarify(vals: number[], b: { x: number; y: number; w: number; h: number }): { i: number; x: number; y: number; w: number; h: number }[] {
  const idx = vals.map((v, i) => i).filter((i) => vals[i]! > 0).sort((a, c) => vals[c]! - vals[a]!)
  const total = idx.reduce((a, i) => a + vals[i]!, 0), out: { i: number; x: number; y: number; w: number; h: number }[] = []
  let rect = { ...b }, rest = idx.slice(), restSum = total
  const worst = (row: number[], side: number, scale: number) => { const s = row.reduce((a, i) => a + vals[i]! * scale, 0), mx = Math.max(...row.map((i) => vals[i]! * scale)), mn = Math.min(...row.map((i) => vals[i]! * scale)); return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn)) }
  while (rest.length) {
    const scale = (rect.w * rect.h) / restSum, side = Math.min(rect.w, rect.h), row: number[] = [rest[0]!]
    let k = 1
    while (k < rest.length && worst([...row, rest[k]!], side, scale) <= worst(row, side, scale)) { row.push(rest[k]!); k++ }
    const rowSum = row.reduce((a, i) => a + vals[i]! * scale, 0), thick = rowSum / side
    let off = 0
    for (const i of row) {
      const len = (vals[i]! * scale) / thick
      out.push(rect.w >= rect.h ? { i, x: rect.x, y: rect.y + off, w: thick, h: len } : { i, x: rect.x + off, y: rect.y, w: len, h: thick })
      off += len
    }
    rect = rect.w >= rect.h ? { x: rect.x + thick, y: rect.y, w: rect.w - thick, h: rect.h } : { x: rect.x, y: rect.y + thick, w: rect.w, h: rect.h - thick }
    rest = rest.slice(k); restSum -= row.reduce((a, i) => a + vals[i]!, 0)
  }
  return out
}

/** Treemap / mosaic (T04, C5): one rectangle divided into parts sized by share, largest first; each part names itself and
 *  gives its value and share inside when it has room (a key below lists the parts that do not); the focus part in the
 *  focus colour, or structure colour, accent and greys. */
function treemapChart(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], s = pr.series[0]!, c = chartPalette(L)
  const vals = s.values.map((v) => (v != null && v > 0 ? v : 0)), sum = vals.reduce((a, b) => a + b, 0)
  const fi = style.emphasis ? s.cells.findIndex((x) => !!x && 'dataset' in x && x.dataset === style.emphasis) : -1
  const order = vals.map((_, i) => i).sort((a, b) => vals[b]! - vals[a]!), rank = new Map(order.map((i, k) => [i, k]))
  const base = [c.dark, c.accent, c.focus, c.accentSoft, c.rest, c.rest2]
  const colorOf = (i: number) => (fi >= 0 ? (i === fi ? c.focus : [c.dark, tint(c.dark, 0.35), c.rest2, c.rest][Math.min(3, rank.get(i)!)]!) : base[Math.min(base.length - 1, rank.get(i)!)]!)
  // a part names itself when it has room for the name, the share and the value; a mid-sized part writes its share only;
  // a small one is listed in the key below
  const keyRows: number[] = [], small = (r: { w: number; h: number }) => r.w < 70 || r.h < 40, mid = (r: { w: number; h: number }) => r.w < 110 || r.h < 96
  const valueText = (i: number) => `${fmt(p, s.values[i]!, s.cells[i]!)}${pr.unit.startsWith('% of ') ? pr.unit : unitShort(pr.unit)}`
  const rects = squarify(vals, { x: 0, y: 0, w: W, h: H - 4 })
  for (const r of rects) if (mid(r)) keyRows.push(r.i)
  const keyH = keyRows.length ? 22 * Math.ceil(keyRows.reduce((a, i) => a + lw(`${pr.categories[i]}: 00% (${valueText(i)})`, K.small) + 44, 0) / W) + 8 : 0
  for (const r of squarify(vals, { x: 0, y: 0, w: W, h: H - keyH - 4 })) {
    const i = r.i, v = s.values[i]!, col = colorOf(i), ink = onFill(col, L), pct = `${Math.round((100 * vals[i]!) / sum)}%`
    out.push({ ...rect(markName(0, i, v), { x: r.x + 1, y: r.y + 1, w: Math.max(1, r.w - 2), h: Math.max(1, r.h - 2) }, col, `${pr.categories[i]}: ${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)} (${pct})`) })
    if (small(r)) continue
    if (mid(r)) { out.push(text(`frr-label 0 ${i}`, { x: r.x + 4, y: r.y + r.h / 2 - 10, w: r.w - 8, h: 20 }, pct, K.small + 1, ink, { align: 'ctr', bold: true, font: L.type.dataLabel.font })); continue }
    const tx = r.x + 12, tw0 = r.w - 24
    textLines(out, `frr-cat ${i}`, { x: tx, y: r.y + 10, w: tw0 }, pr.categories[i]!, K.small + 0.5, ink, { bold: true, font: L.type.body.font })
    const big = Math.min(K.big, Math.max(14, Math.sqrt(r.w * r.h) / 9))
    out.push(text(`frr-label 0 ${i}`, { x: tx, y: r.y + r.h - PX(big) * 1.25 - 26, w: tw0, h: PX(big) * 1.25 }, pct, big, ink, { bold: true, font: serif(L) }))
    out.push(text(`frr-label value ${i}`, { x: tx, y: r.y + r.h - 24, w: tw0, h: 18 }, valueText(i), K.small, ink, { font: L.type.dataLabel.font }))
  }
  // the key flows left to right by measured width, wrapping to a new row
  let kx = 0, ky = H - keyH + 6
  keyRows.sort((a, b) => vals[b]! - vals[a]!).forEach((i) => {
    const t = `${pr.categories[i]}: ${Math.round((100 * vals[i]!) / sum)}% (${valueText(i)})`, w = lw(t, K.small) + 4
    if (kx > 0 && kx + 18 + w > W) { kx = 0; ky += 22 }
    out.push(rect(`frr-key ${i}`, { x: kx, y: ky + 3, w: 12, h: 12 }, colorOf(i)), text(`frr-label key ${i}`, { x: kx + 18, y: ky, w, h: 18 }, t, K.small, L.color.ink, { font: L.type.dataLabel.font }))
    kx += 18 + w + 22
  })
  return out
}

/** Ring gauges (C6; library s33, s9): one ring per entity for a value in percent: a thin neutral circle, the value as a heavy
 *  accent arc from twelve o'clock, the figure in the bold serif in the centre and the name under it; the focus ring in the
 *  focus colour. Values above 100 or below 0 are shown as a full or empty arc and the figure says the truth. */
function ringsChart(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], s = pr.series[0]!, n = pr.categories.length, c = chartPalette(L), fe = focusEntity(g)
  const cols = Math.min(n, n <= 5 ? n : Math.ceil(n / 2)), rows = Math.ceil(n / cols), cw = W / cols, ch = H / rows
  // the references' survey gauges (library s9): a heavy ring, the remainder in light grey, the share as a dark arc
  const R = Math.max(20, Math.min(cw * 0.34, (ch - 40) / 2.4)), sw = Math.max(8, R * 0.3)
  pr.categories.forEach((cat, i) => {
    const v = s.values[i], cx = cw * ((i % cols) + 0.5), cy = ch * Math.floor(i / cols) + 8 + R + sw, isF = cat === fe
    const circle = Array.from({ length: 121 }, (_, k) => [cx + R * Math.sin((2 * Math.PI * k) / 120), cy - R * Math.cos((2 * Math.PI * k) / 120)] as [number, number])
    out.push(path(`frr-ring ${i}`, [circle], (L as any).dark ? tint(L.color.paper, 0.3) : c.rest2, sw))
    if (v == null) { out.push(axisText(g, `frr-gap ${i}`, { x: cx - R, y: cy - 8, w: 2 * R, h: 16 }, 'no value', 'ctr')); return }
    const f = Math.max(0, Math.min(1, v / 100)), k = Math.max(2, Math.round(120 * f))
    void k; const arcPts = arc(cx, cy, R + sw / 2, R - sw / 2, 0, 2 * Math.PI * f)
    out.push({ ...path(markName(0, i, v), [arcPts], isF ? c.accent : c.dark, 0.25, false, `${cat}: ${fmt(p, v, s.cells[i]!)}%`), fill: isF ? c.accent : c.dark, closed: true } as Mark)
    const t = `${fmt(p, v, s.cells[i]!)}%`, pt = Math.min(30, ((R - sw / 2) * 1.5 * 72) / 96 / Math.max(1.8, t.length * 0.55))
    out.push(text(`frr-label 0 ${i}`, { x: cx - R, y: cy - PX(pt) * 0.66, w: 2 * R, h: PX(pt) * 1.25 }, t, pt, isF ? c.accent : c.dark, { align: 'ctr', bold: true, font: serif(L) }))
    textLines(out, `frr-cat ${i}`, { x: cx - cw / 2 + 6, y: cy + R + sw + 8, w: cw - 12 }, cat, K.cat, L.color.ink, { align: 'ctr', bold: isF, font: L.type.body.font })
  })
  return out
}

/** Proportional squares (C3; u10): one square per entity, its area proportional to the value, bottom-aligned on a line; the
 *  value in the square (or above it when it is small), the name under it; the focus square in the focus colour. */
function squaresChart(g: G): Mark[] {
  const { pr, p, W, H, L } = g, out: Mark[] = [], s = pr.series[0]!, n = pr.categories.length, c = chartPalette(L), fe = focusEntity(g)
  const vals = s.values.map((v) => (v != null && v > 0 ? v : 0)), mx = Math.max(...vals, 1e-9)
  const catL = linesNeeded(pr.categories, K.cat, W / n - 12), base = H - 10 - catL * PX(K.cat) * 1.25
  const side0 = Math.min(W / n - 18, base - 30), sides = vals.map((v) => side0 * Math.sqrt(v / mx))
  const gap = (W - sides.reduce((a, b) => a + b, 0)) / (n + 1)
  let x = gap
  pr.categories.forEach((cat, i) => {
    const v = s.values[i], sd = sides[i]!, isF = cat === fe, col = isF ? c.focus : fe ? c.rest : [c.dark, c.accent, c.focus, c.accentSoft][i % 4]!
    textLines(out, `frr-cat ${i}`, { x: x + sd / 2 - (W / n) / 2 + 6, y: base + 8, w: W / n - 12 }, cat, K.cat, L.color.ink, { align: 'ctr', bold: isF, font: L.type.body.font })
    if (v == null || v <= 0) { out.push(axisText(g, `frr-gap ${i}`, { x: x - 30, y: base - 20, w: 60, h: 14 }, v == null ? 'no value' : 'not positive', 'ctr')); x += gap; return }
    out.push(rect(markName(0, i, v), { x, y: base - sd, w: sd, h: sd }, col, `${cat}: ${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`))
    const cur = /^(€|£|US\$|\$)\s*(bn|m|tn)$/.exec(pr.unit), nt = fmt(p, v, s.cells[i]!), t = cur ? `${cur[1]}${nt.replace(/\.0$/, '')} ${cur[2]}` : `${nt}${unitShort(pr.unit)}`, fits = sd > lw(t, K.val + 2) + 14 && sd > 34 // a sum of money has its sign first
    out.push(text(`frr-label 0 ${i}`, fits ? { x, y: base - sd / 2 - 10, w: sd, h: 20 } : { x: x + sd / 2 - 50, y: base - sd - 24, w: 100, h: 20 }, t, K.val + 2, fits ? onFill(col, L) : L.color.ink, { align: 'ctr', bold: isF, font: L.type.dataLabel.font }))
    x += sd + gap
  })
  out.push(path('frr-baseline', [[[0, base], [W, base]]], L.color.ink, 1))
  return out
}

/** Down arrows hanging from one rule (survey shares): the answer above the rule, a slim arrow whose length follows the value
 *  (one scale for every arrow on the page: \`draw.max\`), the figure large in serif beside its tip. Three to six answers; the
 *  key one in the focus colour, the rest in a quiet structure tint so the eye goes to it. */
function downArrows(g: G): Mark[] {
  const { pr, p, W, H, L } = g, out: Mark[] = [], s = pr.series[0]!, n = pr.categories.length, c = chartPalette(L), fe = focusEntity(g)
  if (n < 2 || n > 7 || s.values.some((v) => v == null || v < 0)) return rankBar({ ...g, style: { ...g.style, form: undefined } as any })
  const vals = s.values.map((v) => v!), mx = Math.max((g.style as any).max ?? 0, ...vals, 1e-9), top = vals.indexOf(Math.max(...vals)), cw = W / n
  const catL = Math.min(4, linesNeeded(pr.categories, K.cat + 1, cw - 14)), ruleY = catL * PX(K.cat + 1) * 1.3 + 12
  const longest = Math.max(...vals.map((v, i) => `${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`.length)), big = Math.min(40, Math.max(16, (cw - 16) / (longest * 0.62) * 0.75)), figH = PX(big) * 1.2, room = (H - ruleY - figH - 10) * 0.9, shaft = Math.min(40, cw * 0.26), head = Math.min(cw * 0.6, shaft * 2.1), headH = head * 0.5
  const dark = (L as any).dark, quiet = dark ? '#FFFFFF' : tint(c.dark, 0.78)
  out.push(path('frr-rule', [[[0, ruleY], [W, ruleY]]], dark ? '#FFFFFF' : L.color.ink, 1.5))
  pr.categories.forEach((cat, i) => {
    const v = vals[i]!, x0 = cw * i + 7, ax = cw * i + cw / 2, len = headH + 8 + (room - headH - 8) * (v / mx), isF = fe ? cat === fe : i === top, col = isF ? c.focus : quiet
    textLines(out, `frr-cat ${i}`, { x: x0, y: 4, w: cw - 14 }, cat, K.cat + 1, L.color.ink, { align: 'ctr', bold: isF, font: L.type.body.font })
    const y1 = ruleY + 6 + len, ys = y1 - headH, yt = ruleY + 6
    const pts: [number, number][] = [[ax - shaft / 2, yt], [ax + shaft / 2, yt], [ax + shaft / 2, ys], [ax + head / 2, ys], [ax, y1], [ax - head / 2, ys], [ax - shaft / 2, ys], [ax - shaft / 2, yt]]
    const t = `${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`
    out.push({ ...path(markName(0, i, v), [pts], col, 0.01, false, `${cat}: ${t}`), fill: col, closed: true } as Mark)
    // the figure sits under the tip, centred on the arrow (the reference); room for it is kept below the longest arrow
    out.push(text(`frr-label 0 ${i}`, { x: ax - cw / 2 + 2, y: y1 + 2, w: cw - 4, h: figH }, t, big, isF ? c.focus : L.color.ink, { align: 'ctr', bold: isF, font: serif(L) }))
  })
  return out
}

/** Columns with an icon inside each (icons in columns): one bar per category, largest first, rounded at the top, its icon
 *  in the head of the bar, its value above, its name under the baseline between thin dividers. For eight to twenty
 *  categories a reader finds faster by picture; icons from \`draw.icons\` by category name. Bars are a pale structure tint
 *  with dark icons; the focus (or the largest) is solid with a white icon. */
function iconBars(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], s = pr.series[0]!, c = chartPalette(L), fe = focusEntity(g), icons = (style as any).icons ?? {}
  if (s.values.some((v) => v == null || v < 0)) return rankBar({ ...g, style: { ...g.style, form: undefined } as any })
  const order = pr.categories.map((_, i) => i).sort((a, b) => s.values[b]! - s.values[a]!), n = order.length, cw = W / n
  const catL = Math.min(4, linesNeeded(pr.categories, K.cat - 1, cw - 6)), base = H - catL * PX(K.cat - 1) * 1.25 - 14, valH = PX(K.val) * 1.3
  const mx = Math.max(...s.values.map((v) => v!), 1e-9), bw = Math.min(cw * 0.7, 70), ic = Math.min(bw * 0.6, 36), r = Math.min(10, bw * 0.18)
  const dark = (L as any).dark, pale = dark ? '#FFFFFF' : tint(c.dark, 0.86), icPale = c.dark
  order.forEach((i, j) => {
    const cat = pr.categories[i]!, v = s.values[i]!, h = Math.max(ic + 22, (base - valH - 6) * (v / mx)), x = cw * j + (cw - bw) / 2, isF = fe ? cat === fe : j === 0, col = isF ? c.focus : pale
    const t = `${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`, y = base - h
    const arc = (cx: number, cy: number, a0: number, a1: number) => Array.from({ length: 7 }, (_, q) => [cx + r * Math.cos(a0 + ((a1 - a0) * q) / 6), cy + r * Math.sin(a0 + ((a1 - a0) * q) / 6)] as [number, number])
    const shape: [number, number][] = [[x, base], ...arc(x + r, y + r, Math.PI, 1.5 * Math.PI), ...arc(x + bw - r, y + r, 1.5 * Math.PI, 2 * Math.PI), [x + bw, base], [x, base]]
    out.push({ ...path(markName(0, i, v), [shape], col, 0.01, false, `${cat}: ${t}`), fill: col, closed: true } as Mark)
    out.push(text(`frr-label 0 ${i}`, { x: cw * j, y: y - valH - 2, w: cw, h: valH }, t, K.val, isF ? c.focus : L.color.ink, { align: 'ctr', bold: true, font: L.type.dataLabel.font }))
    const key = icons[cat], mk = key ? iconMarks(`icon:${key}`, { x: x + (bw - ic) / 2, y: y + 10, w: ic, h: ic }, isF ? '#FFFFFF' : icPale) : null
    if (mk) out.push(...mk)
    textLines(out, `frr-cat ${i}`, { x: cw * j + 2, y: base + 8, w: cw - 4 }, cat, K.cat - 1, L.color.ink, { align: 'ctr', bold: isF, font: L.type.body.font })
    if (j) out.push(path(`frr-divider ${j}`, [[[cw * j, base + 4], [cw * j, H - 2]]], L.color.hair, 0.75))
  })
  out.push(path('frr-baseline', [[[0, base], [W, base]]], L.color.ink, 1))
  return out
}

const hasIcTicks = (style: any, pr: Projected) => pr.series.some((q) => style.icons?.[q.name])
/** The colour of a group (row stripes, dot rows): groups take the deep shade, the focus and the accent in their first order. */
function groupCol(L: Language, groups: Record<string, string>, g: string): string {
  const c = chartPalette(L), names = [...new Set(Object.values(groups))]
  return [tint(c.dark, 0.6), c.focus, c.accent, '#8A929C'][Math.max(0, names.indexOf(g)) % 4]!
}

/** A dot timeline (dot rows): one row per period, one dot per entity that crossed a line that period (\`draw.threshold\`,
 *  \`draw.below\` for values under it), the entity's code inside its dot, the count at the row's end. Shows how often and how
 *  widely a rule was broken, year by year; colours by \`draw.groups\` when given. */
function dotRows(g: G): Mark[] {
  const { pr, p, W, H, L, style } = g, out: Mark[] = [], c = chartPalette(L), th = (style as any).threshold as number | undefined, below = !!(style as any).below, groups = (style as any).groups as Record<string, string> | undefined
  if (th == null) return line({ ...g, style: { ...style, form: undefined } as any })
  const keyH = groups ? keyRow(out, L, W, [...new Set(Object.values(groups))].map((q) => [q, groupCol(L, groups, q)] as [string, string])) : 0
  const rows = pr.categories.map((per, i) => ({ per, hit: pr.series.map((s, k) => ({ k, v: s.values[i] })).filter((q) => q.v != null && (below ? q.v < th : q.v > th)).sort((a, b) => (below ? a.v! - b.v! : b.v! - a.v!)) }))
  const n = rows.length, perW = Math.max(...pr.categories.map((q) => lw(sayPeriod(q), K.cat))) + 14, top = keyH + 8, rowH = Math.min(40, (H - top - 4) / n), r = Math.min(13, rowH * 0.4)
  const maxHit = Math.max(1, ...rows.map((q) => q.hit.length)), step = Math.min(2 * r + 8, (W - perW - 70) / maxHit)
  rows.forEach((row, i) => {
    const y = top + rowH * (i + 0.5)
    out.push(text(`frr-cat ${i}`, { x: 0, y: y - 9, w: perW - 10, h: 18 }, sayPeriod(row.per), K.cat, L.color.ink, { align: 'r', font: L.type.body.font }))
    out.push(path(`frr-row ${i}`, [[[perW, y], [W - 50, y]]], L.color.hair, 0.75))
    row.hit.forEach((h, j) => {
      const s = pr.series[h.k]!, ds = p.datasets[s.dataset as string] as any, code = String(ds?.geo ?? s.name.slice(0, 2)).toUpperCase(), col = groups?.[s.name] ? groupCol(L, groups, groups[s.name]!) : s.dataset === style.emphasis ? c.focus : c.dark, x = perW + 10 + r + j * step
      out.push(dot(markName(h.k, i, h.v!), x, y, r, col, `${row.per}, ${s.name}: ${fmt(p, h.v!, s.cells[i]!)}${unitShort(pr.unit)}`))
      if (r >= 9) out.push(text(`frr-code ${h.k} ${i}`, { x: x - r, y: y - 7, w: 2 * r, h: 14 }, code, K.small - 1, onFill(col, L), { align: 'ctr', bold: true, font: L.type.dataLabel.font }))
    })
    out.push(text(`frr-label ${i}`, { x: W - 46, y: y - 9, w: 46, h: 18 }, String(row.hit.length), K.val, L.color.ink, { align: 'r', bold: true, font: L.type.dataLabel.font }))
  })
  return out
}

/** Four proportional squares meeting at a thin cross (u10): areas to one scale, the value inside, the name outside. */
function crossSquares(g: G): Mark[] {
  const { pr, p, W, H, L } = g, s = pr.series[0]!, c = chartPalette(L)
  if (pr.categories.length !== 4 || s.values.some((v) => v == null || v <= 0)) return squaresChart(g)
  const out: Mark[] = [], mx = Math.max(...s.values.map((v) => v!)), side0 = Math.min(W / 2 - 14, H / 2 - 40), cx = W / 2, cy = H / 2, cols = (L as any).dark ? ['#FFFFFF', c.accent, c.focus === c.accent ? vividAt((L as any).primary ?? L.color.navy, 0.14) : c.focus, tint(c.accent, 0.45)] : [c.dark, c.accent, c.focus, c.accentSoft]
  pr.categories.forEach((cat, i) => {
    const v = s.values[i]!, sd = side0 * Math.sqrt(v / mx), left = i % 2 === 0, up = i < 2, x = left ? cx - 5 - sd : cx + 5, y = up ? cy - 5 - sd : cy + 5, t = `${fmt(p, v, s.cells[i]!)}${unitShort(pr.unit)}`
    out.push(rect(markName(0, i, v), { x, y, w: sd, h: sd }, cols[i]!, `${cat}: ${t}`))
    const fits = sd > lw(t, K.val + 2) + 10
    out.push(text(`frr-label 0 ${i}`, { x: fits ? x : left ? x - 70 : x + sd + 4, y: y + sd / 2 - 10, w: fits ? sd : 66, h: 20 }, t, K.val + 2, fits ? onFill(cols[i]!, L) : L.color.ink, { align: fits ? 'ctr' : left ? 'r' : 'l', font: L.type.dataLabel.font }))
    out.push(text(`frr-cat ${i}`, { x: left ? x + sd - 150 : x, y: up ? y - 22 : y + sd + 5, w: 150, h: 18 }, cat, K.cat, L.color.ink, { align: left ? 'r' : 'l', font: L.type.body.font }))
  })
  out.push(path('frr-cross', [[[cx, cy - side0 - 12], [cx, cy + side0 + 12]], [[cx - side0 - 12, cy], [cx + side0 + 12, cy]]], (L as any).dark ? '#B4BCC4' : L.color.muted, 1))
  return out
}

/** Nested circles (C4; u12): per entity, the later value as a solid circle and the earlier one as a paper circle inside it,
 *  both resting on the same bottom point, so the growth reads as the ring between them; the ratio later/earlier written
 *  large in the serif above. Areas are proportional to the values across all panels. */
function nestedChart(g: G): Mark[] {
  const { pr, p, W, H, L } = g, out: Mark[] = [], [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]], n = pr.categories.length, c = chartPalette(L)
  const all = [...A.values, ...B.values].filter((v): v is number => v != null && v > 0), mx = Math.max(...all, 1e-9)
  const cw = W / n, headH = PX(K.big) * 1.4 + 58, R0 = Math.min(cw * 0.42, (H - headH - 44) / 2)
  const circle = (cx: number, cy: number, r: number) => Array.from({ length: 97 }, (_, k) => [cx + r * Math.cos((2 * Math.PI * k) / 96), cy + r * Math.sin((2 * Math.PI * k) / 96)] as [number, number])
  pr.categories.forEach((cat, i) => {
    const a = A.values[i], b = B.values[i], cx = cw * (i + 0.5), bottom = H - 10
    out.push(text(`frr-cat ${i}`, { x: cx - cw / 2 + 6, y: 28, w: cw - 12, h: 20 }, cat, K.cat, L.color.ink, { align: 'ctr', bold: true, font: L.type.body.font }))
    if (a == null || b == null || a <= 0 || b <= 0) { out.push(axisText(g, `frr-gap ${i}`, { x: cx - 50, y: bottom - 30, w: 100, h: 14 }, 'no value', 'ctr')); return }
    const ro = R0 * Math.sqrt(Math.max(a, b) / mx), ri = R0 * Math.sqrt(Math.min(a, b) / mx), outerIsB = b >= a
    const fo = outerIsB ? c.accent : (L as any).dark ? '#FFFFFF' : c.rest, fiC = outerIsB ? ((L as any).dark ? '#FFFFFF' : L.color.paper) : c.accent
    const mk = (si: number, v: number, r: number, fill: string) => ({ ...path(markName(si, i, v), [circle(cx, bottom - r, r)], fill, 0.01, false, `${cat}, ${pr.series[si]!.name}: ${fmt(p, v, pr.series[si]!.cells[i]!)}${unitShort(pr.unit)}`), fill, closed: true } as Mark)
    out.push(mk(outerIsB ? 1 : 0, outerIsB ? b : a, ro, fo), mk(outerIsB ? 0 : 1, outerIsB ? a : b, ri, fiC))
    const tO = `${fmt(p, outerIsB ? b : a, (outerIsB ? B : A).cells[i]!)}${unitShort(pr.unit)}`, tI = `${fmt(p, outerIsB ? a : b, (outerIsB ? A : B).cells[i]!)}${unitShort(pr.unit)}`
    out.push(text(`frr-label ${outerIsB ? 1 : 0} ${i}`, { x: cx - ro, y: bottom - 2 * ro + Math.max(6, (ro - ri) * 0.55) - 10, w: 2 * ro, h: 20 }, tO, K.val, onFill(fo, L), { align: 'ctr', font: L.type.dataLabel.font }))
    out.push(text(`frr-label ${outerIsB ? 0 : 1} ${i}`, { x: cx - ri, y: bottom - ri - 10, w: 2 * ri, h: 20 }, tI, K.val, onFill(fiC, L), { align: 'ctr', font: L.type.dataLabel.font }))
    const ratio = `~${(b / a).toFixed(1).replace(/\.0$/, '')}x`
    out.push(text(`frr-label ratio ${i}`, { x: cx - cw / 2, y: 48, w: cw, h: PX(K.big) * 1.3 }, ratio, K.big, c.accent, { align: 'ctr', bold: true, font: serif(L) }), text(`frr-label caption ${i}`, { x: cx - cw / 2, y: 48 + PX(K.big) * 1.3, w: cw, h: 18 }, `its ${A.name} level`, K.cat, L.color.ink, { align: 'ctr', font: L.type.body.font }))
  })
  // a key in words: which circle is which period
  out.push(rect('frr-key b', { x: W - 260, y: 2, w: 12, h: 12 }, c.accent), text('frr-key b text', { x: W - 242, y: 0, w: 110, h: 18 }, B.name, K.small, L.color.ink, { font: L.type.caption.font }))
  out.push({ ...rect('frr-key a', { x: W - 120, y: 2, w: 12, h: 12 }, (L as any).dark ? '#FFFFFF' : L.color.paper), stroke: L.color.muted, strokeW: 1 } as Mark, text('frr-key a text', { x: W - 102, y: 0, w: 100, h: 18 }, A.name, K.small, L.color.ink, { font: L.type.caption.font }))
  return out
}

/** Stacked area over time (a stacked or 100% column request with form 'area'): bands in the part colours, named at the right
 *  end. Every value is a named dot on its band's upper edge. Negative or missing values fall back to stacked columns. */
function areaChart(g: G): Mark[] {
  const { pr, p, W, H, L, spec, style } = g, n = pr.categories.length, m = pr.series.length, c = chartPalette(L)
  if (pr.shape !== 'time' || n < 2 || pr.series.some((s) => s.values.some((v) => v == null || v < 0))) return stackedChart(g)
  const out: Mark[] = [], pct = spec.subtype === 'percent', tot = pr.categories.map((_, i) => pr.series.reduce((a, s) => a + s.values[i]!, 0))
  if (pct && tot.some((t) => t <= 0)) return stackedChart(g)
  const fi = style.emphasis ? pr.series.findIndex((s) => s.dataset === style.emphasis) : -1
  const ordered = pr.series.every((q) => (p.datasets[q.dataset ?? ''] as any)?.measure?.bucket) // shares of ordered buckets: dark to light
  const cols = ordered ? rampColors(L, m) : fi >= 0 ? pr.series.map((_, k) => (k === fi ? c.focus : k % 2 ? c.rest2 : c.rest)) : partColors(L, m)
  const ents = new Set(pr.series.map((s) => (s.dataset ? p.datasets[s.dataset]?.entity : s.name)))
  const nameOf = (s: Projected['series'][0]) => { const d = s.dataset ? p.datasets[s.dataset] : undefined, b = (d as any)?.measure?.bucket?.label as string | undefined; return b ? b.charAt(0).toUpperCase() + b.slice(1) : ents.size === 1 && d?.title?.includes(' · ') ? d.title.split(' · ').slice(1).join(' · ') : s.name }
  const endT = (si: number) => { const s = pr.series[si]!, v = s.values[n - 1]!; return `${nameOf(s)}  ${pct ? `${Math.round((100 * v) / tot[n - 1]!)}%` : `${fmt(p, v, s.cells[n - 1]!)}${unitShort(pr.unit)}`}` }
  // the colour key stands above the areas, in their order from the top (u01); the ends carry the latest values only
  const keyH = keyRow(out, L, W, pr.series.map((s, si) => [nameOf(s), cols[si]!] as [string, string]).reverse())
  const endV = (si: number) => endT(si).split('  ').at(-1)!
  const rw = Math.max(...pr.series.map((_, si) => lw(endV(si), K.val, true))) + 18, x0 = 22, x1 = W - rw, y0 = keyH + (pct ? 10 : 34), y1 = H - 30
  const sy = scale(0, pct ? 100 : Math.max(...tot) * 1.04, y1, y0), sx = (i: number) => x0 + (i * (x1 - x0)) / (n - 1)
  const base = new Array(n).fill(0) as number[], mids: number[] = []
  pr.series.forEach((s, si) => {
    const lo = base.slice(); s.values.forEach((v, i) => { base[i]! += pct ? (100 * v!) / tot[i]! : v! })
    const ring = [...base.map((v, i) => [sx(i), sy(v)] as [number, number]), ...lo.map((v, i) => [sx(i), sy(v)] as [number, number]).reverse()]
    out.push({ ...path(`frr-area ${si}`, [[...ring, ring[0]!]], L.color.paper, 1), fill: cols[si]!, closed: true } as Mark)
    s.values.forEach((v, i) => out.push(dot(markName(si, i, v!), sx(i), sy(base[i]!), 1, cols[si]!, `${nameOf(s)}, ${pr.categories[i]}: ${fmt(p, v!, s.cells[i]!)}${unitShort(pr.unit)}`)))
    mids.push((sy(base[n - 1]!) + sy(lo[n - 1]!)) / 2)
    const t0 = pct ? `${Math.round(base[0]! - lo[0]!)}%` : fmt(p, s.values[0]!, s.cells[0]!), room = Math.abs(sy(base[0]!) - sy(lo[0]!))
    if (room > 20) out.push(text(`frr-label ${si} 0`, { x: x0 + 10, y: (sy(base[0]!) + sy(lo[0]!)) / 2 - 9, w: 60, h: 18 }, t0, K.val, onFill(cols[si]!, L), { bold: si === fi, font: L.type.dataLabel.font }))
    if (si === fi && pct && room > 30) { const z = `${Math.round((100 * s.values[n - 1]!) / tot[n - 1]!)}%`, k = Math.floor(n / 2); out.push(text('frr-label focus change', { x: sx(k) - 120, y: (sy(base[k]!) + sy(lo[k]!)) / 2 - 11, w: 240, h: 22 }, `${t0} → ${z}`, 14, onFill(cols[si]!, L), { align: 'ctr', bold: true, font: serif(L) })) }
    if (si === fi && !pct && room > 30) { const ch = `${fmt(p, s.values[n - 1]! - s.values[0]!, s.cells[0]!, true)} ${deltaUnit(pr.unit)} since ${pr.categories[0]}`, k = Math.floor(n / 2); out.push(text('frr-label focus change', { x: sx(k) - 120, y: (sy(base[k]!) + sy(lo[k]!)) / 2 - 12, w: 240, h: 24 }, ch, 14, onFill(cols[si]!, L), { align: 'ctr', bold: true, font: serif(L) })) }
  })
  const ys = spread(mids, PX(K.val) * 1.35, y0, y1)
  pr.series.forEach((_, si) => out.push(text(`frr-series ${si}`, { x: x1 + 10, y: ys[si]! - 9, w: rw - 8, h: 18 }, endV(si), K.val, L.color.ink, { bold: si === fi, font: L.type.dataLabel.font })))
  const every = Math.max(1, Math.ceil(n / 8))
  if (!pct) pr.categories.forEach((_, i) => { if (i % every === 0 || i === n - 1) out.push(text(`frr-label total ${i}`, { x: sx(i) - 32, y: sy(tot[i]!) - 22, w: 64, h: 18 }, fmt(p, tot[i]!, pr.series[0]!.cells[i]!), K.val, L.color.ink, { align: 'ctr', bold: true, font: L.type.dataLabel.font })) })
  pr.categories.forEach((t, i) => { if (i % every === 0 || i === n - 1) out.push(text(`frr-cat ${i}`, { x: sx(i) - 30, y: y1 + 8, w: 60, h: 18 }, t, K.cat, L.color.ink, { align: 'ctr', font: L.type.body.font })) })
  out.push(path('frr-baseline', [[[x0, y1], [x1, y1]]], L.color.ink, 1))
  return out
}

/** Then-and-now scatter (a two-period dumbbell request with form 'quadrant'): earlier value across, later value up, on one
 *  scale, with the line of no change; above it the value rose. Both values are named marks at the entity's point. */
function quadrantChart(g: G): Mark[] {
  const { pr, p, W, H, L } = g, out: Mark[] = [], [A, B] = pr.series as [Projected['series'][0], Projected['series'][0]], c = chartPalette(L), fe = focusEntity(g)
  const x0 = 48, y1 = H - 44, y0 = 26, side = Math.min(W - x0 - 130, y1 - y0), x1 = W - 150
  const d = domain([...A.values, ...B.values], false, 0.12), tk = niceTicks(d[0], d[1], 5), lo = Math.min(d[0], tk[0]!), hi = Math.max(d[1], tk.at(-1)!)
  const sx = scale(lo, hi, x0, x1), sy = scale(lo, hi, y1, y0)
  out.push({ ...path('frr-rise field', [[[x0, y1], [x0, y0], [x1, y0], [x0, y1]]], L.color.surface, 0.01), fill: L.color.surface, closed: true } as Mark, path('frr-no change', [[[x0, y1], [x1, y0]]], L.color.muted, 1, true))
  out.push(path('frr-axes', [[[x0, y0], [x0, y1], [x1, y1]]], L.color.ink, 1))
  for (const t of tk) { const s = String(t).replace('-', '−'); out.push(text(`frr-tick x${t}`, { x: sx(t) - 24, y: y1 + 4, w: 48, h: 16 }, s, K.small, L.color.ink, { align: 'ctr', font: L.type.axis.font }), text(`frr-tick y${t}`, { x: 0, y: sy(t) - 9, w: x0 - 8, h: 18 }, s, K.small, L.color.ink, { align: 'r', font: L.type.axis.font })) }
  out.push(text('frr-axis x', { x: x0, y: H - 20, w: x1 - x0, h: 18 }, A.name, K.small, L.color.ink, { align: 'ctr', bold: true, font: L.type.axis.font }), text('frr-axis y', { x: 0, y: 0, w: 120, h: 18 }, B.name, K.small, L.color.ink, { bold: true, font: L.type.axis.font }))
  out.push(text('frr-zone up', { x: x0 + 10, y: y0 + 2, w: 180, h: 18 }, 'Rose', K.small, L.color.muted, { font: L.type.axis.font }), text('frr-zone down', { x: x1 - 110, y: y1 - 22, w: 100, h: 18 }, 'Fell', K.small, L.color.muted, { align: 'r', font: L.type.axis.font }))
  const ok = pr.categories.map((_, i) => i).filter((i) => A.values[i] != null && B.values[i] != null), above = (i: number) => B.values[i]! >= A.values[i]!
  // names go left of the points that rose and right of those that fell, each side pushed apart on its own
  const place = new Map<number, number>()
  for (const up of [true, false]) { const g0 = ok.filter((i) => above(i) === up), q0 = spread(g0.map((i) => sy(B.values[i]!)), PX(K.val) * 1.3, y0, y1); g0.forEach((i, k) => place.set(i, q0[k]!)) }
  const ys = ok.map((i) => place.get(i)!)
  const bigs = new Set([...ok].sort((a, b) => Math.abs(B.values[b]! - A.values[b]!) - Math.abs(B.values[a]! - A.values[a]!)).slice(0, 3))
  ok.forEach((i, q) => {
    const x = sx(A.values[i]!), y = sy(B.values[i]!), f = pr.categories[i] === fe, up = above(i), ch = B.values[i]! - A.values[i]!, t = pr.categories[i]! + (f || bigs.has(i) ? `  ${fmt(p, ch, B.cells[i]!, true)} ${deltaUnit(pr.unit)}` : ''), lab = lw(t, K.val, f) + 4, tx = up ? x - 20 - lab : x + 18
    out.push(dot(markName(0, i, A.values[i]!), x, y, f ? 9 : 7, f ? c.focus : up ? c.dark : c.accent, `${t}, ${A.name}: ${fmt(p, A.values[i]!, A.cells[i]!)}`), dot(markName(1, i, B.values[i]!), x, y, f ? 9 : 7, f ? c.focus : up ? c.dark : c.accent, `${t}, ${B.name}: ${fmt(p, B.values[i]!, B.cells[i]!)}`))
    if (Math.abs(ys[q]! - y) > 4) out.push(path(`frr-leader ${i}`, [[[x, y], [x + (above(i) ? -14 : 14), ys[q]!]]], L.color.muted, 0.75))
    if (g.style.flags) flag(out, p, pr.categories[i]!, x - 12, y - 8, 24, 16) // the flag itself marks the point
    out.push(text(`frr-cat ${i}`, { x: tx, y: ys[q]! - 9, w: lab, h: 18 }, t, K.val, L.color.ink, { align: up ? 'r' : 'l', bold: f || bigs.has(i), font: L.type.body.font }))
  })
  const miss = pr.categories.filter((_, i) => !ok.includes(i))
  if (miss.length) out.push(axisText(g, 'frr-gap note', { x: x1 + 8, y: H - 14, w: W - x1 - 8, h: 12 }, `No value: ${miss.join(', ')}`))
  return out
}

const DRAW: Record<string, (g: G) => Mark[]> = { line: (g) => (g.style.form === 'dotRows' ? dotRows(g) : line(g)), bar: (g) => (g.style.form === 'downArrows' && !g.spec.subtype?.match(/stacked|percent/) ? downArrows(g) : g.style.form === 'iconBars' && !g.spec.subtype?.match(/stacked|percent/) ? iconBars(g) : g.style.form === 'dueBars' && (g.spec.subtype === 'stacked' || g.spec.subtype === 'percent') ? dueBars(g) : g.style.form === 'radar' && g.spec.subtype === 'percent' ? radarChart(g) : g.style.form === 'staggered' && g.spec.subtype === 'percent' ? staggeredChart(g) : g.style.form === 'halfgauge' && g.spec.subtype === 'percent' ? halfGauges(g) : g.style.form === 'heatTable' && g.spec.subtype === 'percent' ? heatTable(g) : g.style.form === 'gauge' && g.spec.subtype === 'percent' ? gaugeChart(g) : g.spec.subtype === 'stacked' || g.spec.subtype === 'percent' ? stackedChart(g) : g.style.form === 'rings' ? ringsChart(g) : g.style.form === 'cross' ? crossSquares(g) : g.style.form === 'squares' ? squaresChart(g) : rankBar(g)), column: (g) => (g.style.form === 'panels' && g.spec.subtype === 'stacked' && g.pr.periods?.length === 2 ? stackedPanels(g) : g.style.form === 'panels' && !stacked(g.spec) ? panelsChart(g) : g.style.form === 'area' && stacked(g.spec) ? areaChart(g) : g.spec.subtype === 'stacked' || g.spec.subtype === 'percent' ? stackedChart(g) : groupedChart(g)), multiples: multiplesChart, yield_curve: yieldChart, heatmap: heatmapChart, waterfall, doughnut: (g) => (g.style.form === 'opened' ? openedColumn(g) : g.style.form === 'treemap' ? treemapChart(g) : doughnut(g)), slope: slopeChart, dot: (g) => dotChart(g, false), lollipop: (g) => dotChart(g, true), range: rangeChart, rating_timeline: ratingChart, dumbbell: (g) => (g.style.form === 'pairs' ? pairsChart(g) : g.style.form === 'barTable' ? barTable(g) : g.style.form === 'changeBars' ? changeBars(g) : g.style.form === 'arrows' ? arrowsChart(g) : g.style.form === 'quadrant' ? quadrantChart(g) : g.style.form === 'nested' ? nestedChart(g) : g.style.form === 'rankTable' ? rankTable(g) : g.style.form === 'delta' ? deltaColumns(g) : g.style.form === 'benchList' ? benchList(g) : dumbbell(g)) }

/** What each colour of a drawing's data marks means, read from the marks themselves: one entry per colour. Empty when there is
 *  one colour, or when the drawing already explains itself (its own key, or names set directly at the marks' ends). */
export function colourKey(g: G, marks: Mark[]): [string, string][] {
  if (g.style.form === 'squares' && g.pr.categories.length <= 2) return [] // both names stand under their squares
  if (g.style.mini || g.style.spark || g.style.form === 'cross' || g.style.form === 'heatTable' || g.style.form === 'downArrows' || g.style.form === 'iconBars' || g.style.form === 'dotRows' || marks.some((m) => /^frr-(key|series) /.test(m.name) || /^frr-(colhead|rowhead) /.test(m.name))) return []
  const by = new Map<string, { s: Set<number>; c: Set<number> }>()
  for (const m of marks) {
    const q = /^frr-mark (\d+) (\d+) /.exec(m.name)
    if (!q) continue
    const raw = [(m as any).fill, (m as any).stroke].find((v) => typeof v === 'string' && v !== 'none') as string | undefined
    if (!raw) continue // a text mark
    const col = raw.toUpperCase(), e = by.get(col) ?? { s: new Set<number>(), c: new Set<number>() }
    e.s.add(+q[1]!); e.c.add(+q[2]!); by.set(col, e)
  }
  const inc = marks.find((m) => /^frr-delta (increment|ghost)/.test(m.name)) as any
  if (inc) return [['Level', [...by.keys()][0]!], [inc.name.includes('ghost') ? `Decrease since ${g.pr.series[0]!.name}` : `Increase since ${g.pr.series[0]!.name}`, inc.name.includes('ghost') ? inc.stroke : inc.fill]]
  if (by.size < 2) return []
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1), es = [...by.entries()], all = new Set(es.flatMap(([, e]) => [...e.c])).size
  const oneSeries = es.every(([, e]) => e.s.size === 1) && new Set(es.map(([, e]) => [...e.s][0])).size === es.length
  if (oneSeries) return es.map(([col, e]) => [cap(g.pr.series[[...e.s][0]!]?.name ?? ''), col])
  const fe = g.style.emphasis ? g.p.datasets[g.style.emphasis]?.entity : undefined
  // a focus against the rest: the rest may use more than one shade
  const single = es.filter(([, e]) => e.c.size === 1)
  if (es.length === 2 && single.length && all > 1) { const [fc, f] = single.find(([, e]) => g.pr.categories[[...e.c][0]!] === fe) ?? single[0]!, o = es.find(([c2]) => c2 !== fc)!; return [[cap(g.pr.categories[[...f.c][0]!] ?? ''), fc], ['Others', o[0]]] }
  if (single.length === es.length && es.length <= 8) return es.map(([col, e]) => [cap(g.pr.categories[[...e.c][0]!] ?? ''), col])
  return []
}
/** Every drawing explains its colours (rule, ST-style): the key is added above it, the drawing set lower to make room. */
function withKey(g: G, draw: (g: G) => Mark[]): Mark[] {
  const first = draw(g), key = colourKey(g, first)
  if (!key.length || g.H < 150) return first
  const head: Mark[] = [], h = keyRow(head, g.L, g.W, key) + 4
  const dy = (m: Mark): Mark => (m.kind === 'path' ? { ...m, box: { ...m.box, y: m.box.y + h }, paths: m.paths.map((r) => r.map(([x, y]) => [x, y + h] as [number, number])) } : { ...m, box: { ...m.box, y: m.box.y + h } }) as Mark
  return [...head, ...draw({ ...g, H: g.H - h }).map(dy)]
}

/** The designed drawing of a spec, or null when the design engine doesn't draw this family. */
export function designedLayout(p: Project, spec: VizSpec, pr: Projected, size: Size, style: ElementStyle): Mark[] | null {
  if (!drawsDesigned(spec, style)) return null
  if (spec.family === 'line' && pr.shape !== 'time') return null
  if (spec.family === 'bar' && !stacked(spec) && (pr.shape !== 'cross' || pr.series.length !== 1)) return null
  if (spec.family === 'waterfall' && !pr.kinds) return null
  if (spec.family === 'slope' && pr.series.length !== 2) return null
  if ((spec.family === 'dot' || spec.family === 'lollipop') && (pr.shape !== 'cross' || pr.series.length !== 1)) return null
  if (spec.family === 'range' && pr.series.length !== 3) return null
  if (spec.family === 'rating_timeline' && !pr.ratings?.length) return null
  if (spec.family === 'yield_curve' && !pr.tenors) return null
  if (spec.family === 'heatmap' && !pr.grid) return null
  if (spec.family === 'dumbbell' && pr.series.length !== 2) return null
  const g: G = { p, spec, pr, W: size.w, H: size.h, L: languageOf(style.lang), style }
  const round = (b: Mark['box']) => ({ x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, w: Math.round(b.w * 10) / 10, h: Math.round(b.h * 10) / 10 })
  return withKey(g, DRAW[spec.family]!).map((m) => ({ ...m, box: round(m.box) }))
}
