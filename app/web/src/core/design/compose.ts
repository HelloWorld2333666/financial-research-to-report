// Compositions (PD2): visual arrangements of a slide's semantic objects in a visual language. The design spec says
// WHAT the slide holds (headline, focal figure, evidence chart, supporting points, footnote); a composition decides
// WHERE and HOW LARGE, on a 12-column grid, with every text box measured in its real typeface. Five kinds, each with
// parameters (side, chart share, emphasis): an evidence rail, a statement column, a wide chart, figure bands and a
// lead with a dark panel. They are arrangements, not filled templates: the objects decide what is drawn.
import type { FontMetricsProvider } from '@genoffice/pptx-render'
import type { DesignObject, DesignText, SlideDesign } from './spec'
import { deepOf, languageOf, vividAt, type Language, type TypeRole } from './language'
import { H, lineCount, W, type Box, type Laid } from './layout'
import { MOTIFS } from './motifs'
import { patternBox, patternMarks } from './patterns'
import { iconMarks, mapMarks, picture, projector, TREND_ICON, type Treatment } from './assets'
import { chartPalette } from './charts'
const onDarkFill = (h: string) => { const n = parseInt(h.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 160 }
const tintHex = (h: string, t: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) + (255 - parseInt(h.slice(i, i + 2), 16)) * t).toString(16).padStart(2, '0')).join('')

const px = (pt: number) => (pt * 96) / 72
const textOf = (o: DesignObject) => (o.kind === 'text' ? [o.text, ...(o.items ?? [])].filter((t) => t.text).map((t) => t.text).join('\n') : '')
const itemsOf = (o: DesignObject): DesignText[] => (o.kind === 'text' ? (o.items?.length ? o.items : [o.text]) : [])

export interface ComposedLaid extends Laid {
  /** the type role each text object is set in (build.ts styles it from the language) */
  roles: Record<string, keyof Language['type']>
  language: Language
  /** the slide background when the composition sets one (a divider is navy); otherwise the language's paper */
  background?: string
}

export function composeLayout(d: SlideDesign, m: FontMetricsProvider): ComposedLaid {
  const L = languageOf(d.language), c = d.layout.composition!, P = c.params ?? {}
  const M = L.frame.margin, G = 28, colW = (W - 2 * M - 11 * G) / 12, cols = (n: number) => n * colW + (n - 1) * G
  const boxes: Record<string, Box> = {}, sizes: Record<string, number> = {}, roles: Record<string, keyof Language['type']> = {}, decor: Laid['decor'] = [], notes: string[] = []
  const of = (pred: (o: DesignObject) => boolean) => d.objects.filter(pred)
  const one = (pred: (o: DesignObject) => boolean) => d.objects.find(pred)
  /** line height from the face's own metrics (a serif's ascenders and descenders are taller than a sans's) */
  const lineH = (t: TypeRole) => m.metrics({ fontFamily: t.font, fontSizePx: px(t.pt), bold: !!t.bold, italic: false }).lineHeight * ((t.lineSpacing ?? 100) / 100)
  const height = (text: string, t: TypeRole, w: number, paras = 1, gapPt = 0) => {
    const lines = lineCount(m, t.font, text, t.pt, w, !!t.bold || /Semibold/.test(t.font))
    // plus a quarter of the type size: the renderer's line model sets the first and last lines a little looser
    return Math.ceil(lines * lineH(t) + Math.max(0, paras - 1) * px(gapPt) + px(t.pt) * 0.25 + 2)
  }
  /** set a text object in a role at a box whose height is measured */
  const setText = (o: DesignObject, role: keyof Language['type'], x: number, y: number, w: number, gapPt = 6) => {
    // a bold lead-in ("France rose.") is part of the first line: measure it, and the block in bold to be safe
    const items = itemsOf(o), lead = items[0]?.lead ? items[0].lead + ' ' : '', t0 = L.type[role], t = lead ? { ...t0, bold: true } : t0
    const h = height(lead + items.map((i) => i.text).join('\n'), t, w, items.length, gapPt)
    boxes[o.id] = { x, y, w, h }; sizes[o.id] = t.pt; roles[o.id] = role
    return y + h
  }
  /** a figure (kpi) as value + caption (+ context), measured */
  const setFigure = (o: DesignObject, role: keyof Language['type'], x: number, y: number, w: number) => {
    if (o.kind !== 'kpi') return y
    const v = L.type[role], cap = L.type.caption
    // a long figure ("13,676.7 US$/t") may wrap in a narrow column: measure its lines instead of assuming one
    const vl = Math.max(1, lineCount(m, v.font, o.value.text, v.pt, w, !!v.bold))
    const h = Math.ceil(lineH(v) * 1.04 * vl) + 4 + height(o.label, cap, w) + (o.context ? height(o.context.text, L.type.bodySmall, w) + 4 : 0) + 4
    boxes[o.id] = { x, y, w, h }; sizes[o.id] = v.pt; roles[o.id] = role
    return y + h
  }
  const rule = (id: string, b: Box, fill: string) => decor.push({ id, kind: 'rule', box: b, fill })
  // ---- visual assets (assets.ts): pictures, icons and maps; a missing asset is reported, never silently replaced
  /** a picture in a box: a photograph cropped to it (cover), a logo or flag fitted in it (centred, or at its left) */
  const pic = (id: string, key: string, b: Box, o: { fit?: 'cover' | 'contain'; focus?: [number, number]; treatment?: Treatment[]; align?: 'left' | 'center' } = {}) => {
    const r = picture(key, b.w, b.h, { fit: o.fit, focus: o.focus, treatment: o.treatment, L })
    if (!r) { notes.push(`${id}: asset ${key} is not loaded`); return null }
    const box = { x: o.align === 'left' ? b.x : b.x + (b.w - r.w) / 2, y: b.y + (b.h - r.h) / 2, w: r.w, h: r.h }
    decor.push({ id: `pic-${id}`, kind: 'asset', box, dataUrl: r.dataUrl, descr: r.descr })
    return box
  }
  /** a line icon as an editable vector shape */
  const icon = (id: string, key: string, b: Box, color: string) => {
    const mk = iconMarks(key, b, color)
    if (!mk) { notes.push(`${id}: icon ${key} is not loaded`); return }
    decor.push({ id: `icon-${id}`, kind: 'graphic', box: b, marks: mk, name: `frr-icon ${key.slice(5)}` })
  }
  /** an icon centred in a filled disc */
  const disc = (id: string, key: string, b: Box, fill: string, color: string) => {
    decor.push({ id: `disc-${id}`, kind: 'badge', box: b, fill, text: '' })
    const k = b.w * 0.56
    icon(id, key, { x: b.x + (b.w - k) / 2, y: b.y + (b.h - k) / 2, w: k, h: k }, color)
  }
  /** an identifier at an object's left: a flag (4:3) or an icon */
  // a trend disc (u13 callouts, library waterfall annotations): a solid disc with a white arrow; up in the accent, down
  // in the alert tint, flat in grey
  const markAt = (id: string, key: string, x: number, y: number, size = 28) => {
    if (key.startsWith('trend:')) {
      const dir = key.slice(6), cp = chartPalette(L), fill = dir === 'up' ? cp.accent : dir === 'down' ? tintHex((L as any).alert ?? '#B4232F', 0.12) : '#9AA1A9'
      return disc(`mark-${id}`, `icon:${TREND_ICON[dir] ?? 'arrow-right'}`, { x, y: y - 3, w: size + 4, h: size + 4 }, fill, '#FFFFFF')
    }
    return key.startsWith('flag:') ? pic(`mark-${id}`, key, { x, y, w: size, h: size * 0.75 }, { fit: 'contain', align: 'left' }) : icon(`mark-${id}`, key, { x, y, w: size, h: size }, L.color.navy)
  }
  const MARK = 40
  const markOf = (o: DesignObject) => (o as any).mark as string | undefined
  /** a map as editable shapes in a box; the text and figures anchored to it set on paper cards beside their points */
  const placeMap = (o: DesignObject, b: Box) => {
    if (o.kind !== 'map') return
    boxes[o.id] = b
    const mk = mapMarks(o.map, b, L)
    if (!mk) { notes.push(`${o.id}: map geometry is not loaded`); return }
    decor.push({ id: `map-${o.id}`, kind: 'graphic', box: b, marks: mk, name: `frr-map ${o.id}`, descr: 'map: Natural Earth country geometry (public domain), drawn as editable shapes' })
    const P = projector(o.map.view, b), dark = o.map.theme === 'dark'
    // value bubbles (DESIGN-DEVICES C2, u10): a figure pinned with `bubble` gets a circle whose area is proportional to its
    // own bound value (the figure shown, so the size can never disagree with the number), the figure set inside it
    const pinned = d.objects.filter((x) => (x as any).anchor?.map === o.id)
    const numOf = (a: DesignObject) => { const t = a.kind === 'kpi' ? (a.value.numbers?.[0]?.text ?? a.value.text) : ''; const m0 = /−?-?[\d,]+(\.\d+)?/.exec(t); return m0 ? Math.abs(Number(m0[0].replace(/[−,]/g, (c0) => (c0 === '−' ? '-' : '')))) : NaN }
    const bub = pinned.filter((a) => a.kind === 'kpi' && (a as any).anchor.bubble && Number.isFinite(numOf(a))), vmax = Math.max(...bub.map(numOf), 1e-9), Rmax = Math.min(b.w, b.h) * 0.16
    const cp = chartPalette(L)
    for (const a of bub) {
      const an = (a as any).anchor, [px0, py0] = P(an.lon, an.lat), r = Math.max(10, Rmax * Math.sqrt(numOf(a) / vmax))
      if (px0 < b.x || px0 > b.x + b.w || py0 < b.y || py0 > b.y + b.h) { notes.push(`${a.id}: its point is outside the map; widen the view`); continue }
      const ring = Array.from({ length: 97 }, (_, k) => [px0 + r * Math.cos((2 * Math.PI * k) / 96), py0 + r * Math.sin((2 * Math.PI * k) / 96)] as [number, number])
      decor.push({ id: `bubble-${a.id}`, kind: 'graphic', box: { x: px0 - r, y: py0 - r, w: 2 * r, h: 2 * r }, marks: [{ kind: 'path', name: `frr-bubble ${a.id}`, paths: [ring], box: { x: px0 - r, y: py0 - r, w: 2 * r, h: 2 * r }, stroke: cp.accent, width: 2 } as any], name: `frr-bubble ${a.id}` } as any)
      // the figure inside a bubble large enough for it, its name under the circle; otherwise a card beside the point
      if (r >= 44 && a.kind === 'kpi') {
        const t = L.type.cellFigure, fw = m.measure(a.value.text, { fontFamily: t.font, fontSizePx: px(t.pt), bold: !!t.bold, italic: false }) + 8
        const cw0 = m.measure(a.label, { fontFamily: L.type.caption.font, fontSizePx: px(L.type.caption.pt), bold: false, italic: false }) + 8, w = Math.max(fw, cw0)
        setFigure(a, 'cellFigure', px0 - fw / 2, py0 - lineH(t) * 0.62, w); (a as any).__inBubble = true
      }
    }
    for (const a of pinned) {
      if ((a as any).__inBubble) continue
      const an = (a as any).anchor as { lon: number; lat: number; w?: number; side?: 'left' | 'right' }, [px0, py0] = P(an.lon, an.lat), w = an.w ?? 200
      const x = an.side === 'left' ? px0 - 16 - w : px0 + 16
      if (a.kind === 'kpi') setFigure(a, 'cellFigure', x + 12, py0 - 12, w - 24); else setText(a, 'bodySmall', x + 12, py0 - 10, w - 24)
      const bb = boxes[a.id]!
      // keep the card on the map
      const dx = Math.min(0, b.x + b.w - 8 - (bb.x + bb.w + 12)) + Math.max(0, b.x + 8 - (bb.x - 12)), dy = Math.min(0, b.y + b.h - 8 - (bb.y + bb.h + 8)) + Math.max(0, b.y + 8 - (bb.y - 10))
      bb.x += dx; bb.y += dy
      decor.push({ id: `pin-card-${a.id}`, kind: 'card', box: { x: bb.x - 12, y: bb.y - 10, w: bb.w + 24, h: bb.h + 18 }, fill: dark ? L.color.navyDeep : L.color.paper, stroke: dark ? '#2C6580' : L.color.hair })
      decor.push({ id: `pin-edge-${a.id}`, kind: 'rule', box: { x: bb.x - 12, y: bb.y - 10, w: 3, h: bb.h + 18 }, fill: L.color.navy })
    }
  }

  // ---- frame: masthead band (navy, gold line), section label, footnote with a hairline above it
  const mast = one((o) => o.kind === 'shape' && o.role === 'masthead'), mh = L.frame.masthead?.height ?? 0
  if (mast && L.frame.masthead) {
    boxes[mast.id] = { x: 0, y: 0, w: W, h: mh }
    rule('mast-line', { x: 0, y: mh, w: W, h: L.frame.masthead.rule }, L.color.gold)
  }
  const section = one((o) => o.kind === 'text' && o.role === 'section')
  const ruled = L.frame.chrome === 'rule'
  // band chrome: the section label sits in the masthead; rule chrome: a small tracker above the title
  const showTracker = !ruled || L.frame.tracker !== false
  if (section && showTracker) setText(section, ruled ? 'tracker' : 'section', M, ruled ? 24 : Math.round((mh - px(L.type.section.pt) * 1.2) / 2), cols(9))
  const source = one((o) => o.kind === 'text' && o.role === 'source')
  let footTop = H - L.frame.bottom
  if (source) {
    const h = height(textOf(source), L.type.footnote, W - 2 * M)
    footTop = H - 18 - h
    boxes[source.id] = { x: M, y: footTop, w: W - 2 * M, h }; sizes[source.id] = L.type.footnote.pt; roles[source.id] = 'footnote'
    rule('foot-line', { x: M, y: footTop - 10, w: W - 2 * M, h: 0.75 }, L.color.hair)
    footTop -= 10
  }
  const top0 = mh + (L.frame.masthead ? 34 : ruled && L.frame.tracker === false ? 34 : 48)

  const headline = one((o) => o.kind === 'text' && o.role === 'headline')!
  const stand = one((o) => o.kind === 'text' && o.role === 'standfirst')
  const kicker = one((o) => o.kind === 'text' && o.role === 'kicker')
  /** headline (two lines at most, else the smaller headline size) and standfirst, from y within width w */
  const header = (x: number, y: number, w: number, maxLines = 2, standW = w) => {
    if (kicker) y = setText(kicker, 'kicker', x, y, w) + 8
    let role: keyof Language['type'] = 'headline'
    const lines = lineCount(m, L.type.headline.font, textOf(headline), L.type.headline.pt, w, true)
    if (lines > maxLines) role = 'headlineSmall'
    if (lineCount(m, L.type[role].font, textOf(headline), L.type[role].pt, w, true) > maxLines + 1) notes.push('the headline runs long; shorten it')
    y = setText(headline, role, x, y, w)
    if (stand) y = setText(stand, 'standfirst', x, y + 8, standW)
    return y
  }
  const primary = one((o) => o.kind === 'viz' && o.role === 'primary')
  const chartLabel = (o: DesignObject | undefined) => o && one((x) => x.kind === 'text' && x.role === 'label' && x.group === (o as any).group && !!(o as any).group)
  const placeChart = (o: DesignObject, b: Box) => {
    const lab = chartLabel(o)
    if (lab) { const y = setText(lab, 'chartHeading', b.x, b.y, b.w); b = { x: b.x, y: y + 10, w: b.w, h: b.h - (y + 10 - b.y) } }
    boxes[o.id] = b; return b
  }
  const heroes = of((o) => o.kind === 'kpi' && o.variant === 'hero'), stats = of((o) => o.kind === 'kpi' && (o.variant === 'stat' || !o.variant))
  const railNotes = of((o) => o.kind === 'text' && o.role === 'note' && !(o as any).group)

  /** a column of focal figure, gold rule, supporting figures and notes */
  const rail = (x: number, y: number, w: number, bottom: number, onDark = false) => {
    for (const h of heroes) { y = setFigure(h, 'hero', x, y, w) + 14; rule(`rail-rule-${h.id}`, { x, y, w: 44, h: 2 }, L.color.gold); y += 22 }
    for (const s of stats) { y = setFigure(s, 'heroSmall', x, y, w) + 18 }
    // notes sit at the foot of the rail, aligned with the chart's baseline, not under the figures
    let nb = bottom
    for (const n of [...railNotes].reverse()) { const h = height(textOf(n), L.type.bodySmall, w); if (nb - h > y + 12) { setText(n, 'bodySmall', x, nb - h, w); nb -= h + 10 } else notes.push(`${n.id}: no room in the rail`) }
    if (y > bottom) notes.push('the rail is taller than the content area')
    void onDark
    return y
  }

  /** a matrix: cells laid in a grid (relative column widths), an optional header row, hairlines between rows, figures
   *  and text centred vertically, charts filling their cell, badges in the first column */
  const matrix = (objs: DesignObject[], b: Box, slot?: string) => {
    // a slot may carry its own table shape (two tables on one slide: risks over a 2x2 of follow-ups)
    const mp = (slot && P.matrices?.[slot]) || P.matrix || { widths: [1], header: true }, sum = mp.widths.reduce((a, v) => a + v, 0), gap = 18
    const colX: number[] = [], colW: number[] = []
    let ax = b.x
    mp.widths.forEach((wv) => { const cw = ((b.w - gap * (mp.widths.length - 1)) * wv) / sum; colX.push(ax); colW.push(cw); ax += cw + gap })
    const cells = objs.filter((o) => (o as any).cell) as (DesignObject & { cell: { r: number; c: number; badge?: string } })[]
    const R = Math.max(...cells.map((o) => o.cell.r)) + 1
    const roleIn = (o: DesignObject, r: number): keyof Language['type'] => r === 0 && mp.header ? 'cellHead' : o.kind === 'text' && o.accent === 'focus' ? 'cellFigure' : 'cell'
    const textH = (o: DesignObject, r: number, w: number) => o.kind === 'text' ? height(itemsOf(o).map((i) => i.text).join('\n'), L.type[roleIn(o, r)], w, itemsOf(o).length, 3) : o.kind === 'kpi' ? Math.ceil(lineH(L.type.cellFigure)) + height(o.label, L.type.caption, w) + 4 : 0
    const badgeW = (o: DesignObject) => { const c = (o as any).cell; return c?.icon ? 44 : c?.badge || c?.flag ? 34 : 0 }
    const logos = cells.some((o) => o.cell.r === 0 && (o.cell as any).logo)
    const headH = mp.header ? Math.max(logos ? 40 : 0, ...cells.filter((o) => o.cell.r === 0).map((o) => textH(o, 0, colW[o.cell.c]!))) + 10 : 0
    // tiers calibrated to the references (u02 cards): deep, structure colour, vivid accent (white text), soft accent (ink text)
    const CP = chartPalette(L), CHIP = { 1: L.color.navyDeep, 2: L.color.navy, 3: CP.accent, 4: CP.accentSoft } as Record<number, string>
    const rows = R - (mp.header ? 1 : 0), rowH = (b.h - headH) / Math.max(1, rows)
    for (const o of cells) {
      const { r, c: ci } = o.cell, x0 = colX[ci]! + badgeW(o), w0 = colW[ci]! - badgeW(o)
      if (r === 0 && mp.header) {
        const h = textH(o, 0, w0), logo = (o.cell as any).logo as string | undefined
        setText(o, 'cellHead', x0, b.y + headH - 10 - h, w0)
        if (logo) { // logos at equal visual area (a stacked mark is taller than a wide wordmark), on the header baseline
          const r = picture(logo, 1000, 100, { fit: 'contain' }), asp = r ? r.w / r.h : 5, lh = Math.min(30, Math.max(16, Math.sqrt(2200 / asp)))
          pic(`logo-${o.id}`, logo, { x: x0, y: b.y + headH - 12 - lh, w: Math.min(w0, lh * asp), h: lh }, { fit: 'contain', align: 'left' })
        }
        continue
      }
      const top = b.y + headH + (r - (mp.header ? 1 : 0)) * rowH
      if (o.kind === 'viz') { boxes[o.id] = { x: x0, y: top + 12, w: w0, h: rowH - 24 }; continue }
      const h = Math.min(rowH - 8, textH(o, r, w0)), yy = top + (rowH - h) / 2
      if (o.kind === 'kpi') { setFigure(o, 'cellFigure', x0, yy, w0); continue }
      const chip = (o.cell as any).chip as number | undefined
      if (chip && o.kind === 'text') { // a pill as wide as its words, in the tier's tone (decoration under the text)
        const t = L.type.cell, tw0 = Math.min(w0, m.measure(itemsOf(o).map((i) => (i.lead ? i.lead + ' ' : '') + i.text).join(' '), { fontFamily: t.font, fontSizePx: px(t.pt), bold: true, italic: false }) + 6)
        const lines = Math.max(1, lineCount(m, t.font, itemsOf(o).map((i) => (i.lead ? i.lead + ' ' : '') + i.text).join(' '), t.pt, w0, true)), ph = Math.ceil(lineH(t) * lines) + 10 // the pill hugs the text lines, centred on them
        decor.push({ id: `chip-${o.id}`, kind: 'card', box: { x: x0 - 9, y: yy - 4, w: tw0 + 18, h: ph }, fill: CHIP[chip] ?? L.color.surface, round: true })
      }
      setText(o, roleIn(o, r), x0, yy, w0)
      const cf = (o.cell as any).flag as string | undefined, ci0 = (o.cell as any).icon as string | undefined, dark = (o as any).tone === 'onDark'
      if (cf) pic(`flag-${o.id}`, `flag:${cf.toLowerCase()}`, { x: colX[ci]!, y: top + rowH / 2 - 10, w: 26, h: 19.5 }, { fit: 'contain', align: 'left' })
      if (ci0) disc(`cell-${o.id}`, `icon:${ci0}`, { x: colX[ci]!, y: top + rowH / 2 - 17, w: 34, h: 34 }, dark ? L.color.goldSoft : L.color.navy, dark ? L.color.navyDeep : '#FFFFFF')
      if (o.cell.badge) decor.push({ id: `badge-${o.id}`, kind: 'badge', box: { x: colX[ci]! + 1, y: top + rowH / 2 - 13, w: 26, h: 26 }, text: o.cell.badge, ...(L.frame.panelMarker === 'line' ? { stroke: L.color.navy } : { fill: L.color.navy }) })
    }
    if (mp.header) rule('matrix-head-rule', { x: b.x, y: b.y + headH - 1, w: b.w, h: 1 }, (L.color.rule ?? L.color.ink))
    for (let i = 1; i < rows; i++) rule(`matrix-row-${i}`, { x: b.x, y: b.y + headH + i * rowH, w: b.w, h: 0.75 }, L.color.hair)
  }

  /** a decorative motif in a box, kept to its aspect, anchored to the box's foot (or top) */
  const asset = (o: { id: string; motif: string; place?: string; opacity?: number }, b: Box) => {
    const m = MOTIFS[o.motif]
    if (!m) { notes.push(`${o.id}: no motif "${o.motif}"`); return }
    const w = Math.min(b.w, (b.h * m.w) / m.h), h = (w * m.h) / m.w
    decor.push({ id: `asset-${o.id}`, kind: 'asset', box: { x: b.x + (b.w - w) / 2, y: o.place === 'top' ? b.y : b.y + b.h - h, w, h }, dataUrl: m.png, descr: `decorative motif "${o.motif}": ${m.provenance}` })
    boxes[o.id] = { x: 0, y: 0, w: 0, h: 0 }
  }
  /** a diagram: nodes (figures or text) on a grid in their cards; edges as native connectors: rightward and downward
   *  arrows, and feedback edges routed under the row with an upward arrowhead; edge labels are words, never figures */
  const diagram = (objs: DesignObject[], b: Box) => {
    const dg = P.diagram ?? { cols: 3, rows: 1, edges: [] }, gx = 112, gy = 56
    const nw = (b.w - gx * (dg.cols - 1)) / dg.cols, back = dg.edges.some((e) => e.back)
    // nodes as tall as their content needs (figure, label, context), never more than the slot allows
    const iconH = (o: DesignObject) => ((o as any).node?.icon ? 52 : 0)
    const need = Math.max(...objs.filter((o) => (o as any).node).map((o) => iconH(o) + (o.kind === 'kpi' ? Math.ceil(lineH(L.type.cellFigure)) + 10 + height(o.label, L.type.caption, nw - 36) + (o.context ? height(o.context.text, L.type.bodySmall, nw - 36) + 6 : 0) + 28 : 120)))
    const nh = Math.min(need, (b.h - (back ? 70 : 0) - gy * (dg.rows - 1)) / dg.rows)
    const at: Record<string, Box> = {}
    for (const o of objs) {
      const n = (o as any).node as { r: number; c: number } | undefined
      if (!n) continue
      const nb = { x: b.x + n.c * (nw + gx), y: b.y + n.r * (nh + gy), w: nw, h: nh }
      at[o.id] = nb
      // a tinted card with a structure-coloured head rule; an icon disc names the link before its figure
      decor.push({ id: `node-${o.id}`, kind: 'card', box: nb, fill: L.color.surface })
      decor.push({ id: `node-top-${o.id}`, kind: 'rule', box: { x: nb.x, y: nb.y, w: nb.w, h: 3 }, fill: L.color.navy })
      const ic = (o as any).node?.icon as string | undefined
      if (ic) disc(`node-${o.id}`, `icon:${ic}`, { x: nb.x + 18, y: nb.y + 20, w: 40, h: 40 }, L.color.navy, '#FFFFFF')
      if (o.kind === 'kpi') setFigure(o, 'cellFigure', nb.x + 18, nb.y + 20 + iconH(o), nb.w - 36)
      else setText(o, 'body', nb.x + 18, nb.y + 20 + iconH(o), nb.w - 36)
    }
    dg.edges.forEach((e, i) => {
      const A = at[e.from], B = at[e.to]
      if (!A || !B) { notes.push(`edge ${e.from}→${e.to}: missing node`); return }
      const lab = (x: number, y: number, w: number, t?: string) => t && decor.push({ id: `edge-label-${i}`, kind: 'label', box: { x, y, w, h: Math.ceil(height(t, { ...L.type.caption, pt: 9.5 }, w)) + 4 }, text: t, pt: 9.5, color: L.color.muted, align: 'center' })
      if (e.back) {
        const x1 = A.x + A.w / 2, x2 = B.x + B.w / 2, yb = Math.max(A.y + A.h, B.y + B.h) + 34
        decor.push({ id: `edge-${i}-a`, kind: 'line', box: { x: x1, y: A.y + A.h, w: 0, h: yb - (A.y + A.h) }, color: L.color.navy })
        decor.push({ id: `edge-${i}-b`, kind: 'line', box: { x: Math.min(x1, x2), y: yb, w: Math.abs(x1 - x2), h: 0 }, color: L.color.navy })
        decor.push({ id: `edge-${i}-c`, kind: 'line', box: { x: x2, y: B.y + B.h + 9, w: 0, h: yb - (B.y + B.h + 9) }, color: L.color.navy })
        decor.push({ id: `edge-${i}-head`, kind: 'head', box: { x: x2 - 6, y: B.y + B.h, w: 12, h: 10 }, color: L.color.navy })
        lab(Math.min(x1, x2) + 20, yb + 6, Math.abs(x1 - x2) - 40, e.label)
      } else if (Math.abs(A.y - B.y) < 2 && B.x > A.x) {
        const ym = A.y + A.h / 2
        decor.push({ id: `edge-${i}`, kind: 'arrow', box: { x: A.x + A.w + 6, y: ym, w: B.x - (A.x + A.w) - 12, h: 0 }, color: L.color.navy })
        { const lw0 = B.x - (A.x + A.w) - 8, lh = Math.ceil(height(e.label ?? '', { ...L.type.caption, pt: 9.5 }, lw0)) + 4; lab(A.x + A.w + 4, ym - lh - 6, lw0, e.label) }
      } else {
        const xm = A.x + A.w / 2
        decor.push({ id: `edge-${i}`, kind: 'arrow', box: { x: xm, y: A.y + A.h + 6, w: 0, h: B.y - (A.y + A.h) - 12 }, color: L.color.gold })
        lab(xm + 8, A.y + A.h + 8, 160, e.label)
      }
    })
  }

  const k = c.kind
  let background: string | undefined
  // decorative line work first, so every other object sits above it (DESIGN-DEVICES A1–A3)
  for (const o of d.objects) if (o.kind === 'shape' && (o as any).role === 'pattern') {
    const q = o as any, b = patternBox(q.place, W, H)
    decor.push({ id: `pattern-${o.id}`, kind: 'graphic', box: b, marks: patternMarks(q.pattern, b, L, { mirror: q.mirror, density: q.density }), name: `frr-pattern ${q.pattern}`, descr: `decorative ${q.pattern} line work (self-drawn)` } as any)
    boxes[o.id] = { x: 0, y: 0, w: 0, h: 0 }
  }
  const railLabel = one((o) => o.kind === 'text' && o.role === 'label' && (o as any).group === 'rail')
  if (k === 'rail' && (P.rail === 'tinted' || P.rail === 'dark')) {
    // R1: a full-height rail panel bleeding to the slide edge; the headline, chart and footnote keep to the chart columns
    const side = P.side ?? 'right', cc = P.chartCols ?? 8, chartW = cols(cc), top = mh + (L.frame.masthead?.rule ?? 0)
    const chartX = side === 'right' ? M : W - M - chartW
    const panel = side === 'right' ? { x: M + chartW + G, y: top, w: W - (M + chartW + G), h: H - top } : { x: 0, y: top, w: W - M - chartW - G, h: H - top }
    decor.push({ id: 'rail-panel', kind: 'rule', box: panel, fill: P.rail === 'dark' ? L.color.navyDeep : L.color.surface })
    if (source) {
      const h = height(textOf(source), L.type.footnote, chartW)
      boxes[source.id] = { x: chartX, y: H - 18 - h, w: chartW, h }
      const fl = decor.find((x) => x.id === 'foot-line'); if (fl) fl.box = { x: chartX, y: H - 18 - h - 10, w: chartW, h: 0.75 }
      footTop = H - 18 - h - 10
    }
    const y0 = header(chartX, top0, chartW, 2) + 30
    if (primary) placeChart(primary, { x: chartX, y: y0, w: chartW, h: footTop - 18 - y0 })
    const inset = 32, rx = panel.x + inset, rw = panel.w - inset - (side === 'right' ? Math.max(inset, M - 16) : inset)
    let ry = top0 + 4
    if (railLabel) ry = setText(railLabel, 'label', rx, ry, rw) + 22
    rail(rx, ry, rw, H - 40)
  } else if (k === 'rail') {
    const side = P.side ?? 'right', cc = P.chartCols ?? 8
    const y0 = header(M, top0, cols(11), 2, cols(9)) + 30
    const chartW = cols(cc), railW = cols(12 - cc) - 8, chartX = side === 'right' ? M : M + railW + G + 8, railX = side === 'right' ? M + chartW + G + 8 : M
    if (primary) placeChart(primary, { x: chartX, y: y0, w: chartW, h: footTop - 18 - y0 })
    if (side === 'right') rule('rail-divider', { x: railX - G / 2 - 4, y: y0 + 4, w: 0.75, h: footTop - 22 - y0 }, L.color.hair)
    let ry = y0 + 2
    if (railLabel) ry = setText(railLabel, 'label', railX, ry, railW) + 16
    rail(railX, ry, railW, footTop - 18)
  } else if (k === 'agenda') {
    // R9: a paper column with "Contents" in the display face; the sections on a navy panel, the current one in gold
    const lw = cols(4), panelX = M + lw + G
    decor.push({ id: 'agenda-panel', kind: 'rule', box: { x: panelX, y: 0, w: W - panelX, h: H }, fill: L.color.navyDeep })
    let y = setText(headline, 'headline', M, 300, lw - 12)
    if (stand) y = setText(stand, 'standfirst', M, y + 10, lw - 12)
    rule('agenda-rule', { x: M, y: 300 - 22, w: 44, h: 2 }, L.color.gold)
    const groups = [...new Set(d.objects.map((o) => (o as any).group).filter((g) => typeof g === 'string' && /^s\d+$/.test(g)))] as string[]
    const step = Math.min(84, (H - 160) / Math.max(1, groups.length)), y0 = (H - step * groups.length) / 2, nx = panelX + 88
    groups.forEach((g, i) => {
      const num = one((o) => o.kind === 'text' && o.role === 'label' && (o as any).group === g), name = one((o) => o.kind === 'text' && o.role !== 'label' && (o as any).group === g)
      const yy = y0 + i * step
      if (num) setText(num, 'navNumber', nx, yy, 64)
      if (name) setText(name, 'navItem', nx + 84, yy + 8, W - nx - 84 - M)
      if (i === (P.current ?? -1)) rule(`agenda-mark-${g}`, { x: panelX, y: yy + 4, w: 6, h: 34 }, L.color.gold)
    })
  } else if (k === 'divider') {
    // R9: a full navy slide; the section numeral in gold, its title in the display face, one line on what it answers
    background = L.color.navyDeep
    const num = one((o) => o.kind === 'text' && o.role === 'label' && !(o as any).group)
    let y = 236
    if (num) y = setText(num, 'hero', M, y, cols(3)) + 14
    rule('divider-rule', { x: M, y, w: 56, h: 2 }, L.color.gold)
    y = setText(headline, 'headline', M, y + 26, cols(8))
    if (stand) setText(stand, 'standfirst', M, y + 12, cols(7))
  } else if (k === 'columns') {
    // Gate E: columns of stacked blocks. Text blocks are measured in their own typefaces; charts and matrices share the
    // height that is left. Exhibit titles get a hairline under them (after their unit line); commentary blocks are
    // separated by hairlines; the conclusion sits under a heavier rule. The layout is the composition's params.
    const columns = P.columns?.length ? P.columns : [{ span: 12, slots: [...new Set(d.objects.map((o) => (o as any).slot).filter(Boolean))] as string[] }]
    // a tinted last column in a 'full' panel language: a grey panel from the top of the slide to the bottom, bleeding to
    // the right edge; the title block keeps clear of it (the reference reports' implications panel)
    const lastCol = columns[columns.length - 1]!, fullPanel = !!lastCol.tint && L.frame.panel === 'full' && columns.length > 1
    const panelX = M + columns.slice(0, -1).reduce((a, c) => a + cols(c.span) + G, 0) - 30
    const split = !!P.split && columns.length > 1, fieldW = split ? M + cols(columns[0]!.span) + 30 : 0
    if (split) decor.push({ id: 'split-field', kind: 'rule', box: { x: 0, y: 0, w: fieldW, h: H }, fill: L.color.surface }, { id: 'split-edge', kind: 'rule', box: { x: fieldW, y: 0, w: 1.5, h: H }, fill: L.color.gold })
    const headW = split ? cols(columns[0]!.span) : fullPanel ? panelX - M - 36 : W - 2 * M
    let y = header(M, top0 + (split ? 30 : 0), headW, split ? 5 : fullPanel ? 3 : 2, split || fullPanel ? headW : cols(10)) + 14
    if (L.frame.titleRule !== false && !split) rule('title-rule', { x: M, y, w: W - 2 * M, h: 0.75 }, (L.color.rule ?? L.color.ink))
    const titleEnd = y
    const y0 = split ? top0 + 30 : y + (L.frame.titleRule !== false ? 22 : 26), bottom = footTop - 12
    if (split && source) { // the source line sits under the content, beside the field
      const sx = fieldW + 40, sw = W - M - sx, h = height(textOf(source), L.type.footnote, sw)
      boxes[source.id] = { x: sx, y: H - 18 - h, w: sw, h }
      const fl = decor.find((x) => x.id === 'foot-line'); if (fl) fl.box = { x: sx, y: H - 18 - h - 10, w: sw, h: 0.75 }
    }
    let x = M
    const roleOf = (o: DesignObject): keyof Language['type'] => o.kind !== 'text' ? 'body'
      : o.role === 'exhibit' ? 'exhibit' : o.role === 'unit' ? 'unit' : o.role === 'lead' ? 'lead' : o.role === 'conclusion' ? 'conclusion' : o.role === 'label' ? 'label' : o.role === 'note' ? 'bodySmall' : 'body'
    const GAP = 16
    for (const col of columns) {
      const w = cols(col.span), last = col === columns[columns.length - 1], first = col === columns[0]
      // in a split layout the content columns sit right of the field
      const cx = split && !first ? Math.max(x, fieldW + 40) : x
      x = cx + w + G
      if (P.dividers && !first && !(col.tint && fullPanel && last)) rule(`divider-${cx}`, { x: cx - G / 2 - 6, y: y0 + 4, w: 0.75, h: bottom - y0 - 8 }, L.color.hair)
      if (col.tint) {
        const full = fullPanel && last, px0 = full ? panelX : cx - 22
        const darkTint = col.tint === 'dark', P0 = (L as any).primary ?? L.color.navy
        // a dark panel (u11, library s6): full height to the slide edge, a native gradient from the deep shade to the focus
        // colour; its text set white and its figures in the accent
        const tb = darkTint && last ? { x: px0, y: 0, w: W - px0, h: H } : full ? { x: px0, y: 0, w: W - px0, h: H } : { x: px0, y: y0 - 16, w: last ? W - px0 : w + 44, h: last ? H - (y0 - 16) : bottom - y0 + 28 }
        decor.push({ id: `col-tint-${cx}`, kind: 'rule', box: tb, fill: darkTint ? deepOf(P0) : L.color.panel ?? L.color.surface,
          ...(darkTint ? { gradient: { from: deepOf(P0), to: vividAt(P0, 0.1), angle: 60 } } : {}) })
        if (darkTint) for (const sl of col.slots) for (const o of d.objects) if ((o as any).slot === sl && (o.kind === 'text' || o.kind === 'kpi')) (o as any).tone = 'onDark'
        // the chevron marker on the panel's border, level with the panel's first heading
        if (full && L.frame.panelMarker === 'line') decor.push({ id: 'panel-edge', kind: 'rule', box: { x: px0, y: 0, w: 1.5, h: H }, fill: L.color.gold })
        else if (last && L.frame.panelMarker !== 'line') {
          // the link disc on the panel's left edge (u06, u03, u08): a solid disc with a double chevron, ringed in paper,
          // level with the panel's first heading; on inset panels too
          const my = (full ? Math.min(y0, top0 + 64) : y0) - 6, mx = px0 - 22
          decor.push({ id: 'panel-marker halo', kind: 'badge', box: { x: mx - 5, y: my - 5, w: 54, h: 54 }, fill: L.color.paper, text: '' })
          decor.push({ id: 'panel-marker', kind: 'badge', box: { x: mx, y: my, w: 44, h: 44 }, fill: (L as any).dark ? L.color.navy : chartPalette(L).focus, text: '»', pt: 19 })
        }
        if (last && source) {
          const sw = px0 - 24 - M, h = height(textOf(source), L.type.footnote, sw)
          boxes[source.id] = { x: M, y: H - 18 - h, w: sw, h }
          const fl = decor.find((x) => x.id === 'foot-line'); if (fl) fl.box = { x: M, y: H - 18 - h - 10, w: sw, h: 0.75 }
        }
      }
      const beforePanel = fullPanel && columns.indexOf(col) === columns.length - 2
      const ox = col.tint && fullPanel && last ? panelX + 40 : cx, ow = col.tint && fullPanel && last ? W - M + 12 - (panelX + 40) : beforePanel ? w - 34 : Math.min(w, W - M - cx)
      const objs = col.slots.flatMap((sl) => d.objects.filter((o) => (o as any).slot === sl))
      // measure: fixed heights, and which blocks fill
      const isMatrix = (o: DesignObject) => !!(o as any).cell
      const items: { o: DesignObject[]; h: number; fill: boolean; slot: string }[] = []
      for (const sl of col.slots) {
        const so = d.objects.filter((o) => (o as any).slot === sl)
        if (!so.length) continue
        if (so.some(isMatrix) || so.some((o) => !!(o as any).node)) { items.push({ o: so, h: 0, fill: true, slot: sl }); continue }
        if (so.every((o) => o.kind === 'shape' && (o as any).role === 'asset')) { items.push({ o: so, h: 0, fill: true, slot: sl }); continue }
        for (const o of so) {
          const mw = ow - (markOf(o) ? MARK : 0)
          if (o.kind === 'viz' || o.kind === 'map' || (o.kind === 'image' && o.role === 'photo')) items.push({ o: [o], h: 0, fill: true, slot: sl })
          else if (o.kind === 'image') items.push({ o: [o], h: 34, fill: false, slot: sl })
          else if (o.kind === 'kpi' && o.variant === 'circle') items.push({ o: [o], h: Math.min(mw, 170), fill: false, slot: sl })
          else if (o.kind === 'kpi') items.push({ o: [o], h: Math.ceil(lineH(L.type[o.variant === 'hero' ? 'hero' : 'heroSmall']) * 1.04) + 8 + height(o.label, L.type.caption, mw) + (o.context ? height(o.context.text, L.type.bodySmall, mw) + 4 : 0), fill: false, slot: sl })
          else if (o.kind === 'text') {
            const items0 = itemsOf(o), t = L.type[roleOf(o)], lead = items0[0]?.lead ? items0[0].lead + ' ' : ''
            const extra = o.role === 'exhibit' || o.role === 'conclusion' ? 12 : 0
            const tb = lead ? { ...t, bold: true } : t // a bold lead-in widens the first line: measure the block bold
            items.push({ o: [o], h: height(lead + items0.map((i) => i.text).join('\n'), tb, mw, items0.length, 6) + extra, fill: false, slot: sl })
          }
        }
      }
      const step = (i: number) => { const o = items[i]!.o[0]!, n = items[i + 1]?.o[0]; return o.kind === 'text' && o.role === 'exhibit' && n?.kind === 'text' && n.role === 'unit' ? 4 : GAP }
      const fixed = items.reduce((a, it) => a + it.h, 0) + items.slice(0, -1).reduce((a, _, i) => a + step(i), 0)
      const fills = items.filter((it) => it.fill).length
      const colTop = col.tint && fullPanel && last ? Math.min(y0, top0 + 64) : split && first ? titleEnd + 26 : y0
      // filling blocks share the free height by weight (default equal): a main table can take two thirds
      const weightOf = (it: { slot: string }) => P.matrices?.[it.slot]?.weight ?? 1, wsum = items.filter((it) => it.fill).reduce((a, it) => a + weightOf(it), 0)
      const free = bottom - colTop - fixed, shareOf = (it: { slot: string }) => Math.max(60, (free * weightOf(it)) / (wsum || 1))
      const share = fills ? Math.max(60, free / fills) : 0
      if (!fills && y0 + fixed > bottom) notes.push(`column ${cx}: the blocks are taller than the slide`)
      const leads = items.filter((it) => it.o[0]!.kind === 'text' && (it.o[0] as any).role === 'lead').length
      const spare = fills ? 0 : Math.max(0, bottom - (col.tint && fullPanel && last ? Math.min(y0, top0 + 64) : y0) - fixed), extraGap = leads > 1 ? Math.min(64, (spare * 0.8) / (leads - 1)) : 0
      // a full-height panel is free of the title block: its content may start higher than the exhibits beside it
      let cy = colTop
      items.forEach((it, i) => {
        const prev = items[i - 1]?.o[0], o = it.o[0]!
        // hairline between consecutive commentary blocks; heavier rule above the conclusion
        if (o.kind === 'text' && o.role === 'lead' && prev?.kind === 'text' && prev.role === 'lead') cy += extraGap
        if (o.kind === 'text' && o.role === 'lead' && prev?.kind === 'text' && prev.role === 'lead') rule(`lead-rule-${o.id}`, { x: ox, y: cy - (GAP + extraGap) / 2 - 0.5, w: ow, h: 0.75 }, L.color.hair)
        // with nothing to fill, the conclusion sits at the foot of its column, level with its neighbour's last row
        if (o.kind === 'text' && o.role === 'conclusion' && !fills && i === items.length - 1) cy = Math.max(cy, bottom - it.h)
        if (o.kind === 'text' && o.role === 'conclusion') { rule(`concl-rule-${o.id}`, { x: ox, y: cy, w: ow, h: 1.5 }, (L.color.rule ?? L.color.ink)); cy += 12 }
        if (it.fill && it.o.some(isMatrix)) { const h = shareOf(it); matrix(it.o, { x: ox, y: cy, w: ow, h }, it.slot); cy += h }
        else if (it.fill && it.o.some((o) => !!(o as any).node)) { diagram(it.o, { x: ox, y: cy, w: ow, h: share }); cy += share }
        else if (it.fill && it.o[0]!.kind === 'shape') { for (const a of it.o) asset(a as any, { x: ox, y: cy, w: ow, h: share }); cy += share }
        else if (it.fill && o.kind === 'map') { placeMap(o, { x: ox, y: cy, w: ow, h: share }); cy += share }
        else if (it.fill && o.kind === 'image') { const b0 = { x: ox, y: cy, w: ow, h: share }; pic(o.id, o.asset, b0, { fit: o.fit ?? 'cover', focus: o.focus, treatment: o.treatment }); boxes[o.id] = b0; cy += share }
        else if (o.kind === 'image') { const b0 = { x: ox, y: cy, w: ow, h: 30 }; pic(o.id, o.asset, b0, { fit: 'contain', align: 'left' }); boxes[o.id] = b0; cy += 30 }
        else if (it.fill) { placeChart(o, { x: ox, y: cy, w: ow, h: share }); cy += share }
        else if (o.kind === 'kpi' && o.variant === 'circle') {
          // a circled total (library s43): an outlined circle, the figure in the bold serif and its label inside it
          const d0 = Math.min(ow, 170), cx0 = ox + (ow - d0) / 2
          decor.push({ id: `kpi-ring-${o.id}`, kind: 'badge', box: { x: cx0, y: cy, w: d0, h: d0 }, stroke: (o as any).tone === 'onDark' ? '#FFFFFF' : L.color.ink, text: '' })
          const fh = lineH(L.type.heroSmall)
          setFigure(o, 'heroSmall', cx0 + d0 * 0.15, cy + d0 / 2 - fh * 0.8, d0 * 0.7)
          ;(o as any).__center = true; cy += d0
        }
        else if (o.kind === 'kpi') { const mk = markOf(o); if (mk) markAt(o.id, mk, ox, cy + 6); cy = setFigure(o, o.variant === 'hero' ? 'hero' : 'heroSmall', ox + (mk ? MARK : 0), cy, ow - (mk ? MARK : 0)) }
        else if (o.kind === 'text') {
          const mk = markOf(o)
          if (mk) markAt(o.id, mk, ox, cy + 1, mk.startsWith('flag:') ? 26 : 24)
          cy = setText(o, roleOf(o), ox + (mk ? MARK : 0), cy, ow - (mk ? MARK : 0))
          if (o.kind === 'text' && o.role === 'conclusion') cy += 2
          // the exhibit's hairline goes under its unit line when one follows, else under the exhibit title
          const next = items[i + 1]?.o[0]
          if ((o.role === 'exhibit' && !(next?.kind === 'text' && next.role === 'unit')) || (o.role === 'unit' && prev?.kind === 'text' && prev.role === 'exhibit')) { rule(`ex-rule-${o.id}`, { x: ox, y: cy + 6, w: ow, h: 0.75 }, (L.color.rule ?? L.color.ink)); cy += 12 }
        }
        cy += step(i)
      })
      if (cy - GAP > bottom + 2) notes.push(`column ${cx}: content runs past the foot of the slide`)
    }
  } else if (k === 'cover') {
    // a cover or section opener: the art (a photograph or a map) on one side, or across the slide behind a faded left
    // side; the title block on the deep panel colour in the display face; questions or items as a matrix under it
    // paper (DESIGN-DEVICES B1, B2): a white page with a dark display title, as the references' covers and closings; the
    // dark tone keeps its gradient backdrop; otherwise the deep panel colour
    const paper = !!P.paper || !!(L as any).dark
    background = paper ? undefined : L.color.navyDeep
    const art = one((o) => (o.kind === 'image' && o.role === 'photo') || o.kind === 'map')
    const corner = P.art === 'corner', full = P.art === 'full', ac = P.artCols ?? 7, artX = full ? 0 : corner ? W * 0.56 : W - (cols(ac) + M + 12)
    // corner (u19, u20): the photograph in the bottom-right corner, melting into the page on its top and left
    const artBox = full ? { x: 0, y: 0, w: W, h: H } : corner ? { x: artX, y: H * 0.5, w: W - artX, h: H * 0.5 } : { x: artX, y: 0, w: W - artX, h: H }
    const tr0: Treatment[] = corner ? ['duotone', 'fade-left', 'fade-top', ...(paper && !(L as any).dark ? ['to-paper' as Treatment] : [])] : full ? ['fade-left'] : []
    if (art?.kind === 'image') { pic(art.id, art.asset, artBox, { fit: 'cover', focus: art.focus, treatment: art.treatment ?? tr0 }); boxes[art.id] = artBox }
    else if (art) placeMap(art, artBox)
    const tw = full ? cols(6) : corner ? cols(7) : artX - M - 44
    let y = 64
    const kick = one((o) => o.kind === 'text' && (o.role === 'kicker' || o.role === 'label') && !(o as any).cell && !(o as any).anchor)
    if (kick) y = setText(kick, 'label', M, y, tw) + 20
    if (paper && !(L as any).dark) { (headline as any).accent = 'ink'; y = Math.max(y, H * 0.3) } // the title sits left of centre (u19)
    else { rule('cover-rule', { x: M, y, w: 56, h: 2.5 }, L.color.goldSoft); y += 22 }
    const big = lineCount(m, L.type.display.font, textOf(headline), L.type.display.pt, tw, true) <= 4
    y = setText(headline, big ? 'display' : 'headline', M, y, tw) + 10
    if (stand) y = setText(stand, 'standfirst', M, y, tw) + 22
    const cells = of((o) => !!(o as any).cell)
    if (source) {
      const h = height(textOf(source), L.type.footnote, tw)
      boxes[source.id] = { x: M, y: H - 26 - h, w: tw, h }; footTop = H - 26 - h - 12
      const fl = decor.find((x) => x.id === 'foot-line'); if (fl) { fl.box = { x: M, y: footTop, w: tw, h: 0.75 }; fl.fill = paper ? L.color.hair : '#2C6580' }
    }
    if (cells.length) {
      const rows = Math.max(...cells.map((o) => (o as any).cell.r)) + 1, need = 58 * rows
      if (y + need > footTop - 16) notes.push('the cover items do not fit under the title; shorten the title or the items')
      matrix(cells, { x: M, y: Math.max(y, footTop - 16 - need), w: tw, h: need })
    }
    else { const body = one((o) => o.kind === 'text' && (o.role === 'body' || o.role === 'note') && !(o as any).anchor); if (body) setText(body, 'body', M, y, tw) }
  } else if (k === 'process') {
    // a numbered process (library enrolment pages): under the title, a thick accent arrow carries one icon ring per step;
    // under each ring a numbered disc, the step's title (exhibit role) and its text, in equal columns
    let y = header(M, top0, W - 2 * M, 2) + 30
    const steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b)
    const n = Math.max(1, steps.length), cw = (W - 2 * M) / n, R = Math.min(60, cw * 0.24), cp = chartPalette(L)
    // the block (rings, numbers, titles, text) is measured and centred in the space under the title
    const textH = Math.max(...steps.map((sk) => d.objects.filter((o) => (o as any).step?.k === sk).reduce((a, o) => a + height(textOf(o), L.type[o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'body'], cw - 28) + 10, 0)))
    const blockH = 2 * R + 22 + textH, lineY = y + R + Math.max(0, (footTop - 24 - y - blockH) / 2)
    decor.push({ id: 'process-line', kind: 'rule', box: { x: M + R, y: lineY - 6, w: W - 2 * M - R - 22, h: 12 }, fill: cp.accent })
    const ax = W - M - 24
    decor.push({ id: 'process-head', kind: 'graphic', box: { x: ax, y: lineY - 16, w: 26, h: 32 }, name: 'frr-process head',
      marks: [{ kind: 'path', name: 'frr-process head', paths: [[[ax, lineY - 16], [ax + 26, lineY], [ax, lineY + 16], [ax, lineY - 16]]], box: { x: ax, y: lineY - 16, w: 26, h: 32 }, stroke: cp.accent, width: 0.01, fill: cp.accent, closed: true } as any] })
    steps.forEach((sk, i) => {
      const x0 = M + cw * i, cxx = x0 + R
      const objs = d.objects.filter((o) => (o as any).step?.k === sk), ic = objs.find((o) => (o as any).step?.icon) as any
      decor.push({ id: `step-ring-${sk}`, kind: 'badge', box: { x: x0, y: lineY - R, w: 2 * R, h: 2 * R }, fill: cp.accent, text: '' })
      if (ic) disc(`step-${sk}`, `icon:${ic.step.icon}`, { x: cxx - R * 0.76, y: lineY - R * 0.76, w: R * 1.52, h: R * 1.52 }, L.color.paper, L.color.navy)
      let ty = lineY + R + 22
      decor.push({ id: `step-num-${sk}`, kind: 'badge', box: { x: x0, y: ty, w: 26, h: 26 }, fill: (L as any).dark ? '#FFFFFF' : L.color.ink, text: String(sk), pt: 11.5, color: (L as any).dark ? L.color.paper : '#FFFFFF' })
      for (const o of objs) {
        const role: keyof Language['type'] = o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'body', title = role === 'exhibit'
        ty = setText(o, role, title ? x0 + 36 : x0, title ? ty + 1 : ty, title ? cw - 36 - 18 : cw - 28) + 10
      }
      if (ty > footTop - 8) notes.push(`step ${sk}: its text runs past the foot; shorten it`)
    })
  } else if (k === 'hub') {
    // a radial hub: a central disc (the subject; its icon and a short label from the spoke-0 text) ringed in the structure
    // colour, satellites evenly around it (icon discs with an outer arc), dotted spokes, and a card per satellite with its
    // number, title (exhibit) and text (body), set on the side away from the centre
    const y0h = header(M, top0, W - 2 * M, 2) + 20, cp = chartPalette(L)
    const spokes = [...new Set(d.objects.map((o) => (o as any).spoke?.k).filter((x): x is number => typeof x === 'number' && x > 0))].sort((a, b) => a - b)
    const n = Math.max(1, spokes.length), cy = (y0h + footTop - 10) / 2, cx = W / 2, area = footTop - 10 - y0h
    const R0 = Math.min(84, area * 0.21), Rs = Math.min(38, area * 0.1), orbit = Math.min(area * 0.42, 230), ax = Math.min(W * 0.24, 300) // satellites on an ellipse, wider than tall
    const centre = d.objects.filter((o) => (o as any).spoke?.k === 0)
    const ring = (id: string, x: number, y: number, r: number, col: string, w: number, frac = 1, a0 = -Math.PI / 2) => {
      const pts = Array.from({ length: 73 }, (_, j) => [x + r * Math.cos(a0 + 2 * Math.PI * frac * (j / 72)), y + r * Math.sin(a0 + 2 * Math.PI * frac * (j / 72))] as [number, number])
      decor.push({ id, kind: 'graphic', box: { x: x - r, y: y - r, w: 2 * r, h: 2 * r }, name: `frr-hub ${id}`, marks: [{ kind: 'path', name: `frr-hub ${id}`, paths: [pts], box: { x: x - r, y: y - r, w: 2 * r, h: 2 * r }, stroke: col, width: w } as any] })
    }
    ring('hub-orbit', cx, cy, R0 + 12, cp.dark, 6)
    decor.push({ id: 'hub-centre', kind: 'badge', box: { x: cx - R0, y: cy - R0, w: 2 * R0, h: 2 * R0 }, fill: cp.dark, text: '' })
    const cic = centre.find((o) => (o as any).spoke?.icon) as any
    if (cic) icon('hub-centre-icon', `icon:${cic.spoke.icon}`, { x: cx - R0 * 0.36, y: cy - R0 * 0.62, w: R0 * 0.72, h: R0 * 0.72 }, '#FFFFFF')
    for (const o of centre) if (o.kind === 'text') { setText(o, 'exhibit', cx - R0 * 0.85, cy + R0 * 0.18, R0 * 1.7); (o as any).tone = 'onDark'; (o as any).__center = true }
    const cardW = Math.min(240, W / 2 - M - 40)
    spokes.forEach((sk, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / n, sx = cx + ax * Math.cos(a), sy = cy + orbit * Math.sin(a)
      const col = [cp.dark, cp.accent, cp.focus, cp.accentSoft, cp.struct][i % 5]!
      // the dotted spoke from the centre ring to the satellite ring
      const dl = Math.hypot(sx - cx, sy - cy) || 1, ux = (sx - cx) / dl, uy = (sy - cy) / dl
      const ex = cx + (R0 + 14) * ux, ey = cy + (R0 + 14) * uy, fx = sx - (Rs + 12) * ux, fy = sy - (Rs + 12) * uy
      decor.push({ id: `hub-spoke-${sk}`, kind: 'graphic', box: { x: Math.min(ex, fx), y: Math.min(ey, fy), w: Math.abs(fx - ex) + 1, h: Math.abs(fy - ey) + 1 }, name: `frr-hub spoke ${sk}`,
        marks: [{ kind: 'path', name: `frr-hub spoke ${sk}`, paths: [[[ex, ey], [fx, fy]]], box: { x: Math.min(ex, fx), y: Math.min(ey, fy), w: Math.abs(fx - ex) + 1, h: Math.abs(fy - ey) + 1 }, stroke: L.color.muted, width: 1.5, dash: true } as any] })
      ring(`hub-arc-${sk}`, sx, sy, Rs + 9, col, 2.5, 0.62, a + Math.PI * 0.62)
      const objs = d.objects.filter((o) => (o as any).spoke?.k === sk), ic = objs.find((o) => (o as any).spoke?.icon) as any
      if (ic) disc(`hub-sat-${sk}`, `icon:${ic.spoke.icon}`, { x: sx - Rs, y: sy - Rs, w: 2 * Rs, h: 2 * Rs }, col, onDarkFill(col) ? '#FFFFFF' : L.color.ink)
      else decor.push({ id: `hub-sat-${sk}`, kind: 'badge', box: { x: sx - Rs, y: sy - Rs, w: 2 * Rs, h: 2 * Rs }, fill: col, text: '' })
      // the card on the outer side: number, title, text
      const right = Math.cos(a) > 0.2 || (Math.abs(Math.cos(a)) <= 0.2 && i === 0)
      const kx = Math.min(W - M - cardW, Math.max(M, right ? sx + Rs + 22 : sx - Rs - 22 - cardW)), ky = sy - 30 // kept inside the margins
      decor.push({ id: `hub-num-${sk}`, kind: 'label', box: { x: kx, y: ky - 2, w: 40, h: 30 }, text: String(sk).padStart(2, '0'), pt: 20, bold: true, color: col === cp.accentSoft ? cp.accent : col, align: 'left' })
      let ty = ky
      for (const o of objs) {
        const role: keyof Language['type'] = o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'bodySmall'
        ty = setText(o, role, kx + 44, ty, cardW - 44) + 4
      }
    })
  } else if (k === 'stages') {
    // stage columns: a coloured header with an icon per stage, the stage's rows (lead texts: label and words) under it,
    // a conceptual curve across the stages in a soft fill (words only, never data), a time arrow under the columns
    let y = header(M, top0, W - 2 * M, 2) + 24
    const stages = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b)
    const n = Math.max(1, stages.length), gap = 14, cw = (W - 2 * M - gap * (n - 1)) / n, cp = chartPalette(L)
    const cols = [cp.dark, cp.focus, cp.accent, cp.struct, cp.peer]
    const headH = 40, bottom = footTop - 46
    const shape = P.curve ?? 'rise-fall'
    let textBottom = 0
    const fy = (t: number) => shape === 'rise' ? 1 - t * t * 0.85 : shape === 'fall' ? 0.15 + t * t * 0.85 : shape === 'cycle' ? 0.5 - 0.38 * Math.sin(t * 2 * Math.PI) : 1 - 0.88 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 1.4
    stages.forEach((sk, i) => {
      const x0 = M + i * (cw + gap), col = cols[i % cols.length]!
      decor.push({ id: `stage-body-${sk}`, kind: 'rule', box: { x: x0, y: y + headH, w: cw, h: bottom - y - headH }, fill: tintHex(col, 0.9) })
      decor.push({ id: `stage-head-${sk}`, kind: 'rule', box: { x: x0, y, w: cw, h: headH }, fill: col })
      const objs = d.objects.filter((o) => (o as any).step?.k === sk), title = objs.find((o) => o.kind === 'text' && o.role === 'exhibit'), ic = objs.find((o) => (o as any).step?.icon) as any
      if (ic) icon(`stage-icon-${sk}`, `icon:${ic.step.icon}`, { x: x0 + 12, y: y + 9, w: 22, h: 22 }, '#FFFFFF')
      if (title) { setText(title, 'exhibit', x0 + (ic ? 42 : 14), y + 10, cw - (ic ? 52 : 24)); (title as any).tone = 'onDark' }
      let ty = y + headH + 14
      for (const o of objs) if (o !== title) ty = setText(o, 'bodySmall', x0 + 14, ty, cw - 28) + 8
      textBottom = Math.max(textBottom, ty)
    })
    // one curve across all stages, from a shared top, so it runs on unbroken from column to column
    const top = Math.max(textBottom + 16, y + headH + (bottom - y - headH) * 0.42), h = bottom - top, steps = 24
    stages.forEach((sk, i) => {
      const x0 = M + i * (cw + gap), col = cols[i % cols.length]!
      const pts = Array.from({ length: steps + 1 }, (_, j) => { const t = (i + j / steps) / n; return [x0 + (cw * j) / steps, top + h * fy(t)] as [number, number] })
      decor.push({ id: `stage-area-${sk}`, kind: 'graphic', box: { x: x0, y: top, w: cw, h }, name: `frr-stage area ${sk}`,
        marks: [{ kind: 'path', name: `frr-stage area ${sk}`, paths: [[...pts, [x0 + cw, bottom], [x0, bottom], pts[0]!]], box: { x: x0, y: top, w: cw, h }, stroke: tintHex(col, 0.7), width: 0.01, fill: tintHex(col, 0.7), closed: true } as any,
          { kind: 'path', name: `frr-stage curve ${sk}`, paths: [pts], box: { x: x0, y: top, w: cw, h }, stroke: col, width: 3.5 } as any] })
    })
    const ay = bottom + 16
    decor.push({ id: 'stage-axis', kind: 'rule', box: { x: M, y: ay, w: W - 2 * M - 14, h: 1.5 }, fill: L.color.ink })
    decor.push({ id: 'stage-axis-head', kind: 'graphic', box: { x: W - M - 14, y: ay - 5, w: 14, h: 11 }, name: 'frr-stage axis head',
      marks: [{ kind: 'path', name: 'frr-stage axis head', paths: [[[W - M - 14, ay - 5], [W - M, ay + 0.75], [W - M - 14, ay + 6], [W - M - 14, ay - 5]]], box: { x: W - M - 14, y: ay - 5, w: 14, h: 11 }, stroke: L.color.ink, width: 0.01, fill: L.color.ink, closed: true } as any] })
    const tl = d.objects.find((o) => o.kind === 'text' && o.role === 'label' && !(o as any).step)
    if (tl) setText(tl, 'label', W - M - 160, ay + 8, 160)
  } else if (k === 'roadmap') {
    // a roadmap: phase headers (icon ring + title + text, objects with `step`) over a grid of periods, task rows with a
    // rounded bar from their first to their last period; the bars take the identity colours in turn
    let y = header(M, top0, W - 2 * M, 2) + 20
    const phases = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b)
    const cp = chartPalette(L), cols = [cp.dark, cp.focus, cp.accent, cp.struct, cp.accentSoft, cp.peer]
    if (phases.length) {
      const pw = (W - 2 * M) / phases.length, R = 26
      let hb = y
      phases.forEach((sk, i) => {
        const x0 = M + pw * i, col = cols[i % cols.length]!, objs = d.objects.filter((o) => (o as any).step?.k === sk), ic = objs.find((o) => (o as any).step?.icon) as any
        decor.push({ id: `phase-ring-${sk}`, kind: 'badge', box: { x: x0 + pw / 2 - R, y, w: 2 * R, h: 2 * R }, fill: L.color.paper, stroke: col, text: '' })
        if (ic) icon(`phase-icon-${sk}`, `icon:${ic.step.icon}`, { x: x0 + pw / 2 - R * 0.55, y: y + R * 0.45, w: R * 1.1, h: R * 1.1 }, col)
        let ty = y + 2 * R + 8
        for (const o of objs) { ty = setText(o, o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'bodySmall', x0 + 6, ty, pw - 12) + 4; (o as any).__center = true }
        hb = Math.max(hb, ty)
      })
      y = hb + 18
    }
    const periods = P.periods ?? [], tasks = d.objects.filter((o) => (o as any).task).sort((a, b) => (a as any).task.row - (b as any).task.row)
    const labW = 230, gx0 = M + labW, gw = W - M - gx0, pcw = gw / Math.max(1, periods.length), headH = 28
    const rowsN = Math.max(1, ...tasks.map((o) => (o as any).task.row)), rowH = Math.min(48, (footTop - 14 - y - headH) / rowsN)
    decor.push({ id: 'road-head', kind: 'rule', box: { x: M, y, w: W - 2 * M, h: headH }, fill: cp.dark })
    periods.forEach((pl, j) => decor.push({ id: `road-period-${j}`, kind: 'label', box: { x: gx0 + pcw * j, y: y + 5, w: pcw, h: 18 }, text: pl, pt: 9.5, bold: true, color: '#FFFFFF', align: 'center' }))
    for (let r = 0; r < rowsN; r++) {
      const ry = y + headH + r * rowH
      if (r % 2) decor.push({ id: `road-band-${r}`, kind: 'rule', box: { x: M, y: ry, w: W - 2 * M, h: rowH }, fill: L.color.surface })
    }
    for (let j = 1; j < periods.length; j++) rule(`road-grid-${j}`, { x: gx0 + pcw * j, y: y + headH, w: 0.75, h: rowsN * rowH }, L.color.hair)
    for (const o of tasks) {
      const t = (o as any).task, ry = y + headH + (t.row - 1) * rowH, col = cols[(t.row - 1) % cols.length]!
      decor.push({ id: `road-dot-${o.id}`, kind: 'badge', box: { x: M + 4, y: ry + rowH / 2 - 5, w: 10, h: 10 }, fill: col, text: '' })
      setText(o, 'bodySmall', M + 20, ry + rowH / 2 - lineH(L.type.bodySmall) / 2 - 2, labW - 26)
      const bx = gx0 + pcw * Math.max(0, t.from) + 4, bw = pcw * (Math.min(periods.length - 1, t.to) - Math.max(0, t.from) + 1) - 8
      decor.push({ id: `road-bar-${o.id}`, kind: 'card', box: { x: bx, y: ry + rowH * 0.28, w: Math.max(8, bw), h: rowH * 0.44 }, fill: col, round: true })
    }
  } else if (k === 'statement') {
    // the message carries the slide: a tall headline column, the chart beside it at full height
    const tc = 5, textW = cols(tc), chartX = M + textW + G + 24, chartW = W - M - chartX
    let y = header(M, top0 + 6, textW, 4) + 26
    for (const s of stats) { rule(`stat-rule-${s.id}`, { x: M, y, w: textW, h: 0.75 }, L.color.hair); y = setFigure(s, 'heroSmall', M, y + 14, textW) + 8 }
    for (const n of railNotes) y = setText(n, 'bodySmall', M, y + 6, textW) + 6
    if (y > footTop - 14) notes.push('the statement column is taller than the slide')
    if (primary) placeChart(primary, { x: chartX, y: top0 + 6, w: chartW, h: footTop - 18 - (top0 + 6) })
  } else if (k === 'wide') {
    // headline at left, the focal figure beside it, the chart across the full width below
    const hw = heroes.length ? cols(8) : cols(11)
    let y = header(M, top0, hw, 2)
    if (heroes[0]) { const fy = setFigure(heroes[0], 'heroMid', M + cols(9) + G, top0 + 4, cols(3)); y = Math.max(y, fy) }
    y += 26
    let bottom = footTop - 18
    if (railNotes.length) { const n = railNotes[0]!, h = height(textOf(n), L.type.bodySmall, cols(12)); boxes[n.id] = { x: M, y: bottom - h, w: cols(12), h }; sizes[n.id] = L.type.bodySmall.pt; roles[n.id] = 'bodySmall'; bottom -= h + 14 }
    if (primary) placeChart(primary, { x: M, y, w: cols(12), h: bottom - y })
  } else if (k === 'bands') {
    // one band per pressure: figure, explanation, small evidence chart; the first band can lead
    let y = header(M, top0, cols(11), 2, cols(10)) + 22
    const groups = [...new Set(d.objects.map((o) => (o as any).group).filter(Boolean))] as string[]
    const avail = footTop - 14 - y, weights = groups.map((_, i) => (P.emphasis === 'first' && i === 0 ? 1.3 : 1)), sum = weights.reduce((a, b) => a + b, 0)
    groups.forEach((gname, i) => {
      const bh = (avail * weights[i]!) / sum, by = y
      rule(`band-rule-${gname}`, { x: M, y: by, w: cols(12), h: i === 0 ? 1.5 : 0.75 }, i === 0 ? L.color.navy : L.color.hair)
      const fig = one((o) => o.kind === 'kpi' && (o as any).group === gname), lab = one((o) => o.kind === 'text' && o.role === 'label' && (o as any).group === gname)
      const body = one((o) => o.kind === 'text' && (o.role === 'body' || o.role === 'note') && (o as any).group === gname), spark = one((o) => o.kind === 'viz' && (o as any).group === gname)
      const lead = i === 0 && P.emphasis === 'first'
      if (lab) setText(lab, 'label', M, by + 14, cols(3))
      if (fig) setFigure(fig, lead ? 'heroMid' : 'heroSmall', M, by + 32, cols(3))
      if (body) setText(body, 'body', M + cols(3) + G, by + 36, cols(4))
      if (spark) boxes[spark.id] = { x: M + cols(7) + G + 24, y: by + 16, w: cols(5) - 24, h: bh - 30 }
      y += bh
    })
  } else if (k === 'lead_panel') {
    // the lead message and its chart on the paper; supporting pressures on a dark panel to the right
    const panel = one((o) => o.kind === 'shape' && o.role === 'panel')
    const lw = cols(7) + 20, px0 = M + lw + G + 16
    if (panel) boxes[panel.id] = { x: px0, y: mh + (L.frame.masthead?.rule ?? 0), w: W - px0, h: H - mh - (L.frame.masthead?.rule ?? 0) }
    let y = header(M, top0, lw, 3) + 26
    if (primary) placeChart(primary, { x: M, y, w: lw, h: footTop - 18 - y })
    let py = top0 + 4, pw = W - px0 - 2 * 40, pxx = px0 + 40
    const plabel = one((o) => o.kind === 'text' && o.role === 'label' && !(o as any).group && o.tone === 'onDark')
    if (plabel) py = setText(plabel, 'label', pxx, py, pw) + 18
    // each supporting figure centred in an equal share of the panel's height
    const slotTop = py, slot = (H - 48 - slotTop) / Math.max(1, stats.length)
    for (const [k, s] of stats.entries()) {
      const note = one((o) => o.kind === 'text' && o.role === 'note' && (o as any).group === (s as any).group && !!(s as any).group)
      const est = 120 + (note ? height(textOf(note), L.type.bodySmall, pw) : 0)
      py = Math.max(py, slotTop + k * slot + Math.max(0, (slot - est) / 2))
      py = setFigure(s, 'heroMid', pxx, py, pw)
      if (note) py = setText(note, 'bodySmall', pxx, py + 2, pw)
      rule(`panel-rule-${s.id}`, { x: pxx, y: py + 18, w: 36, h: 2 }, L.color.goldSoft); py += 40
    }
    if (py > H - 40) notes.push('the panel content is taller than the slide')
    // the footnote stays on the paper side
    if (source) { boxes[source.id] = { ...boxes[source.id]!, w: lw }; const h = height(textOf(source), L.type.footnote, lw); boxes[source.id]!.h = h; boxes[source.id]!.y = H - 18 - h }
    const fl = decor.find((x) => x.id === 'foot-line'); if (fl && source) { fl.box.w = lw; fl.box.y = boxes[source.id]!.y - 10 }
  }
  for (const o of d.objects) if (!boxes[o.id] && !(o === section && !showTracker) && !(o.kind === 'shape' && (o as any).role === 'asset')) notes.push(`${o.id} has no place in a ${k} composition`)
  const content: Box = { x: M, y: top0, w: W - 2 * M, h: footTop - top0 }
  return { boxes, sizes, roles, language: L, decor, notes, ...(background ? { background } : {}), zones: { header: { x: 0, y: 0, w: W, h: top0 }, content, footer: { x: M, y: footTop, w: W - 2 * M, h: H - footTop } } }
}
