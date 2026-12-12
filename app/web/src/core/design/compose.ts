// Compositions (PD2): visual arrangements of a slide's semantic objects in a visual language. The design spec says
// WHAT the slide holds (headline, focal figure, evidence chart, supporting points, footnote); a composition decides
// WHERE and HOW LARGE, on a 12-column grid, with every text box measured in its real typeface. Five kinds, each with
// parameters (side, chart share, emphasis): an evidence rail, a statement column, a wide chart, figure bands and a
// lead with a dark panel. They are arrangements, not filled templates: the objects decide what is drawn.
import type { FontMetricsProvider } from '@genoffice/pptx-render'
import type { DesignObject, DesignText, SlideDesign } from './spec'
import { deepOf, isAmber, languageOf, lightAccentOf, vividAt, type Language, type TypeRole } from './language'
import { H, lineCount, W, type Box, type Laid } from './layout'
import { MOTIFS } from './motifs'
import { leader, placeCards, type Rect } from './place'
import { patternBox, patternMarks } from './patterns'
import { iconMarks, mapMarks, picture, mapColors, projector, TREND_ICON, type Treatment } from './assets'
import { arc, chartPalette, onFill, partColors, rampColors } from './charts'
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
    const items = itemsOf(o), lead = items[0]?.lead ? items[0].lead + ' ' : '', t0 = (o as any).__pt ? { ...L.type[role], pt: (o as any).__pt } : L.type[role], t = lead ? { ...t0, bold: true } : t0
    const h = height(lead + items.map((i) => i.text).join('\n'), t, w, items.length, gapPt)
    boxes[o.id] = { x, y, w, h }; sizes[o.id] = t.pt; roles[o.id] = role
    return y + h
  }
  /** a figure (kpi) as value + caption (+ context), measured */
  const setFigure = (o: DesignObject, role: keyof Language['type'], x: number, y: number, w: number) => {
    if (o.kind !== 'kpi') return y
    const v = L.type[role], cap = L.type[((o as any).__cap ?? 'caption') as keyof Language['type']]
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
      const dir = key.slice(6), cp = chartPalette(L), gd = (d.objects.find((q) => q.id === id) as any)?.good as string | undefined, fill = dir === 'flat' ? '#9AA1A9' : gd ? ((dir === 'up') === (gd === 'rise') ? '#1E7B4F' : tintHex((L as any).alert ?? '#B4232F', 0.12)) : dir === 'up' ? cp.accent : cp.dark === '#FFFFFF' ? '#717C87' : cp.dark
      return disc(`mark-${id}`, `icon:${TREND_ICON[dir] ?? 'arrow-right'}`, { x, y: y - 3, w: size + 4, h: size + 4 }, fill, '#FFFFFF')
    }
    return key.startsWith('flag:') ? (decor.push({ id: `mark-edge-${id}`, kind: 'rule', box: { x: x - 0.75, y: y - 0.75, w: size + 1.5, h: size * 0.75 + 1.5 }, fill: '#B4BBC4' }), pic(`mark-${id}`, key, { x, y, w: size, h: size * 0.75 }, { fit: 'contain', align: 'left' })) : icon(`mark-${id}`, key, { x, y, w: size, h: size }, L.color.navy)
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
    const P = projector(o.map.view, b, o.map.fit), dark = o.map.theme === 'dark'
    // value bubbles (DESIGN-DEVICES C2, u10): a figure pinned with `bubble` gets a circle whose area is proportional to its
    // own bound value (the figure shown, so the size can never disagree with the number), the figure set inside it
    const pinned = d.objects.filter((x) => (x as any).anchor?.map === o.id)
    const numOf = (a: DesignObject) => { const t = a.kind === 'kpi' ? (a.value.numbers?.[0]?.text ?? a.value.text) : ''; const m0 = /−?-?[\d,]+(\.\d+)?/.exec(t); return m0 ? Math.abs(Number(m0[0].replace(/[−,]/g, (c0) => (c0 === '−' ? '-' : '')))) : NaN }
    const bub = pinned.filter((a) => a.kind === 'kpi' && (a as any).anchor.bubble && Number.isFinite(numOf(a))), vmax = Math.max(...bub.map(numOf), 1e-9), Rmax = Math.min(b.w, b.h) * 0.16
    const cp = chartPalette(L)
    // now-and-before circles that would overlap are moved apart; a thin line ties a moved circle to its country
    const RB = Math.min(b.w, b.h) * 0.12, nb = bub.filter((a) => (a as any).anchor.before) as any[], spot = nb.map((a) => { const [x, y] = P(a.anchor.lon, a.anchor.lat); return { x, y, x0: x, y0: y, r: Math.max(7, RB * Math.sqrt(numOf(a) / vmax)) } })
    for (let it = 0; it < 200; it++) for (let i = 0; i < spot.length; i++) for (let j = i + 1; j < spot.length; j++) {
      const s = spot[i]!, t = spot[j]!, dx = t.x - s.x || 0.5, dy = t.y - s.y || 0.5, l0 = Math.hypot(dx, dy), over = s.r + t.r + 6 - l0
      if (over > 0) { const k0 = Math.min(2, over / 2); s.x -= (dx / l0) * k0; s.y -= (dy / l0) * k0; t.x += (dx / l0) * k0; t.y += (dy / l0) * k0 }
    }
    const labW = 150, labH = 78, labs = spot.length ? placeCards(spot.map((q) => [q.x, q.y] as [number, number]), { w: labW, h: labH, area: [b.x + 6, b.y + 4, b.w - 12, b.h - 8], clear: 4, pad: 5, avoid: spot.map((q) => [q.x - q.r, q.y - q.r, 2 * q.r, 2 * q.r] as Rect) }) : []
    for (const a of bub) {
      const an = (a as any).anchor, sp = spot[nb.indexOf(a as any)], [px0, py0] = sp ? [sp.x, sp.y] : P(an.lon, an.lat), r = Math.max(10, Rmax * Math.sqrt(numOf(a) / vmax))
      if (px0 < b.x || px0 > b.x + b.w || py0 < b.y || py0 > b.y + b.h) { notes.push(`${a.id}: its point is outside the map; widen the view`); continue }
      if (an.before && a.kind === 'kpi') {
        // now and before (u03): a filled circle for the figure, a lighter one inside for the earlier figure, both areas to one
        // scale; the flag, the figure and the earlier figure stand beside it
        const was = /[\d,]+(\.\d+)?/.exec(a.context?.numbers?.[0]?.text ?? a.context?.text ?? ''), R1 = sp!.r, R2 = was ? RB * Math.sqrt(Number(was[0].replace(/,/g, '')) / vmax) : 0
        if (Math.hypot(sp!.x - sp!.x0, sp!.y - sp!.y0) > R1) { const lb = { x: Math.min(sp!.x, sp!.x0), y: Math.min(sp!.y, sp!.y0), w: Math.abs(sp!.x - sp!.x0) + 1, h: Math.abs(sp!.y - sp!.y0) + 1 }; decor.push({ id: `bubble-tie-${a.id}`, kind: 'graphic', box: lb, name: `frr-tie ${a.id}`, marks: [{ kind: 'path', name: `frr-tie ${a.id}`, paths: [[[sp!.x0, sp!.y0], [sp!.x, sp!.y]]], box: lb, stroke: dark ? '#8E98A2' : L.color.muted, width: 0.75 } as any] }) }
        for (const [k0, rr, fill] of ([['now', R1, vividAt((L as any).primary ?? L.color.navy, 0.14)], ['was', R2, lightAccentOf((L as any).primary ?? L.color.navy)]] as [string, number, string][]).sort((u, v) => v[1] - u[1])) if (rr > 0) decor.push({ id: `bubble-${a.id}-${k0}`, kind: 'badge', box: { x: px0 - rr, y: py0 - rr, w: 2 * rr, h: 2 * rr }, fill, text: '' })
        const q = labs[nb.indexOf(a as any)], mk = markOf(a)
        if (!q) { notes.push(`${a.id}: no room for its figure; show fewer`); (a as any).__inBubble = true; continue }
        const [e0] = leader([q[0], q[1], labW, labH], [px0, py0]), dl = Math.hypot(e0[0] - px0, e0[1] - py0)
        if (dl > R1 + 12) { const p1: [number, number] = [px0 + ((e0[0] - px0) * R1) / dl, py0 + ((e0[1] - py0) * R1) / dl], lb = { x: Math.min(p1[0], e0[0]), y: Math.min(p1[1], e0[1]), w: Math.abs(p1[0] - e0[0]) + 1, h: Math.abs(p1[1] - e0[1]) + 1 }; decor.push({ id: `bubble-lead-${a.id}`, kind: 'graphic', box: lb, name: `frr-leader ${a.id}`, marks: [{ kind: 'path', name: `frr-leader ${a.id}`, paths: [[p1, e0]], box: lb, stroke: dark ? '#8E98A2' : L.color.muted, width: 0.75 } as any] }) }
        if (mk) markAt(a.id, mk, q[0] + 2, q[1] + 8, 22)
        setFigure(a, 'cellFigure', q[0] + 30, q[1] + 2, labW - 30); (a as any).__inBubble = true; if (dark || (L as any).dark) (a as any).tone = 'onDark'
        continue
      }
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
  // the flags of the countries covered, at the foot (u01): a line of their own under the source
  const shown = d.objects.filter((o) => o.kind === 'image' && o.role === 'flag' && (o as any).group === 'countries') as any[]
  const flagLine = shown.length ? 20 : 0
  if (flagLine) {
    const lab = P.countries ?? 'Countries shown:', lx = M + m.measure(lab, { fontFamily: L.type.footnote.font, fontSizePx: px(L.type.footnote.pt), bold: false, italic: false }) + 14
    decor.push({ id: 'countries-label', kind: 'label', box: { x: M, y: H - 34, w: 200, h: 16 }, text: lab, pt: L.type.footnote.pt, color: L.color.muted, align: 'left' })
    shown.forEach((o, i) => { const b = { x: lx + i * 32, y: H - 33, w: 20, h: 14 }; pic(o.id, o.asset, b, { fit: 'contain' }); boxes[o.id] = b })
    footTop -= flagLine
    if (source) { boxes[source.id]!.y -= flagLine; const fl = decor.find((q) => q.id === 'foot-line'); if (fl) fl.box = { ...fl.box, y: fl.box.y - flagLine } }
  }
  const top0 = mh + (L.frame.masthead ? 34 : ruled && L.frame.tracker === false ? 34 : 48)

  const headline = one((o) => o.kind === 'text' && o.role === 'headline')!
  const stand = one((o) => o.kind === 'text' && o.role === 'standfirst')
  const kicker = one((o) => o.kind === 'text' && o.role === 'kicker')
  /** headline (two lines at most, else the smaller headline size) and standfirst, from y within width w */
  const header = (x: number, y: number, w: number, maxLines = 2, standW = w) => {
    if (kicker) y = setText(kicker, 'kicker', x, y, w) + 8
    // a topic icon left of the headline with its name under it (u09), or the flag of the country shown at the right (u01)
    const hm = markOf(headline), hy = y
    if (hm?.startsWith('icon:')) { disc('topic', hm, { x, y: y + 2, w: 70, h: 70 }, chartPalette(L).focus, '#FFFFFF'); if (P.topic) decor.push({ id: 'topic-name', kind: 'label', box: { x: x - 14, y: y + 76, w: 98, h: 18 }, text: P.topic, pt: 10.5, bold: true, color: L.color.ink, align: 'center' }); x += 92; w -= 92; standW -= 92 }
    else if (hm?.startsWith('flag:')) { pic('topic-flag', hm, { x: x + w - 54, y: y + 6, w: 54, h: 36 }, { fit: 'contain' }); w -= 80 }
    let role: keyof Language['type'] = 'headline'
    const lines = lineCount(m, L.type.headline.font, textOf(headline), L.type.headline.pt, w, true)
    if (lines > maxLines) role = 'headlineSmall'
    if (lineCount(m, L.type[role].font, textOf(headline), L.type[role].pt, w, true) > maxLines + 1) notes.push('the headline runs long; shorten it')
    y = setText(headline, role, x, y, w)
    if (stand) y = setText(stand, 'standfirst', x, y + 8, standW)
    if (P.tag) { decor.push({ id: 'caveat-tag', kind: 'label', box: { x, y: y + 4, w: 240, h: 18 }, text: P.tag, pt: 9.5, bold: true, color: L.color.muted, align: 'left' }); y += 22 }
    if (hm?.startsWith('icon:')) y = Math.max(y, hy + (P.topic ? 96 : 76))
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
    const textH = (o: DesignObject, r: number, w: number) => o.kind === 'text' ? height(itemsOf(o).map((i) => i.text).join('\n'), L.type[roleIn(o, r)], w, itemsOf(o).length, 3) : o.kind === 'kpi' ? Math.ceil(lineH(L.type[mp.figure === 'large' ? 'heroMid' : 'cellFigure'])) + height(o.label, L.type.caption, w) + 4 : 0
    const badgeW = (o: DesignObject) => { const c = (o as any).cell; return c?.icon ? 44 : c?.flag ? 44 : c?.badge ? 34 : 0 }
    const logos = cells.some((o) => o.cell.r === 0 && (o.cell as any).logo)
    const headH = mp.header ? Math.max(logos ? 40 : 0, ...cells.filter((o) => o.cell.r === 0).map((o) => textH(o, 0, colW[o.cell.c]!))) + 18 : 0
    // tiers calibrated to the references (u02 cards): deep, structure colour, vivid accent (white text), soft accent (ink text)
    const CP = chartPalette(L), CHIP = { 1: L.color.navyDeep, 2: L.color.navy, 3: CP.accent, 4: CP.accentSoft } as Record<number, string>
    const rows = R - (mp.header ? 1 : 0), rowH = (b.h - headH) / Math.max(1, rows)
    // short cells in tall rows are set as large as they fit on one line (to 18 pt); the header stands on a dark band
    const body = cells.filter((o) => o.kind === 'text' && !(o.cell.r === 0 && mp.header)) as any[], plain = (o: any) => itemsOf(o).map((i: any) => (i.lead ? i.lead + ' ' : '') + i.text).join(' ')
    const bigPt = body.length && body.every((o) => itemsOf(o).length === 1) ? [18, 16, 15, 14, 13].find((pt) => rowH >= pt * 3 && body.every((o) => lineCount(m, L.type.cell.font, plain(o), pt, colW[o.cell.c]! - badgeW(o) - 12, true) <= (plain(o).length > 26 ? 2 : 1))) : undefined
    if (bigPt && bigPt > L.type.cell.pt) for (const o of body) if (o.accent !== 'focus') o.__pt = plain(o).length > 26 ? Math.min(bigPt, 14) : bigPt
    const band = !!mp.header && !logos && R > 2 && L.frame.panelMarker !== 'line'
    if (band) { decor.push({ id: `matrix-band-${slot ?? ''}`, kind: 'rule', box: { x: b.x, y: b.y, w: b.w, h: headH }, fill: (L as any).dark ? L.color.surfaceDeep : deepOf((L as any).primary ?? L.color.navy) }); for (const o of cells) if (o.cell.r === 0) (o as any).__color = '#FFFFFF' }
    for (const o of cells) {
      const { r, c: ci } = o.cell, x0 = colX[ci]! + badgeW(o), w0 = colW[ci]! - badgeW(o)
      if (r === 0 && mp.header) {
        const h = textH(o, 0, w0), logo = (o.cell as any).logo as string | undefined
        setText(o, 'cellHead', x0 + (ci === 0 ? 10 : 0), b.y + (headH - h) / 2, w0 - 8)
        if (logo) { // logos at equal visual area (a stacked mark is taller than a wide wordmark), on the header baseline
          const r = picture(logo, 1000, 100, { fit: 'contain' }), asp = r ? r.w / r.h : 5, lh = Math.min(30, Math.max(16, Math.sqrt(2200 / asp)))
          pic(`logo-${o.id}`, logo, { x: x0, y: b.y + headH - 12 - lh, w: Math.min(w0, lh * asp), h: lh }, { fit: 'contain', align: 'left' })
        }
        continue
      }
      const top = b.y + headH + (r - (mp.header ? 1 : 0)) * rowH
      if (o.kind === 'viz') { boxes[o.id] = { x: x0, y: top + 12, w: w0, h: rowH - 24 }; continue }
      const h = Math.min(rowH - 8, (o as any).__pt ? height(itemsOf(o as any).map((i) => i.text).join('\n'), { ...L.type[roleIn(o, r)], pt: (o as any).__pt }, w0) : textH(o, r, w0)), yy = top + (rowH - h) / 2
      if (o.kind === 'kpi') { setFigure(o, mp.figure === 'large' ? 'heroMid' : 'cellFigure', x0, yy, w0); continue }
      const chip = (o.cell as any).chip as number | undefined
      if (chip && o.kind === 'text') { // a pill as wide as its words, in the tier's tone (decoration under the text)
        const t = (o as any).__pt ? { ...L.type.cell, pt: (o as any).__pt as number } : L.type.cell, tw0 = Math.min(w0, m.measure(itemsOf(o).map((i) => (i.lead ? i.lead + ' ' : '') + i.text).join(' '), { fontFamily: t.font, fontSizePx: px(t.pt), bold: true, italic: false }) + 6)
        const lines = Math.max(1, lineCount(m, t.font, itemsOf(o).map((i) => (i.lead ? i.lead + ' ' : '') + i.text).join(' '), t.pt, w0, true)), ph = Math.ceil(lineH(t) * lines) + 10 // the pill hugs the text lines, centred on them
        decor.push({ id: `chip-${o.id}`, kind: 'card', box: { x: x0 - 9, y: yy - 4, w: tw0 + 18, h: ph }, fill: CHIP[chip] ?? L.color.surface, round: true })
        ;(o as any).__chipText = onFill(CHIP[chip] ?? L.color.surface, L) // text that reads on this tier
      }
      setText(o, roleIn(o, r), x0, yy, w0)
      const cf = (o.cell as any).flag as string | undefined, ci0 = (o.cell as any).icon as string | undefined, dark = (o as any).tone === 'onDark'
      if (cf) decor.push({ id: `flag-edge-${o.id}`, kind: 'rule', box: { x: colX[ci]! + 1.25, y: yy + h / 2 - 15.75, w: 29.5, h: 22.5 }, fill: '#B4BBC4' })
      if (cf) pic(`flag-${o.id}`, `flag:${cf.toLowerCase()}`, { x: colX[ci]! + 2, y: yy + h / 2 - 15, w: 28, h: 21 }, { fit: 'contain', align: 'left' })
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
      const lit = i === (P.current ?? -1), hasIc = groups.some((q) => String((one((o) => o.kind === 'text' && o.role !== 'label' && (o as any).group === q) as any)?.mark ?? '').startsWith('icon:'))
      const mk = (name as any)?.mark as string | undefined, ix = mk?.startsWith('icon:') ? 76 : 0
      // with icons (today's-agenda page): the number inside an outlined circle, a large line icon, the section in large type;
      // the current section bright white, the others muted, so the eye lands on where we are
      const dim = P.current != null && !lit ? '#7F8BA6' : '#FFFFFF'
      if (hasIc) {
        const r = 24, ccx = nx + r, ccy = yy + 22, pts = Array.from({ length: 49 }, (_, q) => [ccx + r * Math.cos((2 * Math.PI * q) / 48), ccy + r * Math.sin((2 * Math.PI * q) / 48)] as [number, number])
        decor.push({ id: `agenda-circle-${g}`, kind: 'graphic', box: { x: ccx - r, y: ccy - r, w: 2 * r, h: 2 * r }, name: `frr-agenda circle ${g}`, marks: [{ kind: 'path', name: `frr-agenda circle ${g}`, paths: [pts], box: { x: ccx - r, y: ccy - r, w: 2 * r, h: 2 * r }, stroke: dim, width: 1.5 } as any] })
        if (num) { (num as any).__center = true; (num as any).__color = dim; (num as any).__pt = 20; setText(num, 'navNumber', ccx - r, ccy - 15, 2 * r); (num as any).tone = 'onDark' }
        if (ix) icon(`agenda-ic-${g}`, mk!, { x: nx + 2 * r + 30, y: yy - 4, w: 52, h: 52 }, dim)
        if (name) { (name as any).tone = 'onDark'; (name as any).__color = dim; (name as any).__noMark = true; setText(name, 'navItem', nx + 2 * r + 30 + (ix ? 52 + 34 : 0), yy + 8, W - nx - 2 * r - 30 - (ix ? 86 : 0) - M) }
      } else {
        if (num) { setText(num, 'navNumber', nx, yy, 64); (num as any).tone = 'onDark'; if (lit) (num as any).__color = L.color.gold }
        if (name) { (name as any).tone = 'onDark'; setText(name, 'navItem', nx + 84, yy + 8, W - nx - 84 - M) }
      }
      if (i === (P.current ?? -1) && !hasIc) rule(`agenda-mark-${g}`, { x: panelX, y: yy + 4, w: 6, h: 34 }, L.color.gold)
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
    const y0s = split ? top0 + 30 : y + (L.frame.titleRule !== false ? 22 : 26), bottom = Math.min(footTop - 12, fullPanel && source ? H - 18 - height(textOf(source), L.type.footnote, panelX - 24 - M) - 22 : Infinity)
    if (split && source) { // the source line sits under the content, beside the field
      const sx = fieldW + 40, sw = W - M - sx, h = height(textOf(source), L.type.footnote, sw)
      boxes[source.id] = { x: sx, y: H - 18 - h, w: sw, h }
      const fl = decor.find((x) => x.id === 'foot-line'); if (fl) fl.box = { x: sx, y: H - 18 - h - 10, w: sw, h: 0.75 }
    }
    let x = M
    const roleOf = (o: DesignObject): keyof Language['type'] => o.kind !== 'text' ? 'body'
      : o.role === 'exhibit' ? 'exhibit' : o.role === 'unit' ? 'unit' : o.role === 'lead' ? 'lead' : o.role === 'conclusion' ? 'conclusion' : o.role === 'label' ? 'label' : o.role === 'note' ? 'bodySmall' : 'body'
    const GAP = 16
    // cards matched to the parts of the stacked exhibit on the page (u02): same colours, same order
    const stackViz = d.objects.find((o) => o.kind === 'viz' && (o.viz.subtype === 'percent' || o.viz.subtype === 'stacked')) as any
    const cardN = Math.max(0, ...d.objects.map((o) => ((o as any).card ?? -1) + 1)), cardCols = stackViz?.viz.view.transform === 'buckets' ? rampColors(L, cardN) : partColors(L, cardN)
    const isCard = (o: DesignObject | undefined) => o?.kind === 'text' && typeof (o as any).card === 'number'
    const cardTextH = (o: DesignObject, w: number) => { const it = itemsOf(o as any)[0]!; return height(it.lead ?? '', L.type.exhibit, w) + height(it.text, L.type.lead, w) }
    let y0 = y0s
    // chevron banners (u15): each column opens with its title on a deep arrow-shaped band, the first pointing into the next,
    // the later ones notched to receive it; for a before/after or two-view comparison. The banner is the column's first
    // exhibit text, set white and bold; the column's content starts under the tallest banner
    if (P.banners && !split && columns.length > 1) {
      const cpB = chartPalette(L), tip = 18
      let bx = M
      const bs = columns.map((col) => { const w = cols(col.span), x0 = bx; bx += w + G; const o = col.slots.flatMap((sl) => d.objects.filter((q) => (q as any).slot === sl)).find((q) => q.kind === 'text' && q.role === 'exhibit') as any; return { x0, w, o } })
      const tw = (b: typeof bs[number], i: number) => b.w + (i < bs.length - 1 ? G - 4 : 0) - (i ? tip + 14 : 0) - tip - 18
      const bh = Math.max(44, ...bs.map((b, i) => b.o ? height(textOf(b.o), { ...L.type.exhibit, bold: true }, tw(b, i)) + 20 : 0))
      bs.forEach((b, i) => {
        const x0 = b.x0, x1 = b.x0 + b.w + (i < bs.length - 1 ? G - 4 : 0), yb = y0
        const pts: [number, number][] = [[x0, yb], [x1 - tip, yb], [x1, yb + bh / 2], [x1 - tip, yb + bh], [x0, yb + bh], ...(i ? [[x0 + tip, yb + bh / 2] as [number, number]] : []), [x0, yb]]
        decor.push({ id: `banner-${i}`, kind: 'graphic', box: { x: x0, y: yb, w: x1 - x0, h: bh }, name: `frr-banner ${i}`, marks: [{ kind: 'path', name: `frr-banner ${i}`, paths: [pts], box: { x: x0, y: yb, w: x1 - x0, h: bh }, stroke: cpB.dark, width: 0.01, fill: cpB.dark, closed: true } as any] })
        if (b.o) { const th = height(textOf(b.o), { ...L.type.exhibit, bold: true }, tw(b, i)); setText(b.o, 'exhibit', x0 + (i ? tip + 14 : 16), yb + (bh - th) / 2, tw(b, i)); b.o.tone = 'onDark'; b.o.__banner = true }
      })
      y0 += bh + 18
    }
    for (const col of columns) {
      const w = cols(col.span), last = col === columns[columns.length - 1], first = col === columns[0]
      // in a split layout the content columns sit right of the field
      const cx = split && !first ? Math.max(x, fieldW + 40) : x
      x = cx + w + G
      // two charts side by side are always set apart by a line (rule)
      const hasViz = (q: typeof col | undefined) => !!q && !q.tint && q.slots.some((sl) => d.objects.some((o) => (o as any).slot === sl && o.kind === 'viz'))
      if ((P.dividers || (hasViz(col) && hasViz(columns[columns.indexOf(col) - 1]) && !d.objects.some((o) => o.kind === 'viz' && (o.draw as any)?.form === 'opened'))) && !first && !(col.tint && fullPanel && last)) rule(`divider-${cx}`, { x: cx - G / 2 - 6, y: y0 + 4, w: 0.75, h: bottom - y0 - 8 }, L.color.hair)
      if (col.tint) {
        const full = fullPanel && last, px0 = full ? panelX : cx - 22
        const figuresOnly = col.tint === 'dark' && col.slots.every((sl) => d.objects.filter((o) => (o as any).slot === sl).every((o) => o.kind === 'kpi'))
        if (figuresOnly) for (const sl of col.slots) for (const o of d.objects) if ((o as any).slot === sl) (o as any).__cap = 'lead'
        const darkTint = col.tint === 'dark', P0 = (L as any).primary ?? L.color.navy
        // a dark panel (u11, library s6): full height to the slide edge, a native gradient from the deep shade to the focus
        // colour; its text set white and its figures in the accent
        const tb = darkTint && last ? { x: px0, y: 0, w: W - px0, h: H } : full ? { x: px0, y: 0, w: W - px0, h: H } : { x: px0, y: y0 - 16, w: last ? W - px0 : w + 44, h: last ? H - (y0 - 16) : bottom - y0 + 28 }
        decor.push({ id: `col-tint-${cx}`, kind: 'rule', box: tb, fill: darkTint ? deepOf(P0) : L.color.panel ?? L.color.surface,
          ...(darkTint ? { gradient: { from: deepOf(P0), to: isAmber(P0) ? '#2F4A6D' : vividAt(P0, 0.1), angle: 60 } } : {}) })
        if (darkTint) for (const sl of col.slots) for (const o of d.objects) if ((o as any).slot === sl && (o.kind === 'text' || o.kind === 'kpi')) (o as any).tone = 'onDark'
        // the chevron marker on the panel's border, level with the panel's first heading
        if (full && L.frame.panelMarker === 'line') decor.push({ id: 'panel-edge', kind: 'rule', box: { x: px0, y: 0, w: 1.5, h: H }, fill: L.color.gold })
        else if (last && L.frame.panelMarker !== 'line' && !figuresOnly) {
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
      // a full-height panel's claims are set large (16 pt, the references' size; less only when they would not fit) and follow
      // one another from the top, without rules between them (rule)
      const panelText = !!col.tint && fullPanel && last && objs.some((o) => o.kind === 'text' && o.role === 'lead' && !isCard(o)) && objs.every((o) => o.kind === 'text' || o.kind === 'kpi')
      if (panelText) {
        const texts = objs.filter((o) => o.kind === 'text' && !isCard(o)) as any[], room = (bottom - Math.min(y0, top0 + 64)) * 0.94
        for (const pt of [18, 17, 16, 15, 14, 13]) {
          const need = objs.reduce((a, o) => a + 26 + (o.kind === 'text' ? height(`${itemsOf(o)[0]?.lead ?? ''} ${itemsOf(o).map((q) => q.text).join(' ')}`, { ...L.type[roleOf(o)], pt, bold: true }, ow - (markOf(o) ? MARK : 0)) : 110), 0)
          if (need <= room || pt === 13) { for (const o of texts) if (['lead', 'exhibit'].includes(o.role)) o.__pt = Math.max(pt, L.type[roleOf(o)].pt); break }
        }
      }
      // an exhibit title and its unit share one line when they fit (bold title, regular unit after a comma), as in the
      // references: the unit object is then folded into the title and takes no space of its own
      const seq = col.slots.flatMap((sl) => d.objects.filter((o) => (o as any).slot === sl))
      seq.forEach((o, i) => {
        const n = seq[i + 1]
        if (o.kind !== 'text' || o.role !== 'exhibit' || n?.kind !== 'text' || n.role !== 'unit' || (o as any).mark || (o as any).__banner) return
        const t = L.type.exhibit, whole = `${textOf(o)}, ${textOf(n)}`
        if (m.measure(whole, { fontFamily: t.font, fontSizePx: px(t.pt), bold: true, italic: false }) + 8 <= ow) { (o as any).__unit = textOf(n); (n as any).__inlined = true; boxes[n.id] = { x: 0, y: 0, w: 0, h: 0 } }
      })
      for (const sl of col.slots) {
        const so = d.objects.filter((o) => (o as any).slot === sl)
        if (!so.length) continue
        if (so.some(isMatrix) || so.some((o) => !!(o as any).node)) { items.push({ o: so, h: 0, fill: true, slot: sl }); continue }
        if (so.every((o) => o.kind === 'shape' && (o as any).role === 'asset')) { items.push({ o: so, h: 0, fill: true, slot: sl }); continue }
        for (const o of so) {
          if ((o as any).__inlined || (o as any).__banner) continue
          const mw = ow - (markOf(o) ? MARK : 0)
          if (o.kind === 'viz' || o.kind === 'map' || (o.kind === 'image' && o.role === 'photo')) items.push({ o: [o], h: 0, fill: true, slot: sl })
          else if (o.kind === 'image') items.push({ o: [o], h: o.role === 'logo' ? 64 : 34, fill: false, slot: sl })
          else if (o.kind === 'kpi' && o.variant === 'circle') items.push({ o: [o], h: Math.min(mw, 170), fill: false, slot: sl })
          else if (o.kind === 'kpi') items.push({ o: [o], h: Math.ceil(lineH(L.type[o.variant === 'hero' ? 'hero' : 'heroSmall']) * 1.04) + 8 + height(o.label, L.type[((o as any).__cap ?? 'caption') as keyof Language['type']], mw) + (o.context ? height(o.context.text, L.type.bodySmall, mw) + 4 : 0), fill: false, slot: sl })
          else if (isCard(o)) items.push({ o: [o], h: cardTextH(o, ow - 32) + 22, fill: false, slot: sl })
          else if (o.kind === 'text') {
            const items0 = itemsOf(o), t = (o as any).__pt ? { ...L.type[roleOf(o)], pt: (o as any).__pt as number } : L.type[roleOf(o)], lead = items0[0]?.lead ? items0[0].lead + ' ' : ''
            const extra = o.role === 'exhibit' || o.role === 'conclusion' ? 12 : 0
            const tb = lead ? { ...t, bold: true } : t // a bold lead-in widens the first line: measure the block bold
            items.push({ o: [o], h: height(lead + items0.map((i) => i.text).join('\n'), tb, mw, items0.length, 6) + extra, fill: false, slot: sl })
          }
        }
      }
      // a second exhibit stacked under a first is set apart by a rule across the column (u01)
      const apart = (i: number) => items[i]!.fill && items[i + 1]?.o[0]?.kind === 'text' && (items[i + 1]!.o[0] as any).role === 'exhibit'
      // a plain column that holds only claims: each becomes a light card with an accent edge, all the same height, filling the
      // column, the text as large as it fits (to 16 pt)
      // (beside an illustration the column may open with its title)
      const drawn = d.objects.some((o) => o.kind === 'image' && String((o as any).asset).startsWith('art:'))
      const claimHead = drawn && items.length > 2 && items[0]!.o[0]!.kind === 'text' && (items[0]!.o[0] as any).role === 'exhibit' ? items[0]! : null, claims = claimHead ? items.slice(1) : items, cy0 = claimHead ? y0 + claimHead.h + GAP : y0
      const claimsOnly = !col.tint && !(L as any).dark && columns.length > 1 && claims.length >= 2 && claims.length <= 5 && claims.every((it) => it.o.length === 1 && it.o[0]!.kind === 'text' && (it.o[0] as any).role === 'lead' && !isCard(it.o[0]))
      if (claimsOnly) {
        const gapC = 12, ch0 = Math.min(150, (bottom - cy0 - gapC * (claims.length - 1)) / claims.length), tall = (pt: number) => Math.max(...claims.map((it) => { const o = it.o[0] as any, q = itemsOf(o)[0]!; return height(`${q.lead ?? ''} ${q.text}`, { ...L.type.lead, pt, bold: true }, ow - 40 - (markOf(o) ? MARK : 0)) }))
        const pt = [16, 15, 14, 13].find((q) => tall(q) <= ch0 - 20) ?? 13
        if (tall(pt) <= ch0 - 12) {
          if (claimHead) { const o = claimHead.o[0] as any; setText(o, roleOf(o), ox, y0, ow); decor.push({ id: `claim-rule-${o.id}`, kind: 'rule', box: { x: ox, y: y0 + claimHead.h - 4, w: ow, h: 1 }, fill: L.color.ink }) }
          claims.forEach((it, i) => {
            const o = it.o[0] as any, yy = cy0 + i * (ch0 + gapC), mk = markOf(o); o.__pt = pt
            decor.push({ id: `claim-${o.id}`, kind: 'rule', box: { x: ox, y: yy, w: ow, h: ch0 }, fill: '#F2F4F6' }, { id: `claim-edge-${o.id}`, kind: 'rule', box: { x: ox, y: yy, w: 5, h: ch0 }, fill: chartPalette(L).accent })
            const q = itemsOf(o)[0]!, h = height(`${q.lead ?? ''} ${q.text}`, { ...L.type.lead, pt, bold: true }, ow - 40 - (mk ? MARK : 0)), ty = yy + (ch0 - h) / 2
            if (mk) markAt(o.id, mk, ox + 22, yy + ch0 / 2 - (mk.startsWith('flag:') ? 10 : 13), 27)
            setText(o, 'lead', ox + 22 + (mk ? MARK : 0), ty, ow - 40 - (mk ? MARK : 0))
          })
          continue
        }
      }
      const step = (i: number) => { const o = items[i]!.o[0]!, n = items[i + 1]?.o[0]; if (apart(i)) return 34; return o.kind === 'text' && o.role === 'exhibit' && n?.kind === 'text' && n.role === 'unit' ? 4 : GAP }
      const fixed = items.reduce((a, it) => a + it.h, 0) + items.slice(0, -1).reduce((a, _, i) => a + step(i), 0)
      const fills = items.filter((it) => it.fill).length
      const full0 = !!col.tint && last
      const colTop = col.tint && fullPanel && last ? Math.min(y0, top0 + 64) : split && first ? titleEnd + 26 : y0
      // filling blocks share the free height by weight (default equal): a main table can take two thirds
      const weightOf = (it: { slot: string }) => P.matrices?.[it.slot]?.weight ?? 1, wsum = items.filter((it) => it.fill).reduce((a, it) => a + weightOf(it), 0)
      const free = bottom - colTop - fixed, shareOf = (it: { slot: string }) => Math.max(60, (free * weightOf(it)) / (wsum || 1))
      const share = fills ? Math.max(60, free / fills) : 0
      if (!fills && y0 + fixed > bottom) notes.push(`column ${cx}: the blocks are taller than the slide`)
      const leads = items.filter((it) => it.o[0]!.kind === 'text' && (it.o[0] as any).role === 'lead' && !isCard(it.o[0])).length
      const spare = fills ? 0 : Math.max(0, bottom - (col.tint && fullPanel && last ? Math.min(y0, top0 + 64) : y0) - fixed), extraGap = panelText ? Math.min(34, Math.max(6, (spare * 0.5) / Math.max(1, leads - 1))) : leads > 1 ? Math.min(64, (spare * 0.8) / (leads - 1)) : 0
      // a full-height panel is free of the title block: its content may start higher than the exhibits beside it
      let cy = colTop
      // a dark panel of figures only: the figures spread down the whole panel instead of stacking at its top
      const figures = full0 && items.length > 1 && items.every((it) => (it.o[0] as any).__cap)
      const figGap = figures ? Math.min(90, Math.max(GAP, (H * 0.76 - fixed) / (items.length - 1) + GAP)) : 0
      if (figures) cy = (H - (fixed + (items.length - 1) * (figGap - GAP))) / 2
      items.forEach((it, i) => {
        const prev = items[i - 1]?.o[0], o = it.o[0]!
        // hairline between consecutive commentary blocks; heavier rule above the conclusion
        if (isCard(o)) { /* cards carry their own separation */ }
        else if (o.kind === 'text' && o.role === 'lead' && prev?.kind === 'text' && prev.role === 'lead') cy += extraGap
        if (!panelText && !isCard(o) && o.kind === 'text' && o.role === 'lead' && prev?.kind === 'text' && prev.role === 'lead') rule(`lead-rule-${o.id}`, { x: ox, y: cy - (GAP + extraGap) / 2 - 0.5, w: ow, h: 0.75 }, L.color.hair)
        // with nothing to fill, the conclusion sits at the foot of its column, level with its neighbour's last row
        if (o.kind === 'text' && o.role === 'conclusion' && !fills && i === items.length - 1) cy = Math.max(cy, bottom - it.h)
        if (o.kind === 'text' && o.role === 'conclusion') { rule(`concl-rule-${o.id}`, { x: ox, y: cy, w: ow, h: 1.5 }, (L.color.rule ?? L.color.ink)); cy += 12 }
        if (it.fill && it.o.some(isMatrix)) { const h = shareOf(it); matrix(it.o, { x: ox, y: cy, w: ow, h }, it.slot); cy += h }
        else if (it.fill && it.o.some((o) => !!(o as any).node)) { diagram(it.o, { x: ox, y: cy, w: ow, h: share }); cy += share }
        else if (it.fill && it.o[0]!.kind === 'shape') { for (const a of it.o) asset(a as any, { x: ox, y: cy, w: ow, h: share }); cy += share }
        else if (it.fill && o.kind === 'map') { placeMap(o, { x: ox, y: cy, w: ow, h: share }); cy += share }
        else if (it.fill && o.kind === 'image') { const b0 = { x: ox, y: cy, w: ow, h: share }; pic(o.id, o.asset, b0, { fit: o.fit ?? 'cover', focus: o.focus, treatment: o.treatment }); boxes[o.id] = b0; cy += share }
        else if (o.kind === 'image') { const b0 = { x: ox, y: cy, w: ow, h: o.role === 'logo' ? 60 : 30 }; pic(o.id, o.asset, b0, { fit: 'contain', align: 'left' }); boxes[o.id] = b0; cy += b0.h }
        else if (it.fill) { const h = shareOf(it); placeChart(o, { x: ox, y: cy, w: ow, h }); cy += h }
        else if (o.kind === 'kpi' && o.variant === 'circle') {
          // a circled total (library s43): an outlined circle, the figure in the bold serif and its label inside it
          const d0 = Math.min(ow, 170), cx0 = ox + (ow - d0) / 2
          decor.push({ id: `kpi-ring-${o.id}`, kind: 'badge', box: { x: cx0, y: cy, w: d0, h: d0 }, stroke: (o as any).tone === 'onDark' ? '#FFFFFF' : L.color.ink, text: '' })
          const fh = lineH(L.type.heroSmall)
          setFigure(o, 'heroSmall', cx0 + d0 * 0.15, cy + d0 / 2 - fh * 0.8, d0 * 0.7)
          ;(o as any).__center = true; cy += d0
        }
        else if (o.kind === 'kpi') { const mk = markOf(o); if (mk) markAt(o.id, mk, ox, cy + 6); cy = setFigure(o, o.variant === 'hero' ? 'hero' : 'heroSmall', ox + (mk ? MARK : 0), cy, ow - (mk ? MARK : 0)) }
        else if (isCard(o)) {
          const fill = cardCols[(o as any).card]!, h = it.h
          decor.push({ id: `part-card-${o.id}`, kind: 'card', box: { x: ox, y: cy, w: ow, h }, fill, round: true })
          boxes[o.id] = { x: ox + 16, y: cy + 15, w: ow - 32, h: h - 18 }; sizes[o.id] = L.type.lead.pt; roles[o.id] = 'lead'
          if (onFill(fill, L) === '#FFFFFF') (o as any).tone = 'onDark'
          cy += h
        }
        else if (o.kind === 'text') {
          const mk = markOf(o)
          if (mk) markAt(o.id, mk, ox, cy + 1, mk.startsWith('flag:') ? 26 : 24)
          cy = setText(o, roleOf(o), ox + (mk ? MARK : 0), cy, ow - (mk ? MARK : 0))
          if (o.kind === 'text' && o.role === 'conclusion') cy += 2
          // the exhibit's hairline goes under its unit line when one follows, else under the exhibit title
          const next = items[i + 1]?.o[0]
          if ((o.role === 'exhibit' && !(next?.kind === 'text' && next.role === 'unit')) || (o.role === 'unit' && prev?.kind === 'text' && prev.role === 'exhibit')) { if (i < 2 || col.tint || !items.slice(0, i).some((q) => q.fill)) rule(`ex-rule-${o.id}`, { x: ox, y: cy + 6, w: ow, h: 0.75 }, (L.color.rule ?? L.color.ink)); cy += 12 }
        }
        if (!figures && apart(i)) rule(`module-rule-${o.id}`, { x: ox, y: cy + 14, w: ow, h: 0.75 }, L.color.muted)
        cy += figures ? figGap : step(i)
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
    const corner = P.art === 'corner', full = P.art === 'full', ac = P.artCols ?? 7, artX = full ? 0 : corner ? W * 0.6 : W - (cols(ac) + M + 12)
    // corner (u19, u20): the photograph in the bottom-right corner, melting into the page on its top and left
    const artBox = full ? { x: 0, y: 0, w: W, h: H } : corner ? { x: artX, y: H * 0.52, w: W - artX, h: H * 0.48 } : { x: artX, y: 0, w: W - artX, h: H }
    const tr0: Treatment[] = corner ? ['duotone', 'fade-left', 'fade-top', ...(paper && !(L as any).dark ? ['to-paper' as Treatment] : [])] : full ? ['fade-left'] : []
    const drawn = art?.kind === 'image' && String(art.asset).startsWith('art:') // an illustration stands clear of the edges
    const inset = { x: artBox.x + 28, y: artBox.y + (corner ? 8 : 70), w: artBox.w - 68, h: artBox.h - (corner ? 40 : 140) }
    if (art?.kind === 'image') { pic(art.id, art.asset, drawn ? inset : artBox, { fit: 'cover', focus: art.focus, treatment: art.treatment ?? tr0 }); boxes[art.id] = artBox }
    else if (art) placeMap(art, artBox)
    const tw = full ? cols(6) : corner ? cols(7) : artX - M - 44
    let y = 64
    const kick = one((o) => o.kind === 'text' && (o.role === 'kicker' || o.role === 'label') && !(o as any).cell && !(o as any).anchor)
    if (kick) y = setText(kick, 'label', M, y, tw) + 20
    if (paper && !(L as any).dark) { (headline as any).accent = 'ink'; y = Math.max(y, H * 0.38) } // the title sits left of centre (u19)
    else { rule('cover-rule', { x: M, y, w: 56, h: 2.5 }, L.color.goldSoft); y += 22 }
    const big = lineCount(m, L.type.display.font, textOf(headline), L.type.display.pt, tw, true) <= 4
    y = setText(headline, big ? 'display' : 'headline', M, y, tw) + 10
    if (stand) y = setText(stand, 'standfirst', M, y, tw) + 22
    // the line fan sweeps over the faded edge of a corner photograph instead of being cut by its box
    if (corner) { const pat = decor.filter((q) => q.id.startsWith('pattern-')); for (const q of pat) { decor.splice(decor.indexOf(q), 1); decor.push(q) } }
    const cells = of((o) => !!(o as any).cell)
    if (source) {
      const stw = corner ? Math.min(tw, W * 0.31) : tw // clear of the line fan
      const h = height(textOf(source), L.type.footnote, stw)
      boxes[source.id] = { x: M, y: H - 26 - h, w: stw, h }; footTop = H - 26 - h - 12
      const fl = decor.find((x) => x.id === 'foot-line'); if (fl) { fl.box = { x: M, y: footTop, w: stw, h: 0.75 }; fl.fill = paper ? L.color.hair : '#2C6580' }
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
    const n = Math.max(1, steps.length), cw = (W - 2 * M) / n, R = Math.min(68, cw * 0.27), cp = chartPalette(L), ringCol = (L as any).dark ? cp.accent : cp.focus
    // the rings rest on the arrow (the line runs through their feet); text as large as the page allows, up to 16 pt
    const objsOf = (sk: number) => d.objects.filter((o) => (o as any).step?.k === sk), roleP = (o: DesignObject): keyof Language['type'] => (o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'lead')
    const roomH = footTop - 24 - y - 2 * R - 30
    let pt = 16
    const need = (q: number) => Math.max(...steps.map((sk) => objsOf(sk).reduce((a, o) => a + height(textOf(o), { ...L.type[roleP(o)], pt: roleP(o) === 'exhibit' ? Math.max(14, q) : q }, roleP(o) === 'exhibit' ? cw - 64 : cw - 28) + 10, 0)))
    while (pt > 12 && need(pt) > roomH) pt -= 0.5
    const blockH = 2 * R + 30 + need(pt), top1 = y + Math.max(0, (footTop - 24 - y - blockH) * 0.4), lineY = top1 + 2 * R - 8
    steps.forEach((sk, i) => {
      const cxx = M + cw * i + R + 14, ic = objsOf(sk).find((o) => (o as any).step?.icon) as any
      decor.push({ id: `step-ring-${sk}`, kind: 'badge', box: { x: cxx - R, y: top1, w: 2 * R, h: 2 * R }, fill: ringCol, text: '' })
      if (ic) disc(`step-${sk}`, `icon:${ic.step.icon}`, { x: cxx - R * 0.7, y: top1 + R * 0.3, w: R * 1.4, h: R * 1.4 }, '#FFFFFF', deepOf((L as any).primary ?? L.color.navy))
    })
    decor.push({ id: 'process-line', kind: 'rule', box: { x: M, y: lineY - 7, w: W - 2 * M - 22, h: 14 }, fill: ringCol })
    const ax = W - M - 24
    decor.push({ id: 'process-head', kind: 'graphic', box: { x: ax, y: lineY - 17, w: 26, h: 34 }, name: 'frr-process head',
      marks: [{ kind: 'path', name: 'frr-process head', paths: [[[ax, lineY - 17], [ax + 26, lineY], [ax, lineY + 17], [ax, lineY - 17]]], box: { x: ax, y: lineY - 17, w: 26, h: 34 }, stroke: ringCol, width: 0.01, fill: ringCol, closed: true } as any] })
    steps.forEach((sk, i) => {
      const x0 = M + cw * i
      let ty = lineY + 30
      decor.push({ id: `step-num-${sk}`, kind: 'badge', box: { x: x0, y: ty - 2, w: 28, h: 28 }, fill: (L as any).dark ? '#FFFFFF' : L.color.ink, text: String(sk), pt: 12, color: (L as any).dark ? L.color.paper : '#FFFFFF' })
      for (const o of objsOf(sk)) {
        const title = roleP(o) === 'exhibit'
        ;(o as any).__pt = title ? Math.max(14, pt) : pt
        ty = setText(o, roleP(o), title ? x0 + 38 : x0, ty, title ? cw - 64 : cw - 28) + 10
      }
      if (ty > footTop - 8) notes.push(`step ${sk}: its text runs past the foot; shorten it`)
    })
  } else if (k === 'path') {
    // a winding path (u05): one thick line enters at the left edge, loops round four circles and leaves at the right edge,
    // changing colour at each loop; a large icon in each circle, a serif number and the step's text beside it
    const y0 = header(M, top0, W - 2 * M, 2) + 14, cp = chartPalette(L), th = 20, R = Math.min(84, (footTop - 10 - y0 - th) / 6), cx = W * 0.435
    const C = [[cx, y0 + th / 2 + R], [cx, y0 + th / 2 + 3 * R], [cx + 2 * R, y0 + th / 2 + 3 * R], [cx + 2 * R, y0 + th / 2 + 5 * R]] as [number, number][]
    const arcPts = (c0: [number, number], r: number, a0: number, a1: number) => Array.from({ length: 49 }, (_, j) => { const a = ((a0 + ((a1 - a0) * j) / 48) * Math.PI) / 180; return [c0[0] + r * Math.cos(a), c0[1] + r * Math.sin(a)] as [number, number] })
    const y1 = C[0]![1] + R, r2 = R * 0.7, out4 = C[3]!
    const segs: [number, number][][] = [
      [[0, y1], ...arcPts([C[0]![0] - 2 * R, C[0]![1]], R, 90, 0), ...arcPts(C[0]!, R, 180, 450)],
      arcPts(C[1]!, R, 270, 0),
      arcPts(C[2]!, R, 180, 450),
      [...arcPts(C[3]!, R, 270, 0), ...arcPts([out4[0] + R + r2, out4[1]], r2, 180, 270), [W, out4[1] - r2]],
    ]
    const cols4 = [cp.dark, cp.accent, cp.focus, cp.accentSoft]
    segs.forEach((pts, i) => {
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
      decor.push({ id: `path-${i}`, kind: 'graphic', box: b, name: `frr-path ${i}`, marks: [{ kind: 'path', name: `frr-path ${i}`, paths: [pts], box: b, stroke: cols4[i]!, width: th * 0.75 } as any] })
    })
    const steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b)
    if (steps.length !== 4) notes.push('a path has exactly four steps')
    steps.slice(0, 4).forEach((sk, i) => {
      const c0 = C[i]!, left = i % 2 === 1, objs = d.objects.filter((o) => (o as any).step?.k === sk), si = (objs.find((o) => (o as any).step?.icon) as any)?.step.icon
      const rr = R - th / 2 - 10
      decor.push({ id: `path-disc-${sk}`, kind: 'badge', box: { x: c0[0] - rr, y: c0[1] - rr, w: 2 * rr, h: 2 * rr }, fill: (L as any).dark ? L.color.surface : tintHex(cols4[i]!, 0.9), text: '' })
      const pa = (objs.find((o) => (o as any).step?.art) as any)?.step.art as string | undefined
      if (pa) pic(`path-art-${sk}`, pa, { x: c0[0] - rr * 0.9, y: c0[1] - rr * 0.82, w: rr * 1.8, h: rr * 1.64 })
      else if (si) icon(`path-${sk}`, `icon:${si}`, { x: c0[0] - rr * 0.6, y: c0[1] - rr * 0.6, w: rr * 1.2, h: rr * 1.2 }, i === 3 ? cp.dark : cols4[i]!)
      const nx = left ? c0[0] - R - th / 2 - 74 : c0[0] + R + th / 2 + 18, nt = L.type.heroMid
      const tx = left ? M : nx + 62, tw = left ? nx - 12 - M : W - M - tx
      const bodyH = (pt: number) => objs.reduce((a, o) => a + height(textOf(o as any), o.kind === 'text' && o.role === 'exhibit' ? L.type.exhibit : { ...L.type.body, pt }, tw) + 4, 0), pathPt = [15, 14, 13].find((q) => bodyH(q) <= R * 1.75) ?? 12.5, hs = bodyH(pathPt)
      let ty = c0[1] - hs / 2 + (i === 3 ? 14 : i === 0 ? -8 : 0)
      decor.push({ id: `path-num-${sk}`, kind: 'label', box: { x: nx, y: ty - 10, w: 60, h: 44 }, text: String(sk).padStart(2, '0'), pt: Math.min(24, nt.pt), bold: true, font: nt.font, color: L.color.ink, align: left ? 'right' : 'left' })
      for (const o of objs) { if (!(o.kind === 'text' && o.role === 'exhibit')) (o as any).__pt = pathPt; ty = setText(o, o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'body', tx, ty, tw) + 4; if (left) (o as any).__right = true }
    })
  } else if (k === 'network') {
    // a network of actors (u08): icon discs (filled, or outlined for context), names outside in bold, thin arrows with a verb;
    // an optional big enabler disc after a plus, and a light panel of implications
    const y0 = header(M, top0, W - 2 * M, 2) + 26, cp = chartPalette(L), bottom = footTop - 14
    const acts = d.objects.filter((o) => (o as any).spot) as any[], big = acts.find((o) => o.spot.big), panelObjs = d.objects.filter((o) => (o as any).group === 'panel')
    const px0 = panelObjs.length ? W * 0.755 : W, ex = big ? W * 0.565 : px0 - 20, fx = M + 158, fw = ex - 178 - fx, fy = y0 + 104, fh = bottom - 52 - fy, R = 44
    const heads = d.objects.filter((o) => o.kind === 'text' && o.role === 'exhibit' && !(o as any).group && !(o as any).spot)
    heads.forEach((o, i) => { const hx = i ? ex + 34 : M, hw = i ? px0 - 46 - hx : ex - 40 - M; const eh = height(textOf(o as any), L.type.exhibit, hw); setText(o, 'exhibit', hx, y0 + 18 - eh, hw); rule(`net-head-${i}`, { x: hx, y: y0 + 22, w: hw, h: 0.75 }, L.color.ink) })
    if (big) {
      rule('net-divider', { x: ex, y: y0 + 30, w: 0.75, h: bottom - y0 - 30 }, L.color.hair)
      decor.push({ id: 'net-plus halo', kind: 'badge', box: { x: ex - 26, y: y0 - 4, w: 52, h: 52 }, fill: L.color.paper, text: '' }, { id: 'net-plus', kind: 'badge', box: { x: ex - 20, y: y0 + 2, w: 40, h: 40 }, fill: cp.focus, text: '+', pt: 18 })
    }
    const at: Record<string, [number, number]> = {}
    for (const o of acts) {
      const s0 = o.spot, r0 = s0.big ? 56 : R, c0: [number, number] = s0.big ? [(ex + px0 - 12) / 2, (fy + bottom) / 2 - 24] : [fx + s0.x * fw, fy + s0.y * fh]
      at[s0.id] = c0
      const b = { x: c0[0] - r0, y: c0[1] - r0, w: 2 * r0, h: 2 * r0 }, ic = o.step?.icon ?? acts.find((q) => q.id === o.id)?.step?.icon
      if (s0.outline) { decor.push({ id: `net-${s0.id}`, kind: 'badge', box: b, stroke: L.color.navy, text: '' }); if (ic) icon(`net-${s0.id}`, `icon:${ic}`, { x: c0[0] - r0 * 0.56, y: c0[1] - r0 * 0.56, w: r0 * 1.12, h: r0 * 1.12 }, L.color.navy) }
      else if (ic) disc(`net-${s0.id}`, `icon:${ic}`, b, cp.dark, '#FFFFFF')
      const side = s0.big ? 'below' : s0.side ?? (s0.x < 0.34 ? 'left' : s0.x > 0.66 ? 'right' : 'below'), tw = side === 'below' ? 150 : 104
      const th = height(textOf(o), L.type.exhibit, tw)
      setText(o, 'exhibit', side === 'left' ? b.x - 8 - tw : side === 'right' ? b.x + b.w + 8 : c0[0] - tw / 2, side === 'below' ? b.y + b.h + 8 : c0[1] - th / 2, tw)
      if (side === 'left') o.__right = true; else if (side === 'below') o.__center = true
    }
    ;(P.links ?? []).forEach((e, i) => {
      const a = at[e.from], z = at[e.to]
      if (!a || !z) { notes.push(`link ${e.from} to ${e.to}: missing actor`); return }
      const dl = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, ux = (z[0] - a[0]) / dl, uy = (z[1] - a[1]) / dl, rOf = (id: string) => (acts.find((q) => q.spot.id === id)?.spot.big ? 56 : R) + 5, p0: [number, number] = [a[0] + ux * rOf(e.from), a[1] + uy * rOf(e.from)], p1: [number, number] = [z[0] - ux * rOf(e.to), z[1] - uy * rOf(e.to)]
      const head = (t: [number, number], x: number, y: number): [number, number][] => [[t[0] - 9 * x + 4.5 * y, t[1] - 9 * y - 4.5 * x], t, [t[0] - 9 * x - 4.5 * y, t[1] - 9 * y + 4.5 * x]]
      const b = { x: Math.min(p0[0], p1[0]) - 5, y: Math.min(p0[1], p1[1]) - 5, w: Math.abs(p0[0] - p1[0]) + 10, h: Math.abs(p0[1] - p1[1]) + 10 }
      decor.push({ id: `net-link-${i}`, kind: 'graphic', box: b, name: `frr-link ${e.from} ${e.to}`, marks: [{ kind: 'path', name: `frr-link ${i}`, paths: [[p0, p1], head(p1, ux, uy), ...(e.both ? [head(p0, -ux, -uy)] : [])], box: b, stroke: L.color.ink, width: 1.25 } as any] })
      if (e.label) {
        const slant = Math.abs(uy) >= 0.4 && Math.abs(ux) > 0.3, flat = Math.abs(uy) < 0.4, mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2, leftSide = !flat && mx < fx + fw * 0.4, lw0 = flat ? Math.abs(p1[0] - p0[0]) : 110, lh = height(e.label, { ...L.type.body, pt: 11.5 }, lw0) + 4
        decor.push({ id: `net-label-${i}`, kind: 'label', box: flat ? { x: mx - lw0 / 2, y: my - lh - 5, w: lw0, h: lh } : slant ? { x: mx + 14, y: my + (ux * uy < 0 ? 8 : -lh - 8), w: lw0, h: lh } : { x: leftSide ? mx - 12 - lw0 : mx + 12, y: my - lh / 2, w: lw0, h: lh }, text: e.label, pt: 11.5, color: L.color.ink, align: flat ? 'center' : leftSide && !slant ? 'right' : 'left' })
      }
    })
    if (big && !(P.links ?? []).some((e) => e.to === big.spot.id || e.from === big.spot.id) && !heads[1]) notes.push('the large actor has no link and no heading: say how it relates')
    if (panelObjs.length) {
      decor.unshift({ id: 'net-panel', kind: 'rule', box: { x: px0, y: y0 - 30, w: W - px0, h: bottom - y0 + 40 }, fill: L.color.panel ?? L.color.surface })
      decor.push({ id: 'net-marker halo', kind: 'badge', box: { x: px0 - 27, y: y0 - 4, w: 54, h: 54 }, fill: L.color.paper, text: '' }, { id: 'net-marker', kind: 'badge', box: { x: px0 - 22, y: y0 + 1, w: 44, h: 44 }, fill: cp.focus, text: '»', pt: 19 })
      let py = y0 - 6
      for (const o of panelObjs) if (o.kind === 'text') { if (o.role === 'lead') (o as any).__pt = 15; py = setText(o, o.role === 'exhibit' ? 'exhibit' : 'lead', px0 + 42, py, W - M + 14 - px0 - 42) + 16; if (o.role === 'exhibit') { rule('net-panel-rule', { x: px0 + 42, y: py - 8, w: W - M + 14 - px0 - 42, h: 0.75 }, L.color.ink); py += 6 } }
      if (py > bottom) notes.push('the panel runs past the foot; shorten it')
    }
  } else if (k === 'mapcover') {
    // a map as a section opener (u13): the map bleeds to the right, the title stands tall over empty sea at the lower left,
    // light callout cards sit off their places on right-angle leaders, a white disc with a trend arrow half over each card
    const map = one((o) => o.kind === 'map')!, b = { x: W * 0.14, y: 18, w: W * 0.86, h: footTop - 30 }, cp = chartPalette(L)
    if (map.kind === 'map') {
      boxes[map.id] = b
      const spec0 = map.map, legend = spec0.legend ?? [], mk = mapMarks({ ...spec0, fit: spec0.fit ?? 'contain', legend: [] }, b, L)
      if (mk) decor.push({ id: `map-${map.id}`, kind: 'graphic', box: b, marks: mk, name: `frr-map ${map.id}`, descr: 'map: Natural Earth country geometry (public domain), drawn as editable shapes' })
      else notes.push(`${map.id}: map geometry is not loaded`)
      const at = projector(spec0.view, b, spec0.fit ?? 'contain'), C = mapColors(L, spec0.theme)
      let ly = 44
      const lh = one((o) => o.kind === 'text' && o.role === 'exhibit'), lu = one((o) => o.kind === 'text' && o.role === 'unit')
      if (lh) ly = setText(lh, 'exhibit', M, ly, 250) + 2
      if (lu) ly = setText(lu, 'bodySmall', M, ly, 250) + 8
      legend.forEach((q, i) => { decor.push({ id: `mc-key-${i}`, kind: 'rule', box: { x: M, y: ly + i * 23, w: 14, h: 14 }, fill: (C.tone as any)[q.tone] ?? C.land }, { id: `mc-key-text-${i}`, kind: 'label', box: { x: M + 22, y: ly + i * 23 - 2, w: 210, h: 18 }, text: q.text, pt: 11, color: L.color.ink, align: 'left' }) })
      const cw = 190, ch = 84, dr = 22
      // cards without a place are placed: near their country, clear of the title, the key, the highlighted countries and one
      // another, their leaders crossing no card
      const tw1 = W * 0.3, tr: keyof Language['type'] = lineCount(m, L.type.display.font, textOf(headline), L.type.display.pt, tw1, true) <= 3 ? 'display' : 'headline', th1 = height(textOf(headline), L.type[tr], tw1)
      const pins = d.objects.filter((o) => o.kind === 'kpi' && (o as any).anchor) as any[]
      const free = pins.filter((o) => !o.anchor.at), fixed: Rect[] = pins.filter((o) => o.anchor.at).map((o) => [o.anchor.at[0] * W - dr, o.anchor.at[1] * H, cw + dr, ch])
      const found = placeCards(free.map((o) => at(o.anchor.lon, o.anchor.lat)), { w: cw + dr, h: ch, area: [M, 24, W - 2 * M + 10, footTop - 40], clear: 34, pad: 8,
        avoid: [[M - 10, footTop - 40 - th1, tw1 + 20, th1 + 30], [M - 10, 30, 262, ly + legend.length * 23 - 24], ...fixed] })
      free.forEach((o, n) => { const q = found[n]; if (q) o.anchor = { ...o.anchor, at: [(q[0] + dr) / W, q[1] / H] }; else notes.push(`${o.id}: no room for its card; show fewer`) })
      for (const o of d.objects) {
        const an = (o as any).anchor
        if (o.kind !== 'kpi' || !an?.at) continue
        const x = an.at[0] * W, y = an.at[1] * H, [px0, py0] = at(an.lon, an.lat), mkk = markOf(o)
        const pts = leader([x, y, cw, ch], [px0, py0])
        const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), lb = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 }
        decor.push({ id: `mc-lead-${o.id}`, kind: 'graphic', box: lb, name: `frr-leader ${o.id}`, marks: [{ kind: 'path', name: `frr-leader ${o.id}`, paths: [pts], box: lb, stroke: L.color.ink, width: 1 } as any] })
        decor.push({ id: `mc-card-${o.id}`, kind: 'card', box: { x, y, w: cw, h: ch }, fill: L.color.panel ?? '#E8E8E8' })
        if (mkk?.startsWith('trend:')) {
          const dir = mkk.slice(6), gd = (o as any).good as string | undefined, col = dir === 'flat' ? '#8B9198' : gd ? ((dir === 'up') === (gd === 'rise') ? '#1E7B4F' : (L as any).alert ?? '#B4232F') : L.color.ink
          decor.push({ id: `mc-disc-${o.id}`, kind: 'badge', box: { x: x - dr, y: y + ch / 2 - dr, w: 2 * dr, h: 2 * dr }, stroke: L.color.ink, text: '' })
          icon(`mc-${o.id}`, `icon:${TREND_ICON[dir] ?? 'arrow-right'}`, { x: x - 14, y: y + ch / 2 - 14, w: 28, h: 28 }, col)
        }
        setFigure(o, 'cellFigure', x + 34, y + 8, cw - 42)
      }
    }
    // the title keeps to the empty corner: smaller when long, reported when it would still reach the map
    const tw = W * 0.3, tl = lineCount(m, L.type.display.font, textOf(headline), L.type.display.pt, tw, true), role: keyof Language['type'] = tl <= 3 ? 'display' : 'headline', hh = height(textOf(headline), L.type[role], tw)
    if (lineCount(m, L.type[role].font, textOf(headline), L.type[role].pt, tw, true) > 4) notes.push('the title covers the map; shorten it')
    ;(headline as any).accent = 'ink'
    setText(headline, role, M, footTop - 26 - hh, tw)
    void cp
  } else if (k === 'wheel') {
    // a quarter wheel (u14): the title as a tall block at the left; from the corner outwards rings of cells, a ring of
    // categories and the groups' band, every text turned along its own ray; u15: cells not `on` fade, those `on` are outlined
    const objs = d.objects.filter((o) => (o as any).wheel) as any[], hi = !!P.highlight, cp = chartPalette(L), cx = W * 0.44, cy = H * 0.9, Rr = H * 0.83
    const groups = [...new Set(objs.map((o) => o.wheel.group as number))].sort((a, b) => a - b), secs = [...new Set(objs.filter((o) => o.wheel.sector).map((o) => `${o.wheel.group}.${o.wheel.sector}`))].sort()
    const ns = Math.max(1, secs.length), nr = Math.max(1, ...objs.map((o) => o.wheel.ring ?? 1)), dA = Math.PI / 2 / ns, edges = Array.from({ length: nr + 1 }, (_, i) => Rr * (0.15 + (0.585 * Math.pow(i / nr, 0.9))))
    const rc = Rr * 0.735, rg = Rr * 0.87, full = [cp.dark, cp.accent, cp.focus], col = (g: number) => (hi ? tintHex(full[(g - 1) % 3]!, 0.72) : full[(g - 1) % 3]!)
    const cellPath = (id: string, r0: number, r1: number, a0: number, a1: number, fill: string, stroke = '#FFFFFF', w = 1) => { const pts = arc(cx, cy, r1, r0, a0, a1), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; decor.push({ id, kind: 'graphic', box: b, name: `frr-${id}`, marks: [{ kind: 'path', name: `frr-${id}`, paths: [pts], box: b, stroke, width: w, fill, closed: true } as any] }) }
    const put = (o: any, r: number, a: number, w: number, h: number, rot: number, pt: number, bold: boolean, color?: 'onDark' | 'muted') => {
      const x = cx + r * Math.sin(a), y = cy - r * Math.cos(a), t = { ...L.type.bodySmall, pt, bold }
      while (pt > 8 && Math.max(...textOf(o).split(/\s+/).map((q) => m.measure(q, { fontFamily: t.font, fontSizePx: px(pt), bold, italic: false }))) > w - 4) { pt -= 0.5; t.pt = pt }
      if (height(textOf(o), t, w) > h + 10) notes.push(`${o.id}: too long for its cell; shorten it`)
      boxes[o.id] = { x: x - w / 2, y: y - h / 2, w, h }; sizes[o.id] = pt; roles[o.id] = bold ? 'exhibit' : 'bodySmall'
      o.__pt = pt; o.__rot = rot; o.__center = true
      if (color === 'onDark') o.tone = 'onDark'; else if (color === 'muted') o.accent = 'muted'
    }
    const outline: any[] = []
    secs.forEach((key, i) => {
      const [g, s] = key.split('.').map(Number) as [number, number], a0 = dA * i, a1 = dA * (i + 1), am = (a0 + a1) / 2, rot = (am * 180) / Math.PI - 90
      for (let r = 1; r <= nr; r++) {
        const o = objs.find((q) => q.wheel.group === g && q.wheel.sector === s && q.wheel.ring === r), on = !hi || o?.wheel.on
        if (hi && on) outline.push([i, r])
        cellPath(`wheel-cell-${i}-${r}`, r === 1 ? Rr * 0.04 : edges[r - 1]!, edges[r]!, a0, a1, on ? '#E4E6E8' : '#F6F7F8')
        if (o) { const rm = (edges[r - 1]! + edges[r]!) / 2 + (r === 1 ? Rr * 0.005 : 0); put(o, rm, am, edges[r]! - edges[r - 1]! - (r === 1 ? 6 : 10), Math.max(20, 2 * rm * Math.sin(dA / 2) - 6), rot, 9.5, false, on ? undefined : 'muted') }
      }
      cellPath(`wheel-cat-${i}`, rc, rg, a0, a1, g === 1 ? (hi ? '#F1F2F3' : '#D9DCE0') : tintHex(full[(g - 1) % 3]!, hi ? 0.92 : 0.78))
      const c0 = objs.find((q) => q.wheel.group === g && q.wheel.sector === s && !q.wheel.ring)
      if (c0) put(c0, (rc + rg) / 2, am, rg - rc, 2 * rc * Math.sin(dA / 2) - 6, rot, 10, true, hi ? 'muted' : undefined)
    })
    // one line around each chosen area: an edge is drawn only where its neighbour is not chosen
    const isOn = new Set(outline.map(([i, r]) => `${i}.${r}`)), runs: [number, number][][] = []
    const pt0 = (r: number, a: number): [number, number] => [cx + r * Math.sin(a), cy - r * Math.cos(a)], bow = (r: number, a0: number, a1: number) => Array.from({ length: 13 }, (_, j) => pt0(r, a0 + ((a1 - a0) * j) / 12))
    for (const [i, r] of outline as [number, number][]) {
      const r0 = r === 1 ? Rr * 0.04 : edges[r - 1]!, r1 = edges[r]!, a0 = dA * i, a1 = dA * (i + 1)
      if (!isOn.has(`${i}.${r + 1}`)) runs.push(bow(r1, a0, a1))
      if (r === 1 || !isOn.has(`${i}.${r - 1}`)) runs.push(bow(r0, a0, a1))
      if (!isOn.has(`${i - 1}.${r}`)) runs.push([pt0(r0, a0), pt0(r1, a0)])
      if (!isOn.has(`${i + 1}.${r}`)) runs.push([pt0(r0, a1), pt0(r1, a1)])
    }
    if (runs.length) { const xs = runs.flat().map((q) => q[0]), ys = runs.flat().map((q) => q[1]), b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; decor.push({ id: 'wheel-outline', kind: 'graphic', box: b, name: 'frr-wheel outline', marks: [{ kind: 'path', name: 'frr-wheel outline', paths: runs, box: b, stroke: (L as any).alert ?? '#B4232F', width: 2 } as any] }) }
    groups.forEach((g) => {
      const idx = secs.map((q, i) => (q.startsWith(`${g}.`) ? i : -1)).filter((i) => i >= 0)
      if (!idx.length) return
      const a0 = dA * idx[0]!, a1 = dA * (idx.at(-1)! + 1), am = (a0 + a1) / 2, o = objs.find((q) => q.wheel.group === g && !q.wheel.sector)
      cellPath(`wheel-group-${g}`, rg, Rr, a0, a1, col(g), '#FFFFFF', 1.5)
      const rm = (rg + Rr) / 2, light = onFill(col(g), L) !== '#FFFFFF'
      if (o) put(o, rm, am + (a1 - a0) * 0.1, Math.min(240, Math.max(110, (a1 - a0) * rm * 0.62)), 34, ((am + (a1 - a0) * 0.1) * 180) / Math.PI, 15, true, light ? undefined : 'onDark')
      const ic = o?.step?.icon, ai = a0 + (a1 - a0) * 0.17
      if (ic) icon(`wheel-${g}`, `icon:${ic}`, { x: cx + rm * Math.sin(ai) - 19, y: cy - rm * Math.cos(ai) - 19, w: 38, h: 38 }, light ? L.color.ink : '#FFFFFF')
    })
    const ax = (id: string, p0: [number, number], p1: [number, number]) => { const ux = Math.sign(p1[0] - p0[0]), uy = Math.sign(p1[1] - p0[1]), hd: [number, number][] = [[p1[0] - 9 * ux + 5 * uy, p1[1] - 9 * uy + 5 * ux], p1, [p1[0] - 9 * ux - 5 * uy, p1[1] - 9 * uy - 5 * ux]], b = { x: Math.min(p0[0], p1[0]) - 5, y: Math.min(p0[1], p1[1]) - 5, w: Math.abs(p1[0] - p0[0]) + 10, h: Math.abs(p1[1] - p0[1]) + 10 }; decor.push({ id, kind: 'graphic', box: b, name: `frr-${id}`, marks: [{ kind: 'path', name: `frr-${id}`, paths: [[p0, p1], hd], box: b, stroke: L.color.ink, width: 1.5 } as any] }) }
    ax('wheel-axis-y', [cx - 4, cy + 4], [cx - 4, cy - Rr - 14]); ax('wheel-axis-x', [cx - 4, cy + 4], [cx + Rr + 14, cy + 4])
    ;(P.rings ?? []).forEach((t, i) => { const rm = (edges[i]! + edges[i + 1]!) / 2; if (i < nr) decor.push({ id: `wheel-ring-${i}`, kind: 'label', box: { x: cx - 112, y: cy - rm - 16, w: 98, h: 34 }, text: t, pt: 10.5, bold: true, color: L.color.ink, align: 'right' }) })
    if ((P.rings ?? []).length) ax('wheel-ambition', [cx - 118, cy - edges[0]! - 8], [cx - 118, cy - edges[nr]! + 8])
    if (hi && P.key) decor.push({ id: 'wheel-key-line', kind: 'rule', box: { x: W - M - 190, y: 52, w: 26, h: 3 }, fill: (L as any).alert ?? '#B4232F' }, { id: 'wheel-key', kind: 'label', box: { x: W - M - 156, y: 44, w: 156, h: 18 }, text: P.key, pt: 10.5, color: L.color.ink, align: 'left' })
    const tw = cx - 118 - M - 34, big = lineCount(m, L.type.display.font, textOf(headline), L.type.display.pt, tw, true) <= 6, role: keyof Language['type'] = big && tw > 300 ? 'display' : 'headline', hh = height(textOf(headline), L.type[role], tw)
    ;(headline as any).accent = 'ink'
    setText(headline, role, M, Math.max(80, (H - hh) / 2 - 30), tw)
    if (P.tag) decor.push({ id: 'caveat-tag', kind: 'label', box: { x: M, y: 40, w: 240, h: 18 }, text: P.tag, pt: 9.5, bold: true, color: L.color.muted, align: 'left' })
  } else if (k === 'agendalist') {
    // a dark agenda: a toothed ring bleeding off the left edge, rows of an outlined number, a line icon and the title; the
    // current row bright, the others dimmed
    const steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b), n = Math.max(1, steps.length)
    const agRole: keyof Language['type'] = lineCount(m, L.type.display.font, textOf(headline), L.type.display.pt, W * 0.86, true) <= 1 ? 'display' : 'headline', agEnd = setText(headline, agRole, M, 48, W * 0.86)
    const cx = W * 0.07, cy = H * 0.57, R = H * 0.27, cp = chartPalette(L), teeth = 28
    const circ = (r: number, k0 = 96) => Array.from({ length: k0 + 1 }, (_, j) => [cx + r * Math.cos((2 * Math.PI * j) / k0), cy + r * Math.sin((2 * Math.PI * j) / k0)] as [number, number])
    const keep = (q: [number, number][]) => { const runs: [number, number][][] = [[]]; for (const p0 of q) { if (p0[0] >= 0) runs.at(-1)!.push(p0); else if (runs.at(-1)!.length) runs.push([]) } return runs.filter((z) => z.length > 1) }
    const spokes = Array.from({ length: teeth }, (_, j) => { const a = (2 * Math.PI * j) / teeth; return [[cx + R * 1.12 * Math.cos(a), cy + R * 1.12 * Math.sin(a)], [cx + R * 1.26 * Math.cos(a), cy + R * 1.26 * Math.sin(a)]] as [number, number][] }).filter((q) => q.every((z) => z[0] >= 0))
    const gb = { x: 0, y: cy - R * 1.3, w: cx + R * 1.3, h: 2.6 * R }
    decor.push({ id: 'agenda-ring', kind: 'graphic', box: gb, name: 'frr-agenda ring', marks: [{ kind: 'path', name: 'frr-agenda ring', paths: keep(circ(R)), box: gb, stroke: cp.focus, width: 20 } as any, { kind: 'path', name: 'frr-agenda ring thin', paths: keep(circ(R * 1.12)), box: gb, stroke: cp.accent, width: 2 } as any, { kind: 'path', name: 'frr-agenda teeth', paths: spokes, box: gb, stroke: cp.accent, width: 9 } as any] })
    const top1 = Math.max(agEnd + 22, H * 0.24), rowH = Math.min(104, (H - 60 - top1) / n), x0 = W * 0.34
    steps.forEach((sk, i) => {
      const mid = top1 + rowH * (i + 0.5), objs = d.objects.filter((o) => (o as any).step?.k === sk), on = !P.current || P.current === sk, col = on ? '#FFFFFF' : tintHex((L as any).primary ?? L.color.navy, 0.5), ic = (objs.find((o) => (o as any).step?.icon) as any)?.step.icon
      decor.push({ id: `agenda-num-${sk}`, kind: 'graphic', box: { x: x0, y: mid - 25, w: 50, h: 50 }, name: `frr-agenda num ${sk}`, marks: [{ kind: 'ellipse', name: `frr-agenda num ${sk}`, box: { x: x0, y: mid - 25, w: 50, h: 50 }, fill: 'none', stroke: col, strokeW: 1.75 } as any] })
      decor.push({ id: `agenda-n-${sk}`, kind: 'label', box: { x: x0, y: mid - 17, w: 50, h: 34 }, text: String(sk), pt: 18, bold: on, color: col, align: 'center' })
      if (ic) icon(`agenda-${sk}`, `icon:${ic}`, { x: x0 + 92, y: mid - 24, w: 48, h: 48 }, col)
      for (const o of objs) { const w0 = W - M - (x0 + 186), h = height(textOf(o as any), L.type.navItem, w0); (o as any).__color = col; setText(o, 'navItem', x0 + 186, mid - h / 2, w0) }
    })
  } else if (k === 'figures') {
    // a dark list of big figures: the title and a question over rows of a very large serif figure and one sentence; a
    // photograph fills the right and fades into the page; one bent accent line at the left
    const ph = one((o) => o.kind === 'image' && o.role === 'photo') as any, cp = chartPalette(L), rows = d.objects.filter((o) => o.kind === 'kpi') as any[]
    background = (L as any).dark ? L.color.paper : L.color.navyDeep
    if (ph) { const b = { x: W * 0.62, y: 0, w: W * 0.38, h: H }; pic(ph.id, ph.asset, b, { fit: 'cover', focus: ph.focus, treatment: ph.treatment ?? ['duotone', 'edge-left'] }); boxes[ph.id] = b }
    const lb = { x: 60, y: 0, w: 200, h: H }
    decor.push({ id: 'figures-line', kind: 'graphic', box: lb, name: 'frr-figures line', marks: [{ kind: 'path', name: 'frr-figures line', paths: [[[168, 0], [64, H * 0.25], [250, H]]], box: lb, stroke: cp.accent, width: 2 } as any] })
    const x0 = W * 0.21, tw = W * 0.4
    let y = setText(headline, 'headline', x0 - 40, 40, tw + 40) + 12
    const q = one((o) => o.kind === 'text' && o.role === 'exhibit'), u = one((o) => o.kind === 'text' && o.role === 'unit')
    if (q) { (q as any).__color = '#FFFFFF'; y = setText(q, 'exhibit', x0, y, tw) + 2 }
    if (u) { (u as any).__color = tintHex((L as any).primary ?? L.color.navy, 0.75); y = setText(u, 'unit', x0, y, tw) + 4 }
    const rowH = Math.min(104, (footTop - 16 - y) / Math.max(1, rows.length)), fw = W * 0.16
    let figPt = Math.min(44, rowH * 0.46) // every figure on one line, all the same size
    while (figPt > 20 && rows.some((o) => m.measure(o.value.text, { fontFamily: L.type.hero.font, fontSizePx: px(figPt), bold: true, italic: false }) > fw - 8)) figPt -= 1
    rows.forEach((o, i) => {
      const ry = y + rowH * i + (rowH - 62) / 2
      // the figure and its sentence are one bound object: the figure stands left, the words (label, then context) right
      boxes[o.id] = { x: x0, y: ry, w: fw + tw - fw + 60, h: 66 }; roles[o.id] = 'hero'; sizes[o.id] = figPt
      o.__row = { figPt, fw, color: '#FFFFFF' }
    })
    if (rows.length > 6) notes.push('more than six big figures: show fewer')
    if (source) { const sw = W * 0.5, h = height(textOf(source), L.type.footnote, sw); (source as any).__color = tintHex((L as any).primary ?? L.color.navy, 0.75); boxes[source.id] = { x: x0, y: H - 16 - h, w: sw - 40, h }; const fl = decor.findIndex((z) => z.id === 'foot-line'); if (fl >= 0) decor.splice(fl, 1) }
  } else if (k === 'questions') {
    // a central question: a ringed circle with the question, five (three to six) icon discs along its lower half, and a light
    // box per disc with a coloured title, a short question and a coloured foot rule
    const y0 = header(M, top0, W - 2 * M, 2) + 8, cp = chartPalette(L), steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b), n = Math.max(1, steps.length)
    const cx = W / 2, R = Math.min(122, (footTop - y0) * 0.245), cy = y0 + R + 30, cols = [cp.dark, cp.focus, cp.accent, cp.struct, cp.peer, cp.accent]
    const core = one((o) => o.kind === 'text' && o.role === 'exhibit' && !(o as any).step), arcP = (r: number, a0: number, a1: number) => Array.from({ length: 61 }, (_, j) => { const a = a0 + ((a1 - a0) * j) / 60; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number] })
    for (const [id, r, a0, a1, col, w] of [['a', R, 0, 2 * Math.PI, cp.accent, 2], ['b', R + 10, -2.6, -0.6, cp.focus, 3], ['c', R + 10, 0.1, 3.04, cp.accentSoft, 3]] as [string, number, number, number, string, number][]) { const b = { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }; decor.push({ id: `q-ring-${id}`, kind: 'graphic', box: b, name: `frr-question ring ${id}`, marks: [{ kind: 'path', name: `frr-question ring ${id}`, paths: [arcP(r, a0, a1)], box: b, stroke: col, width: w } as any] }) }
    if (core) { const t = { ...L.type.exhibit, pt: 14 }, h = height(textOf(core), t, R * 1.5); (core as any).__center = true; setText(core, 'exhibit', cx - R * 0.75, cy - h / 2, R * 1.5) }
    const Rd = 34, orbit = R + 60, bw = Math.min(292, cx - orbit - Rd - 30 - M)
    const qAt = (pt: number) => Math.max(92, ...steps.map((sk) => d.objects.filter((o) => (o as any).step?.k === sk).reduce((a, o) => a + height(textOf(o as any), { ...L.type[o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'lead'], pt: o.kind === 'text' && o.role === 'exhibit' ? Math.max(15, pt) : pt }, bw - 28) + 4, 34)))
    const qPt = [16, 15, 14, 13].find((q) => qAt(q) <= (footTop - y0) * 0.27) ?? 13, boxH = qAt(qPt)
    const avail = footTop - 12 - y0, rowsY = Math.max(1, Math.ceil(n / 2))
    steps.forEach((sk, i) => {
      // discs run from left (upper) round the foot to right (upper); boxes follow on the same side, the middle one below
      const a = Math.PI * (1 - (n === 1 ? 0.5 : i / (n - 1))), sx = cx + orbit * Math.cos(a), sy = cy + orbit * Math.sin(a), col = cols[i % cols.length]!, objs = d.objects.filter((o) => (o as any).step?.k === sk), ic = (objs.find((o) => (o as any).step?.icon) as any)?.step.icon
      const mid = n % 2 === 1 && i === (n - 1) / 2, side = mid ? 0 : i < n / 2 ? -1 : 1, level = mid ? rowsY - 1 : Math.min(i, n - 1 - i)
      const sideRows = Math.floor(n / 2), by = mid ? Math.min(footTop - 12 - boxH, sy + Rd + 18) : y0 + 40 + level * Math.min(boxH + 96, (avail - 60 - boxH) / Math.max(1, sideRows - 1)), inset = 0
      const bx = mid ? cx - bw / 2 : side < 0 ? M + Math.max(0, inset) : W - M - bw - Math.max(0, inset)
      decor.push({ id: `q-box-${sk}`, kind: 'rule', box: { x: bx, y: by, w: bw, h: boxH }, fill: (L as any).dark ? L.color.surface : '#F3F4F5' }, { id: `q-foot-${sk}`, kind: 'rule', box: { x: bx, y: by + boxH - 3, w: bw, h: 3 }, fill: col })
      const dotA: [number, number] = [cx + (R + 10) * Math.cos(a), cy + (R + 10) * Math.sin(a)]
      decor.push({ id: `q-dot-${sk}`, kind: 'badge', box: { x: dotA[0] - 6, y: dotA[1] - 6, w: 12, h: 12 }, fill: col, text: '' })
      const qa = (objs.find((o) => (o as any).step?.art) as any)?.step.art as string | undefined
      if (qa) pic(`q-art-${sk}`, qa, { x: sx - Rd * 1.5, y: sy - Rd * 1.5, w: 3 * Rd, h: 3 * Rd })
      else if (ic) disc(`q-disc-${sk}`, `icon:${ic}`, { x: sx - Rd, y: sy - Rd, w: 2 * Rd, h: 2 * Rd }, col, onDarkFill(col) ? '#FFFFFF' : L.color.ink)
      let ty = by + 12
      for (const o of objs) { const head = o.kind === 'text' && o.role === 'exhibit'; (o as any).__center = true; (o as any).__pt = head ? Math.max(15, qPt) : qPt; if (head) (o as any).__color = (L as any).dark ? '#FFFFFF' : col === cp.accent || col === cp.peer || !onDarkFill(col) ? cp.focus : col; ty = setText(o, head ? 'exhibit' : 'lead', bx + 14, ty, bw - 28) + 4 }
    })
    const qb = decor.filter((z) => z.id.startsWith('q-box-')).map((z) => z.box), qd = decor.filter((z) => z.id.startsWith('disc-q-disc')).map((z) => z.box), meet = (a: Box, b: Box) => a.x < b.x + b.w - 1 && a.x + a.w > b.x + 1 && a.y < b.y + b.h - 1 && a.y + a.h > b.y + 1
    if (qb.some((z, i) => z.y + z.h > footTop || qd.some((v) => meet(z, v)) || qb.some((v, j) => i < j && meet(z, v)))) notes.push('the question boxes overlap: use fewer words or fewer items')
  } else if (k === 'scene') {
    // a picture that IS the argument: one large illustration in the middle, each text joined by a leader to the part of the picture it
    // names (`pin: [x, y]`, shares of the picture); `conclusion` is the large figure, `exhibit` the name, `body` the sentence
    const y0 = header(M, top0, W - 2 * M, 2) + 8, cp = chartPalette(L), art = one((o) => o.kind === 'image') as any, steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b)
    const sideW = (W - 2 * M) * 0.31, area = { x: M + sideW + 20, y: y0, w: W - 2 * M - 2 * sideW - 40, h: footTop - 14 - y0 }, pb = art ? pic(art.id, art.asset, area, { fit: 'contain' }) : null
    if (art) boxes[art.id] = pb ?? area
    if (!pb) notes.push('a scene needs its illustration')
    const P0 = pb ?? area, pinOf = (sk: number) => (d.objects.find((o) => (o as any).step?.k === sk && (o as any).step.pin) as any)?.step.pin as [number, number] | undefined
    if (steps.some((sk) => !pinOf(sk))) notes.push('each text of a scene names its place in the picture (step.pin)')
    const sideOf = new Map<number, 'l' | 'r'>(); steps.forEach((sk, n) => sideOf.set(sk, ((d.objects.find((o) => (o as any).step?.k === sk && (o as any).step.side) as any)?.step.side as 'l' | 'r') ?? (n % 2 ? 'l' : 'r')))
    const sz = (o: any) => (o.role === 'conclusion' ? { ...L.type.heroSmall, pt: 30 } : o.role === 'exhibit' ? { ...L.type.exhibit, pt: 16 } : { ...L.type.lead, pt: 15 })
    for (const sd of ['l', 'r'] as const) {
      const q = steps.filter((z) => sideOf.get(z) === sd).sort((a, b) => (pinOf(a)?.[1] ?? 0) - (pinOf(b)?.[1] ?? 0)), x = sd === 'l' ? M : W - M - sideW, hOf = (sk: number) => d.objects.filter((o) => (o as any).step?.k === sk && o.kind === 'text').reduce((a, o) => a + height(textOf(o as any), sz(o), sideW - 8) + 4, 10)
      let from = y0 + 6
      q.forEach((sk, n) => {
        const [px0, py0] = pinOf(sk) ?? [0.5, 0.5], tx = P0.x + px0 * P0.w, tyP = P0.y + py0 * P0.h, h = hOf(sk), rest = q.slice(n + 1).reduce((a, z) => a + hOf(z) + 16, 0), ty = Math.max(from, Math.min(tyP - 20, footTop - 14 - h - rest))
        from = ty + h + 16
        const ex = sd === 'l' ? x + sideW : x, pts: [number, number][] = [[sd === 'l' ? x : x + sideW, ty], [ex, ty], [tx, tyP]], lb = { x: Math.min(...pts.map((p) => p[0])), y: Math.min(...pts.map((p) => p[1])), w: Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0])), h: Math.max(1, Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1]))) }
        decor.push({ id: `scene-lead-${sk}`, kind: 'graphic', box: lb, name: `frr-leader ${sk}`, marks: [{ kind: 'path', name: `frr-leader ${sk}`, paths: [pts], box: lb, stroke: cp.accent, width: 1.5 } as any] }, { id: `scene-pin-${sk}`, kind: 'badge', box: { x: tx - 6, y: tyP - 6, w: 12, h: 12 }, fill: cp.accent, text: '' })
        let yy = ty + 10
        for (const o of d.objects.filter((z) => (z as any).step?.k === sk && z.kind === 'text') as any[]) { const t = sz(o); o.__pt = t.pt; if (o.role === 'conclusion') o.__color = cp.focus; yy = setText(o, o.role === 'conclusion' ? 'heroSmall' : o.role === 'exhibit' ? 'exhibit' : 'lead', x, yy, sideW - 8) + 4 }
        if (yy > footTop) notes.push('the texts of the scene do not fit: use fewer words')
      })
    }
  } else if (k === 'petals') {
    // a petal radial (five-petal template): three to six petals around a small centre ring, each a soft-tinted band with a
    // heavy coloured edge along its inner arc, its icon, title and text set inside it; parts of one subject, words only
    const y0 = header(M, top0, W - 2 * M, 2) + 14, cp = chartPalette(L), steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b).slice(0, 6), n = Math.max(3, steps.length)
    const cx = W / 2, cy = (y0 + footTop - 8) / 2, R = Math.min((footTop - 8 - y0) / 2, 300), r0 = R * 0.3, gapA = 0.035, sx = Math.min(1.12, (W / 2 - M) / R) // a near-round flower; a flat ellipse reads as a pie
    const ptAt = (r: number, a: number) => [cx + r * sx * Math.cos(a), cy + r * Math.sin(a)] as [number, number]
    const ring0 = Array.from({ length: 73 }, (_, j) => ptAt(r0 * 0.78, (2 * Math.PI * j) / 72))
    decor.push({ id: 'petal-core', kind: 'graphic', box: { x: cx - r0 * sx, y: cy - r0, w: 2 * r0 * sx, h: 2 * r0 }, name: 'frr-petal core', marks: [{ kind: 'path', name: 'frr-petal core', paths: [ring0], box: { x: cx - r0 * sx, y: cy - r0, w: 2 * r0 * sx, h: 2 * r0 }, stroke: L.color.muted, width: 2, dash: true } as any] })
    const core = one((o) => o.kind === 'text' && o.role === 'exhibit' && !(o as any).step)
    if (core) { (core as any).__center = true; (core as any).__color = cp.focus; const cw0 = r0 * sx * 1.3, h = height(textOf(core), L.type.exhibit, cw0); setText(core, 'exhibit', cx - cw0 / 2, cy - h / 2, cw0) }
    const pal = [cp.focus, cp.dark, cp.accent, cp.dark, cp.focus, cp.accent]
    steps.forEach((sk, i) => {
      const am = -Math.PI / 2 + (2 * Math.PI * i) / n, a0 = am - Math.PI / n + gapA, a1 = am + Math.PI / n - gapA, col = pal[i % pal.length]!
      const arc = (r: number, from: number, to: number) => Array.from({ length: 25 }, (_, j) => ptAt(r, from + ((to - from) * j) / 24))
      const shape = [...arc(r0, a0, a1), ...arc(R, a1, a0)]; shape.push(shape[0]!)
      const xs = shape.map((q) => q[0]), ys = shape.map((q) => q[1]), b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
      decor.push({ id: `petal-${sk}`, kind: 'graphic', box: b, name: `frr-petal ${sk}`, marks: [{ kind: 'path', name: `frr-petal ${sk}`, paths: [shape], box: b, stroke: tintHex(col, i % 2 ? 0.9 : 0.82), width: 0.01, fill: tintHex(col, i % 2 ? 0.9 : 0.82), closed: true } as any] })
      const side = (a: number) => Array.from({ length: 6 }, (_, j) => ptAt(r0 + 3 + (R - r0) * 0.45 * (j / 5), a)), edge = arc(r0 + 4, a0 + 0.02, a1 - 0.02), eb = { x: Math.min(...edge.map((q) => q[0])), y: Math.min(...edge.map((q) => q[1])), w: Math.max(...edge.map((q) => q[0])) - Math.min(...edge.map((q) => q[0])) + 1, h: Math.max(...edge.map((q) => q[1])) - Math.min(...edge.map((q) => q[1])) + 1 }
      decor.push({ id: `petal-edge-${sk}`, kind: 'graphic', box: eb, name: `frr-petal edge ${sk}`, marks: [{ kind: 'path', name: `frr-petal edge ${sk}`, paths: [edge], box: eb, stroke: col, width: 8 } as any] })
      // the text block: centred on the petal's middle radius, as wide as the petal's chord there
      const rm = (r0 + R) / 2 + R * 0.04, [mx, my] = ptAt(rm, am), tw = Math.min(260, 2 * rm * Math.sin(Math.min(Math.PI / n - gapA, 1.1)) * sx * 0.8)
      const objs = d.objects.filter((o) => (o as any).step?.k === sk), ic = (objs.find((o) => (o as any).step?.icon) as any)?.step.icon
      const head = objs.find((o) => o.kind === 'text' && o.role === 'exhibit'), rest = objs.filter((o) => o !== head && o.kind === 'text')
      const hh = (head ? height(textOf(head as any), L.type.exhibit, tw) + 4 : 0) + rest.reduce((a, o) => a + height(textOf(o as any), L.type.body, tw) + 3, 0) + (ic ? 40 : 0)
      let ty = my - hh / 2
      if (ic) { icon(`petal-ic-${sk}`, `icon:${ic}`, { x: mx - 16, y: ty, w: 32, h: 32 }, col); ty += 40 }
      if (head) { (head as any).__center = true; ty = setText(head, 'exhibit', mx - tw / 2, ty, tw) + 4 }
      for (const o of rest) { (o as any).__center = true; ty = setText(o, 'body', mx - tw / 2, ty, tw) + 3 }
      if (hh > (R - r0) * 0.95) notes.push(`petal ${sk}: its words do not fit the petal; shorten them`)
    })
    if (steps.length < 3) notes.push('a petal radial needs three to six steps')
  } else if (k === 'ring') {
    // an icon ring around a central question (cyber ecosystem page, studied at full size): a large central circle framed by
    // two partial arcs; a thin arc hugging its lower half with a node per item; a layered icon disc just outside each node
    // (coloured ring, pale tint, inner disc with the icon, a pointer toward its card); cards close to their discs, staggered
    // (upper pair further out, lower pair pulled in, an odd one centred below), pale grey, centred text, the title in the
    // disc's colour and a thick coloured foot rule. Five shades of one hue family, one per item. Words only.
    const y0 = header(M, top0, W - 2 * M, 2) + 6, cp = chartPalette(L), steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b).slice(0, 5), n = steps.length
    const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map((q) => Math.round(parseInt(a.slice(q, q + 2), 16) * (1 - t) + parseInt(b.slice(q, q + 2), 16) * t).toString(16).padStart(2, '0')).join('')
    const shades = [cp.accent, mix(cp.focus, cp.accent, 0.5), cp.focus, mix(cp.dark, cp.focus, 0.5), cp.dark]
    const pal = n === 5 ? shades : n === 4 ? [shades[0]!, shades[1]!, shades[3]!, shades[4]!] : [shades[0]!, shades[2]!, shades[4]!]
    const area = footTop - 8 - y0, Rc = Math.min(110, area * 0.24), cx = W / 2, cy = y0 + Rc + 14, Rn = Rc + 16, Rd = Math.min(42, area * 0.095), Rdisc = Rn + Rd + 12
    const arcAt = (id: string, r: number, a0: number, a1: number, col: string, w: number) => { const pts = Array.from({ length: 41 }, (_, j) => [cx + r * Math.cos(a0 + ((a1 - a0) * j) / 40), cy + r * Math.sin(a0 + ((a1 - a0) * j) / 40)] as [number, number]); const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 }; decor.push({ id, kind: 'graphic', box: b, name: `frr-${id}`, marks: [{ kind: 'path', name: `frr-${id}`, paths: [pts], box: b, stroke: col, width: w } as any] }) }
    const dg = Math.PI / 180
    // the centre: a white circle with a hairline, two partial arcs above it as a frame
    decor.push({ id: 'ring-core', kind: 'badge', box: { x: cx - Rc, y: cy - Rc, w: 2 * Rc, h: 2 * Rc }, fill: L.color.paper, text: '' })
    arcAt('ring-core-line', Rc, 0, 2 * Math.PI, tintHex(cp.accent, 0.35), 2.5)
    arcAt('ring-frame-l', Rc + 14, 195 * dg, 255 * dg, cp.accent, 3); arcAt('ring-frame-r', Rc + 14, 285 * dg, 345 * dg, cp.dark, 3)
    const core = one((o) => o.kind === 'text' && !(o as any).step && o.role !== 'headline' && o.role !== 'source' && o.role !== 'standfirst')
    if (core) { (core as any).__center = true; (core as any).__color = cp.focus; const w0 = Rc * 1.45, h = height(textOf(core), L.type.exhibit, w0); setText(core, 'exhibit', cx - w0 / 2, cy - h / 2, w0) }
    // the node arc under the centre and the item angles (20 to 160 degrees, as in the reference)
    const angs = steps.map((_, i) => (n === 1 ? 90 : 160 - (140 * i) / (n - 1)) * dg)
    arcAt('ring-node-arc', Rn, 15 * dg, 165 * dg, mix(cp.focus, '#FFFFFF', 0.45), 1.5)
    const cardW = Math.min(300, W * 0.235), discs: { x: number; y: number }[] = []
    steps.forEach((sk, i) => {
      const a = angs[i]!, col = pal[i % pal.length]!, nx = cx + Rn * Math.cos(a), ny = cy + Rn * Math.sin(a), dx = cx + Rdisc * Math.cos(a), dy = cy + Rdisc * Math.sin(a); discs.push({ x: dx, y: dy })
      decor.push({ id: `ring-node-${sk}`, kind: 'badge', box: { x: nx - 8, y: ny - 8, w: 16, h: 16 }, fill: L.color.paper, stroke: col, text: '' } as any, { id: `ring-node-in-${sk}`, kind: 'badge', box: { x: nx - 4.5, y: ny - 4.5, w: 9, h: 9 }, fill: col, text: '' })
      // the layered disc: coloured ring, pale tint, inner lighter disc with the icon in the colour
      decor.push({ id: `ring-disc-${sk}`, kind: 'badge', box: { x: dx - Rd, y: dy - Rd, w: 2 * Rd, h: 2 * Rd }, fill: col, text: '' }, { id: `ring-gap-${sk}`, kind: 'badge', box: { x: dx - Rd + 5, y: dy - Rd + 5, w: 2 * Rd - 10, h: 2 * Rd - 10 }, fill: L.color.paper, text: '' }, { id: `ring-tint-${sk}`, kind: 'badge', box: { x: dx - Rd + 9, y: dy - Rd + 9, w: 2 * Rd - 18, h: 2 * Rd - 18 }, fill: tintHex(col, 0.72), text: '' }, { id: `ring-in-${sk}`, kind: 'badge', box: { x: dx - Rd * 0.58, y: dy - Rd * 0.58, w: Rd * 1.16, h: Rd * 1.16 }, fill: tintHex(col, 0.9), text: '' })
      const ic = (d.objects.find((o) => (o as any).step?.k === sk && (o as any).step?.icon) as any)?.step.icon
      if (ic) icon(`ring-ic-${sk}`, `icon:${ic}`, { x: dx - Rd * 0.42, y: dy - Rd * 0.42, w: Rd * 0.84, h: Rd * 0.84 }, col)
    })
    // cards: left items on the left, right on the right, the middle of an odd set below; outer pair high, inner pair low
    const order = steps.map((_, i) => i), mid = n % 2 ? (n - 1) / 2 : -1
    const chOf = (i: number) => { const objs = d.objects.filter((o) => (o as any).step?.k === steps[i]), head = objs.find((o) => o.kind === 'text' && o.role === 'exhibit'), tw = cardW - 36
      return Math.max(118, (head ? height(textOf(head as any), { ...L.type.exhibit, bold: true }, tw) + 6 : 0) + objs.filter((o) => o !== head && o.kind === 'text').reduce((q, o) => q + height(textOf(o as any), L.type.body, tw) + 3, 0) + 40) }
    order.forEach((i) => {
      const sk = steps[i]!, col = pal[i % pal.length]!, { x: dx, y: dy } = discs[i]!, objs = d.objects.filter((o) => (o as any).step?.k === sk)
      const head = objs.find((o) => o.kind === 'text' && o.role === 'exhibit'), rest = objs.filter((o) => o !== head && o.kind === 'text'), tw = cardW - 36
      const hh = (head ? height(textOf(head as any), { ...L.type.exhibit, bold: true }, tw) + 6 : 0) + rest.reduce((q, o) => q + height(textOf(o as any), L.type.body, tw) + 3, 0), ch = Math.max(118, hh + 40)
      const left = i < n / 2 && i !== mid, below = i === mid
      // each side stacks its cards with a gap: the outer card high at the margin, the inner one under it pulled inward
      const outer = i === 0 || i === n - 1, sideIdx = left ? [0, 1].filter((q) => q < n && q !== mid) : [n - 1, n - 2].filter((q) => q >= 0 && q !== mid), inSide = sideIdx.length
      const stackH = sideIdx.reduce((q, z) => q + chOf(z), 0) + 22 * (inSide - 1), stackTop = Math.max(y0 + 8, Math.min(footTop - 8 - stackH, (discs[sideIdx[0]!]!.y + discs[sideIdx[inSide - 1]!]!.y) / 2 - stackH / 2))
      const kx = below ? cx - cardW / 2 : left ? M + (outer ? 0 : Math.min(100, Math.max(0, dx - Rd - 22 - cardW - M))) : W - M - cardW - (outer ? 0 : Math.min(100, Math.max(0, W - M - cardW - (dx + Rd + 22))))
      const ky = below ? Math.min(footTop - 4 - ch, dy + Rd + 22) : outer || inSide === 1 ? stackTop : stackTop + chOf(sideIdx[0]!) + 22
      decor.push({ id: `ring-card-${sk}`, kind: 'rule', box: { x: kx, y: ky, w: cardW, h: ch }, fill: '#F5F6F7' }, { id: `ring-foot-${sk}`, kind: 'rule', box: { x: kx, y: ky + ch - 4, w: cardW, h: 4 }, fill: col })
      // a small pointer from the disc toward its card
      const px = below ? dx : left ? dx - Rd : dx + Rd, py = below ? dy + Rd : dy, s0 = 9, tri: [number, number][] = below ? [[px - s0, py - 2], [px + s0, py - 2], [px, py + s0], [px - s0, py - 2]] : left ? [[px + 2, py - s0], [px + 2, py + s0], [px - s0, py], [px + 2, py - s0]] : [[px - 2, py - s0], [px - 2, py + s0], [px + s0, py], [px - 2, py - s0]]
      const tb = { x: Math.min(...tri.map((q) => q[0])), y: Math.min(...tri.map((q) => q[1])), w: 2 * s0 + 2, h: 2 * s0 + 2 }
      decor.push({ id: `ring-ptr-${sk}`, kind: 'graphic', box: tb, name: `frr-ring pointer ${sk}`, marks: [{ kind: 'path', name: `frr-ring pointer ${sk}`, paths: [tri], box: tb, stroke: col, width: 0.01, fill: col, closed: true } as any] })
      let ty = ky + (ch - 4 - hh) / 2
      if (head) { (head as any).__center = true; (head as any).__color = col === cp.accent ? mix(cp.accent, cp.dark, 0.25) : col; ty = setText(head, 'exhibit', kx + 18, ty, tw) + 6 }
      for (const o of rest) { (o as any).__center = true; ty = setText(o, 'body', kx + 18, ty, tw) + 3 }
    })
    if (n < 3) notes.push('an icon ring needs three to five items')
  } else if (k === 'loop') {
    // a chain of loops (gen-AI success factors page, studied at full size): the headline large in the left third; across the
    // top of the right two thirds a ribbon of three (two to four) eye-shaped loops in a row, round at the ends, crossing in
    // an X between cells and woven (the strand passing under breaks), one colour per loop; a solid disc with a white icon at
    // each loop's centre; under each loop its name large and bold, a thin rule, then its items as rows that line up across
    // the columns. Words only.
    const cp = chartPalette(L), steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b).slice(0, 4), n = Math.max(1, steps.length)
    const leftW = cols(4) - 10
    // the headline is the left third's only content: set it as large as fits in up to five lines (the reference's ~48 pt)
    const hpt = [48, 44, 40, 36, 32].find((pt) => height(textOf(headline), { ...L.type.headline, pt }, leftW * 0.86) <= (pt * 96 / 72) * 1.25 * 4 && !textOf(headline).split(" ").some((w) => height(w, { ...L.type.headline, pt }, leftW * 0.86) > (pt * 96 / 72) * 1.3)) ?? 32; (headline as any).__pt = hpt
    const hy = header(M, top0 + 40, leftW, 6, leftW)
    void hy
    const xR = M + cols(4) + G + 20, cellW = (W - M - xR) / n, loopH = Math.min(105, cellW * 0.42), cy = top0 + 34 + loopH, cols3 = [cp.dark, cp.accent, cp.focus, cp.dark]
    const f = (u: number, pL: number, pR: number) => Math.pow(Math.max(0, Math.sin(Math.PI * u)), u < 0.5 ? pL : pR)
    steps.forEach((sk, k) => {
      const x0 = xR + k * cellW, col = cols3[k % cols3.length]!, pL = k === 0 ? 0.42 : 0.95, pR = k === n - 1 ? 0.42 : 0.95, gap = 0.06
      for (const [nm, sgn, u0, u1] of [['up', -1, k === 0 ? 0 : gap, 1], ['down', 1, 0, k === n - 1 ? 1 : 1 - gap]] as const) {
        const pts = Array.from({ length: 61 }, (_, q) => { const u = u0 + ((u1 - u0) * q) / 60; return [x0 + u * cellW, cy + sgn * loopH * f(u, pL, pR)] as [number, number] })
        const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 }
        decor.push({ id: `loop-${nm}-${sk}`, kind: 'graphic', box: b, name: `frr-loop ${nm} ${sk}`, marks: [{ kind: 'path', name: `frr-loop ${nm} ${sk}`, paths: [pts], box: b, stroke: col, width: 6 } as any] })
      }
      const Rd = Math.min(loopH * 0.52, 54), dx = x0 + cellW / 2, ic = (d.objects.find((o) => (o as any).step?.k === sk && (o as any).step?.icon) as any)?.step.icon
      if (ic) disc(`loop-ic-${sk}`, `icon:${ic}`, { x: dx - Rd, y: cy - Rd, w: 2 * Rd, h: 2 * Rd }, col, '#FFFFFF')
      else decor.push({ id: `loop-disc-${sk}`, kind: 'badge', box: { x: dx - Rd, y: cy - Rd, w: 2 * Rd, h: 2 * Rd }, fill: col, text: '' })
    })
    // names, rules and item rows aligned across the columns
    const tx = (k: number) => xR + k * cellW + 14, tw = cellW - 34, ny = cy + loopH + 22
    const heads = steps.map((sk) => d.objects.find((o) => (o as any).step?.k === sk && o.kind === 'text' && o.role === 'exhibit'))
    const items = steps.map((sk, k) => d.objects.filter((o) => (o as any).step?.k === sk && o.kind === 'text' && o !== heads[k]))
    const nh = Math.max(...heads.map((h) => (h ? height(textOf(h as any), { ...L.type.exhibit, pt: 24, bold: true }, tw) : 0)))
    heads.forEach((h, k) => { if (h) { (h as any).__pt = 24; setText(h, 'exhibit', tx(k), ny, tw) } decor.push({ id: `loop-rule-${k}`, kind: 'rule', box: { x: tx(k), y: ny + nh + 16, w: tw, h: 1.5 }, fill: cp.focus }) })
    const rows = Math.max(1, ...items.map((q) => q.length)), iy = ny + nh + 40, rowH = Math.min(100, (footTop - 10 - iy) / rows)
    items.forEach((q, k) => q.forEach((o, r) => setText(o, 'body', tx(k), iy + r * rowH, tw)))
    if (steps.length < 2) notes.push('a chain of loops needs two to four pillars')
  } else if (k === 'hexes') {
    // a honeycomb: a coloured centre cell with the subject, up to six cells around it with an icon in a white disc, each text
    // beside the comb under a thin rule joined to its cell by a bent leader
    const y0 = header(M, top0, W - 2 * M, 2) + 14, cp = chartPalette(L), steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b).slice(0, 6), n = steps.length
    const cx = W / 2, cy = (y0 + footTop - 12) / 2, r = Math.min(74, (footTop - 12 - y0) / 5.5), dist = r * Math.sqrt(3) + 9
    const hex = (hx: number, hy: number, q: number) => Array.from({ length: 7 }, (_, j) => { const a = (Math.PI / 3) * j; return [hx + q * Math.cos(a), hy + q * Math.sin(a)] as [number, number] })
    const cell = (id: string, hx: number, hy: number, fill: string) => { const b = { x: hx - r, y: hy - r, w: 2 * r, h: 2 * r }; decor.push({ id, kind: 'graphic', box: b, name: `frr-${id}`, marks: [{ kind: 'path', name: `frr-${id}`, paths: [hex(hx, hy, r)], box: b, stroke: fill, width: 0.01, fill, closed: true } as any] }) }
    cell('hex-centre', cx, cy, cp.focus)
    const core = one((o) => o.kind === 'text' && o.role === 'exhibit' && !(o as any).step)
    if (core) { (core as any).__center = true; (core as any).tone = 'onDark'; const h = height(textOf(core), L.type.exhibit, r * 1.5); setText(core, 'exhibit', cx - r * 0.75, cy - h / 2, r * 1.5) }
    // cells clockwise from the upper right; texts right for the first half, left for the second, so leaders never cross
    const angs = [-30, 30, 90, 150, 210, 270], right = [0, 1, 2], place = n <= 2 ? [0, 3] : n === 3 ? [0, 2, 4] : n === 4 ? [0, 1, 3, 4] : n === 5 ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5]
    for (let j = 0; j < 6; j++) if (!place.slice(0, n).includes(j)) { const a = (angs[j]! * Math.PI) / 180; cell(`hex-empty-${j}`, cx + dist * Math.cos(a), cy + dist * Math.sin(a), (L as any).dark ? L.color.surface : '#DFE2E6') }
    const tw = cx - dist - r - 60 - M, rows: Record<'r' | 'l', { i: number; y: number }[]> = { r: [], l: [] }
    place.slice(0, n).forEach((j, i) => { const a = (angs[j]! * Math.PI) / 180; rows[right.includes(j) ? 'r' : 'l'].push({ i, y: cy + dist * Math.sin(a) }) })
    for (const side of ['r', 'l'] as const) {
      const q = rows[side].sort((a, b) => a.y - b.y), hAt = (i: number, pt: number) => d.objects.filter((o) => (o as any).step?.k === steps[i]).reduce((a, o) => a + height(textOf(o as any), { ...L.type[o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'lead'], pt: o.kind === 'text' && o.role === 'exhibit' ? Math.max(14, pt) : pt }, tw) + 4, 14)
      const hPt = [16, 15, 14, 13].find((pt) => (['r', 'l'] as const).every((z) => rows[z].reduce((a, v) => a + hAt(v.i, pt) + 16, 0) <= footTop - 24 - y0)) ?? 13, hOf = (i: number) => hAt(i, hPt)
      const tot = q.reduce((a, z) => a + hOf(z.i), 0), gap = Math.max(12, (footTop - 14 - y0 - tot) / Math.max(1, q.length)); let ty = y0 + (q.length > 1 ? Math.min(gap / 2, 30) : (footTop - y0 - tot) / 2)
      for (const z of q) {
        const j = place[z.i]!, a = (angs[j]! * Math.PI) / 180, hx = cx + dist * Math.cos(a), hy = cy + dist * Math.sin(a), sk = steps[z.i]!, objs = d.objects.filter((o) => (o as any).step?.k === sk), ic = (objs.find((o) => (o as any).step?.icon) as any)?.step.icon, col = [cp.dark, cp.struct, cp.dark, cp.struct, cp.dark, cp.struct][z.i % 6]!
        cell(`hex-${sk}`, hx, hy, (L as any).dark ? cp.focus === cp.accent ? tintHex(L.color.paper, 0.35) : cp.focus : col)
        if (ic) disc(`hex-ic-${sk}`, `icon:${ic}`, { x: hx - r * 0.56, y: hy - r * 0.56, w: r * 1.12, h: r * 1.12 }, '#FFFFFF', deepOf((L as any).primary ?? L.color.navy))
        const tx = side === 'r' ? W - M - tw : M
        let yy = ty
        const head = objs.find((o) => o.kind === 'text' && o.role === 'exhibit')
        if (head) { (head as any).__pt = Math.max(14, hPt); (head as any).__color = (L as any).dark ? '#FFFFFF' : cp.focus; yy = setText(head, 'exhibit', tx, yy, tw) }
        const ry = yy + 1
        const ex = side === 'r' ? tx : tx + tw, kx = side === 'r' ? tx - 26 : tx + tw + 26, vx = hx + (side === 'r' ? 1 : -1) * r * 0.98, b = { x: Math.min(tx, vx), y: Math.min(ry, hy), w: Math.abs((side === 'r' ? tx + tw : tx) - vx), h: Math.abs(ry - hy) + 1 }
        decor.push({ id: `hex-lead-${sk}`, kind: 'graphic', box: b, name: `frr-hex lead ${sk}`, marks: [{ kind: 'path', name: `frr-hex lead ${sk}`, paths: [[[side === 'r' ? tx + tw : tx, ry], [ex, ry], [kx, ry], [vx, hy]]], box: b, stroke: cp.accent, width: 1 } as any] })
        yy = ry + 8
        for (const o of objs) if (o !== head) { (o as any).__pt = hPt; yy = setText(o, 'lead', tx, yy, tw) + 4 }
        if (yy > footTop + 2) notes.push(`cell ${sk}: its text runs past the foot; shorten it`)
        ty += hOf(z.i) + gap
      }
    }
  } else if (k === 'funnel') {
    // an inverted funnel: bands narrowing downwards, the last in the focus colour, each with its name inside and a sentence at
    // the right, level with it, on a thin leader
    const y0 = header(M, top0, W - 2 * M, 2) + 26, cp = chartPalette(L), steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b), n = Math.max(1, steps.length)
    const h = footTop - 22 - y0, fx = M + 30, wTop = W * 0.36, wBot = W * 0.13, bh = h / n, wAt = (t: number) => wTop + (wBot - wTop) * t, cxf = fx + wTop / 2, tx = fx + wTop + 90, tw = W - M - tx
    steps.forEach((sk, i) => {
      const a = wAt(i / n), b = wAt((i + 1) / n), y = y0 + bh * i, fill = i === n - 1 ? cp.focus : i % 2 ? cp.struct : cp.dark, bx = { x: cxf - a / 2, y, w: a, h: bh - 3 }, objs = d.objects.filter((o) => (o as any).step?.k === sk), head = objs.find((o) => o.kind === 'text' && o.role === 'exhibit'), ic = (objs.find((o) => (o as any).step?.icon) as any)?.step.icon
      decor.push({ id: `funnel-${sk}`, kind: 'graphic', box: bx, name: `frr-funnel ${sk}`, marks: [{ kind: 'path', name: `frr-funnel ${sk}`, paths: [[[cxf - a / 2, y], [cxf + a / 2, y], [cxf + b / 2, y + bh - 3], [cxf - b / 2, y + bh - 3], [cxf - a / 2, y]]], box: bx, stroke: fill, width: 0.01, fill, closed: true } as any] })
      const mid = y + bh / 2, iw = ic ? 34 : 0, hw = b - 30
      if (head) { const t = L.type.exhibit, hh = height(textOf(head), t, hw); const tall = hh + (ic ? 34 : 0); if (tall > bh - 8) notes.push(`band ${sk}: its name is too long; shorten it`); (head as any).__center = true; (head as any).__color = '#FFFFFF'; if (ic) icon(`funnel-${sk}`, `icon:${ic}`, { x: cxf - iw / 2, y: mid - tall / 2, w: 28, h: 28 }, '#FFFFFF'); setText(head, 'exhibit', cxf - hw / 2, mid - tall / 2 + (ic ? 34 : 0), hw) }
      const rest = objs.filter((o) => o !== head), rh = rest.reduce((q, o) => q + height(textOf(o as any), { ...L.type.lead, pt: 15 }, tw) + 4, 0)
      const lx0 = cxf + (a + b) / 4 + 10
      rule(`funnel-lead-${sk}`, { x: lx0, y: mid, w: tx - 16 - lx0, h: 0.75 }, L.color.muted)
      decor.push({ id: `funnel-dot-${sk}`, kind: 'badge', box: { x: lx0 - 4, y: mid - 4, w: 8, h: 8 }, fill, text: '' })
      let yy = mid - rh / 2
      for (const o of rest) { (o as any).__pt = 15; yy = setText(o, 'lead', tx, yy, tw) + 4 }
    })
  } else if (k === 'risers') {
    // rising boxes: rounded outlined boxes that overlap like steps, each with its name and a phrase above it, between two named
    // axes; what each direction means is said in words
    const y0 = header(M, top0, W - 2 * M, 2) + 18, cp = chartPalette(L), steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b), n = Math.max(1, steps.length), bot = footTop - 40, ax0 = M + 26, aw = W - M - ax0
    const ax = (id: string, p0: [number, number], p1: [number, number]) => { const ux = Math.sign(p1[0] - p0[0]), uy = Math.sign(p1[1] - p0[1]), hd: [number, number][] = [[p1[0] - 9 * ux + 5 * uy, p1[1] - 9 * uy + 5 * ux], p1, [p1[0] - 9 * ux - 5 * uy, p1[1] - 9 * uy - 5 * ux]], b = { x: Math.min(p0[0], p1[0]) - 5, y: Math.min(p0[1], p1[1]) - 5, w: Math.abs(p1[0] - p0[0]) + 10, h: Math.abs(p1[1] - p0[1]) + 10 }; decor.push({ id, kind: 'graphic', box: b, name: `frr-${id}`, marks: [{ kind: 'path', name: `frr-${id}`, paths: [[p0, p1], hd], box: b, stroke: L.color.ink, width: 1.5 } as any] }) }
    ax('risers-y', [ax0, bot], [ax0, y0]); ax('risers-x', [ax0, bot], [ax0 + aw, bot])
    if (P.axes?.[0]) decor.push({ id: 'risers-xname', kind: 'label', box: { x: ax0 + aw - 320, y: bot + 8, w: 320, h: 20 }, text: P.axes[0], pt: 12, bold: true, color: L.color.ink, align: 'right' })
    if (P.axes?.[1]) decor.push({ id: 'risers-yname', kind: 'label', box: { x: ax0 + 10, y: y0 - 4, w: 260, h: 20 }, text: P.axes[1], pt: 12, bold: true, color: L.color.ink, align: 'left' })
    const over = 22, bw = (aw - 26 + over * (n - 1)) / n, headH = (sk: number, w: number) => d.objects.filter((o) => (o as any).step?.k === sk && o.kind === 'text' && (o.role === 'exhibit' || o.role === 'label')).reduce((a, o) => a + height(textOf(o as any), L.type[o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'bodySmall'], w) + 2, 0)
    const hMax = Math.max(...steps.map((sk) => headH(sk, bw - 30))), bodyOf = (sk: number) => d.objects.filter((o) => (o as any).step?.k === sk && !(o.kind === 'text' && (o.role === 'exhibit' || o.role === 'label'))).reduce((a, o) => a + height(`${itemsOf(o as any)[0]?.lead ?? ''} ${textOf(o as any)}`, { ...L.type.lead, bold: true }, bw - 64) + 8, 34)
    const bodyAt = (sk: number, pt: number) => d.objects.filter((o) => (o as any).step?.k === sk && !(o.kind === 'text' && (o.role === 'exhibit' || o.role === 'label'))).reduce((a, o) => a + height(`${itemsOf(o as any)[0]?.lead ?? ''} ${textOf(o as any)}`, { ...L.type.lead, pt, bold: true }, bw - 64) + 10, 34)
    const room = bot - 12 - (y0 + 26), riserPt = [16, 15, 14, 13].find((q) => Math.max(...steps.map((sk) => bodyAt(sk, q))) <= (room - hMax) * 0.6) ?? 13, bh = Math.min(Math.max((room - hMax) * 0.52, ...steps.map(bodyOf)), room - hMax - 8), rise = Math.max(0, (room - hMax - 8 - bh) / Math.max(1, n - 1)), cols = [cp.accent, cp.struct, cp.focus, cp.dark, cp.peer]
    if (Math.max(...steps.map(bodyOf)) > bh + 4) notes.push('a box is too small for its text; shorten it')
    ;[...steps].forEach((sk, i) => {
      const x = ax0 + 20 + i * (bw - over), y = bot - 12 - bh - rise * i, col = n === 1 ? cp.focus : cols[(i + (n === 2 ? 1 : 0)) % cols.length]!, objs = d.objects.filter((o) => (o as any).step?.k === sk)
      decor.push({ id: `riser-${sk}`, kind: 'card', box: { x, y, w: bw, h: bh }, fill: L.color.paper, stroke: col, round: true })
      decor.push({ id: `riser-in-${sk}`, kind: 'card', box: { x: x + 1.5, y: y + 1.5, w: bw - 3, h: bh - 3 }, fill: L.color.paper, stroke: col, round: true })
      let hy = y - headH(sk, bw - 30) - 6, ty = y + 18
      for (const o of objs) {
        const head = o.kind === 'text' && o.role === 'exhibit', phrase = o.kind === 'text' && o.role === 'label'
        if (head || phrase) { (o as any).__center = true; if (head) (o as any).__color = col === cp.accent || !onDarkFill(col) ? cp.focus : (L as any).dark ? '#FFFFFF' : col; hy = setText(o, head ? 'exhibit' : 'bodySmall', x + 15, hy, bw - 30) + 2 } else { (o as any).__pt = riserPt; ty = setText(o, 'lead', x + 32, ty, bw - 64) + 10 }
      }
    })
  } else if (k === 'section') {
    // a section opener: the colour field takes the left 47%, its numeral in a darker tone of the same colour, the title in
    // white under it; the photograph fills the rest to every edge
    const P0 = (L as any).primary ?? L.color.navy, fieldCol = vividAt(P0, 0.13), fw = W * 0.47, ph = one((o) => o.kind === 'image' && o.role === 'photo') as any
    decor.push({ id: 'section-field', kind: 'rule', box: { x: 0, y: 0, w: ph ? fw : W, h: H }, fill: fieldCol })
    if (ph) { const b = { x: fw, y: 0, w: W - fw, h: H }; pic(ph.id, ph.asset, b, { fit: 'cover', focus: ph.focus, treatment: ph.treatment }); boxes[ph.id] = b }
    else notes.push('a section opener needs a photograph')
    if (P.number) decor.push({ id: 'section-number', kind: 'label', box: { x: M + 12, y: H * 0.14, w: 360, h: 250 }, text: String(P.number), pt: 130, bold: true, font: L.type.display.font, color: vividAt(P0, 0.075), align: 'left' })
    ;(headline as any).__color = '#FFFFFF'
    // a long title takes the smaller size, and starts higher, so it and its line stay on the page
    const sw0 = fw - M - 60, sRole: keyof Language['type'] = lineCount(m, L.type.display.font, textOf(headline), L.type.display.pt, sw0, true) <= 3 ? 'display' : 'headline', sh = height(textOf(headline), L.type[sRole], sw0) + (stand ? 14 + height(textOf(stand), L.type.standfirst, sw0) : 0)
    if (sh > H * 0.5 - 60) notes.push('the section title is too long; shorten it')
    const hy = setText(headline, sRole, M + 16, Math.min(H * 0.5, H - 60 - sh), sw0)
    if (stand) { (stand as any).__color = '#FFFFFF'; setText(stand, 'standfirst', M + 16, hy + 14, fw - M - 60) }
    if (source) { const sw = fw - M - 60, h = height(textOf(source), L.type.footnote, sw); (source as any).__color = '#FFFFFF'; boxes[source.id] = { x: M + 16, y: H - 26 - h, w: sw, h }; const fl = decor.findIndex((x) => x.id === 'foot-line'); if (fl >= 0) decor.splice(fl, 1) }
  } else if (k === 'levers') {
    // a dark numbered list (u20): the title as a tall block upper left, a duotone photograph growing out of the lower left,
    // and white numbered discs with bold titles down the right half
    const ph = one((o) => o.kind === 'image' && o.role === 'photo') as any, tw = W * 0.36
    // the left field is one solid deep colour, which the photograph's top fades into: no visible box edge
    if (ph) { const b = { x: 0, y: H * 0.4, w: W * 0.46, h: H * 0.6 }; decor.unshift({ id: 'levers-field', kind: 'rule', box: { x: 0, y: 0, w: b.w, h: H }, fill: L.color.navyDeep }); pic(ph.id, ph.asset, b, { fit: 'cover', focus: ph.focus, treatment: ph.treatment ?? ['duotone', 'fade-top'] }); boxes[ph.id] = b }
    if (!ph) { // no photograph: the left field carries quiet line work instead of standing empty
      const b = { x: 0, y: 0, w: W * 0.46, h: H }
      decor.unshift({ id: 'levers-field', kind: 'rule', box: b, fill: L.color.navyDeep }, { id: 'levers-lines', kind: 'graphic', box: b, name: 'frr-levers lines', marks: [{ kind: 'path', name: 'frr-levers lines', paths: Array.from({ length: 22 }, (_, i) => { const t = i / 21; return [[0, H * (0.52 + 0.46 * t)], [b.w * (0.12 + 0.86 * t ** 1.6), H]] as [number, number][] }), box: b, stroke: chartPalette(L).accent, width: 0.75 } as any] })
    }
    setText(headline, lineCount(m, L.type.display.font, textOf(headline), L.type.display.pt, tw, true) <= 5 ? 'display' : 'headline', M, H * 0.09, tw)
    const steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b)
    const x0 = W * 0.52, rowH = Math.min(118, (H * 0.8) / Math.max(1, steps.length)), yy0 = (H - rowH * steps.length) / 2
    steps.forEach((sk, i) => {
      const cy = yy0 + rowH * (i + 0.5), objs = d.objects.filter((o) => (o as any).step?.k === sk), tx = x0 + 62, w0 = W - M - tx
      const role = (o: DesignObject): keyof Language['type'] => (o.kind === 'text' && o.role === 'exhibit' ? 'navItem' : 'lead')
      const hs = objs.reduce((a, o) => a + height(textOf(o as any), L.type[role(o)], w0) + 2, 0)
      decor.push({ id: `lever-${sk}`, kind: 'badge', box: { x: x0, y: cy - hs / 2 - 4, w: 38, h: 38 }, fill: '#FFFFFF', text: String(sk), pt: 14, color: deepOf((L as any).primary ?? L.color.navy) })
      let ty = cy - hs / 2
      for (const o of objs) { ty = setText(o, role(o), tx, ty, w0) + 2; (o as any).tone = 'onDark' }
    })
  } else if (k === 'tree') {
    const y = header(M, top0, W - 2 * M, 2) + 26, nodes = d.objects.filter((o) => (o as any).branch) as any[], kids = (id?: string) => nodes.filter((o) => o.branch.parent === id)
    const pos = new Map<string, { lv: number; row: number }>(); let leaf = 0
    const walk = (o: any, lv: number): number => {
      if (pos.has(o.branch.id) || lv > 6) return pos.get(o.branch.id)?.row ?? 0
      pos.set(o.branch.id, { lv, row: 0 })
      const r = kids(o.branch.id).map((q) => walk(q, lv + 1)), row = r.length ? (r[0]! + r[r.length - 1]!) / 2 : leaf++
      pos.get(o.branch.id)!.row = row; return row
    }
    kids(undefined).forEach((o) => walk(o, 0))
    const levels = Math.max(0, ...[...pos.values()].map((q) => q.lv)) + 1, gx = 54, nw = (W - 2 * M - gx * (levels - 1)) / levels, rh = (footTop - 20 - y) / Math.max(1, leaf), nh = Math.min(84, rh - 10), cp = chartPalette(L)
    const at = (id: string) => { const q = pos.get(id)!; return { x: M + q.lv * (nw + gx), y: y + (q.row + 0.5) * rh - nh / 2 } }
    for (const o of nodes) {
      if (!pos.has(o.branch.id)) { notes.push(`${o.id}: its parent is not in the tree`); continue }
      const b0 = at(o.branch.id), bh = o.kind === 'kpi' ? Math.min(Math.max(nh, lineH(L.type.cellFigure) + height(o.label, L.type.caption, nw - 28) + 28), Math.max(nh, rh - 6)) : nh, b = { x: b0.x, y: b0.y + (nh - bh) / 2 }, lv = pos.get(o.branch.id)!.lv, fill = lv === 0 ? deepOf((L as any).primary ?? L.color.navy) : lv === 1 && levels > 2 ? L.color.navy : L.color.panel ?? L.color.surface
      decor.push({ id: `tree-box-${o.id}`, kind: 'rule', box: { x: b.x, y: b.y, w: nw, h: bh }, fill })
      if (onDarkFill(fill)) o.tone = 'onDark'
      const mk = markOf(o), mi = mk ? 46 : 0, iw = nw - 28 - mi
      if (mk?.startsWith('icon:')) disc(`tree-${o.id}`, mk, { x: b.x + 12, y: b.y + bh / 2 - 18, w: 36, h: 36 }, onDarkFill(fill) ? '#FFFFFF' : L.color.navy, onDarkFill(fill) ? L.color.navy : '#FFFFFF')
      if (o.kind === 'kpi') setFigure(o, 'cellFigure', b.x + 14 + mi, b.y + Math.max(4, (bh - lineH(L.type.cellFigure) - height(o.label, L.type.caption, iw) - 4) / 2), iw)
      else { const r: keyof Language['type'] = lv < 2 && levels > 2 ? 'exhibit' : 'body', th = height(textOf(o), L.type[r], iw); setText(o, r, b.x + 14 + mi, b.y + Math.max(2, (nh - th) / 2 + 4), iw); if (th > nh) notes.push(`${o.id}: too long for its box`) }
      if (o.branch.parent) { const q = at(o.branch.parent), xa = q.x + nw, ya = q.y + nh / 2, yb = b0.y + nh / 2, xm = xa + gx / 2, bx = { x: xa, y: Math.min(ya, yb), w: gx, h: Math.max(1, Math.abs(yb - ya)) }
        decor.push({ id: `tree-link-${o.id}`, kind: 'graphic', box: bx, name: `frr-tree ${o.id}`, marks: [{ kind: 'path', name: `frr-tree ${o.id}`, paths: [[[xa, ya], [xm, ya], [xm, yb], [b.x, yb]]], box: bx, stroke: L.color.muted, width: 1.25 } as any] }) }
    }
  } else if (k === 'pyramid') {
    const y = header(M, top0, W - 2 * M, 2) + 26, objsOf = (r: number) => d.objects.filter((o) => (o as any).step?.k === r && o.kind === 'text' && o.role === 'exhibit'), notesOf = (r: number) => d.objects.filter((o) => (o as any).step?.k === r && o.kind === 'text' && o.role !== 'exhibit'), side = d.objects.some((o) => (o as any).step && o.kind === 'text' && o.role !== 'exhibit'), full = side ? cols(8) : W - 2 * M
    const rows = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b)
    const n = Math.max(1, rows.length), h = (footTop - 20 - y) / n, cp = chartPalette(L)
    rows.forEach((r, i) => {
      const os = objsOf(r), rw = full * (n === 1 ? 1 : 0.36 + (0.64 * i) / (n - 1)), bw = (rw - 8 * (os.length - 1)) / os.length
      notesOf(r).forEach((o) => { const nx = M + full + 34; rule(`note-rule-${o.id}`, { x: M + (full + rw) / 2 + 8, y: y + i * h + (h - 8) / 2, w: Math.max(4, nx - 12 - M - (full + rw) / 2 - 8), h: 1 }, L.color.muted); setText(o, 'body', nx, y + i * h + Math.max(0, (h - 8 - height(textOf(o), L.type.body, W - M - nx)) / 2), W - M - nx) })
      os.forEach((o, j) => {
        const ic = (o as any).step?.icon
        const x = M + (full - rw) / 2 + j * (bw + 8), th = height(textOf(o), L.type.exhibit, bw - 24)
        decor.push({ id: `block-${o.id}`, kind: 'rule', box: { x, y: y + i * h, w: bw, h: h - 8 }, fill: i === 0 ? cp.focus : i < n - 1 ? L.color.navy : deepOf((L as any).primary ?? L.color.navy) })
        if (ic) icon(`blk-${o.id}`, `icon:${ic}`, { x: x + bw / 2 - 13, y: y + i * h + (h - 8 - th) / 2 - 14, w: 26, h: 26 }, '#FFFFFF')
        setText(o, 'exhibit', x + 12, y + i * h + (h - 8 - th) / 2 + (ic ? 16 : 0), bw - 24); (o as any).tone = 'onDark'; (o as any).__center = true
        if (th > h - 12) notes.push(`${o.id}: too long for its block`)
      })
    })
  } else if (k === 'contents' || k === 'numbered') {
    const steps = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b)
    const contents = k === 'contents', fw = contents ? cols(4) + M : 0
    if (contents) { background = deepOf((L as any).primary ?? L.color.navy); decor.push({ id: 'contents-field', kind: 'rule', box: { x: 0, y: 0, w: fw, h: H }, fill: '#FFFFFF' }) }
    const y = contents ? (setText(headline, 'headline', M, H * 0.22, fw - 2 * M + 24), 120) : Math.max(header(M, top0, W - 2 * M, 2) + 60, H * 0.34)
    const nc = contents ? (steps.length === 4 ? 2 : Math.min(3, steps.length)) : Math.max(1, steps.length), x0 = contents ? fw + 48 : M, cw = (W - M - x0) / nc, rowH = (H - 180) / Math.max(1, Math.ceil(steps.length / nc))
    const focus = chartPalette(L).focus, light = lightAccentOf((L as any).primary ?? L.color.navy)
    const ph = one((o) => o.kind === 'image' && o.role === 'photo') as any
    if (contents && ph) { const pb = { x: 0, y: H * 0.56, w: fw, h: H * 0.44 }; pic(ph.id, ph.asset, pb, { fit: 'cover', focus: ph.focus, treatment: ph.treatment ?? ['duotone'] }); boxes[ph.id] = pb }
    const con = contents ? undefined : one((o) => o.kind === 'text' && o.role === 'conclusion')
    if (con) { const ch = height(textOf(con), L.type.conclusion, W - 2 * M - 48) + 32, cy = footTop - 20 - ch; decor.push({ id: 'numbered-band', kind: 'rule', box: { x: M, y: cy, w: W - 2 * M, h: ch }, fill: deepOf((L as any).primary ?? L.color.navy) }); setText(con, 'conclusion', M + 24, cy + 16, W - 2 * M - 48); (con as any).tone = 'onDark'; (con as any).__center = true }
    // rows (`params.rows`): one full-width row per point (numeral, icon disc, bold title, text), spread over the page height
    const rowsMode = !contents && !!(P as any).rows
    if (rowsMode) {
      const ry0 = header(M, top0, W - 2 * M, 2) + 34, ry1 = con ? Math.min(...decor.filter((q) => q.id === 'numbered-band').map((q: any) => q.box.y)) - 22 : footTop - 16, rh = (ry1 - ry0) / Math.max(1, steps.length), nt = L.type.heroMid
      steps.forEach((sk, i) => {
        const yy = ry0 + rh * i, mid = yy + rh / 2, si = (d.objects.find((q) => (q as any).step?.k === sk && (q as any).step.icon) as any)?.step.icon
        if (i) rule(`num-rule-${sk}`, { x: M, y: yy, w: W - 2 * M, h: 1 }, L.color.hair)
        decor.push({ id: `num-${sk}`, kind: 'label', box: { x: M, y: mid - 28, w: 60, h: 56 }, text: String(sk), pt: nt.pt, bold: true, font: nt.font, color: focus, align: 'left' })
        if (si) disc(`ni-${sk}`, `icon:${si}`, { x: M + 70, y: mid - 27, w: 54, h: 54 }, L.color.navy, (L as any).dark ? L.color.paper : '#FFFFFF')
        for (const o of d.objects.filter((q) => (q as any).step?.k === sk)) {
          const head = o.kind === 'text' && o.role === 'exhibit', tx = head ? M + 152 : M + 470, tw = head ? 290 : W - M - tx
          const want = head ? 16 : 15, fits = (pt: number) => height(textOf(o as any), { ...L.type[head ? 'exhibit' : 'lead'], pt }, tw) <= rh - 14, pt = [want, 14, 13].find(fits) ?? 13
          ;(o as any).__pt = pt
          setText(o, head ? 'exhibit' : 'lead', tx, mid - height(textOf(o as any), { ...L.type[head ? 'exhibit' : 'lead'], pt }, tw) / 2, tw)
        }
      })
    }
    if (!rowsMode) steps.forEach((sk, i) => {
      const x = x0 + cw * (i % nc), yy = y + (contents ? Math.floor(i / nc) * rowH : 0), lit = !P.current || P.current === sk
      const nt = L.type.heroMid
      decor.push({ id: `num-${sk}`, kind: 'label', box: { x, y: yy, w: cw - 20, h: 56 }, text: contents ? String(sk).padStart(2, '0') : String(sk), pt: nt.pt, bold: true, font: nt.font, color: contents ? (lit ? light : '#7F8C99') : focus, align: 'left' })
      rule(`num-rule-${sk}`, { x, y: yy + 62, w: cw - 28, h: 1 }, contents ? (lit ? '#FFFFFF' : '#7F8C99') : L.color.ink)
      const si = (d.objects.find((q) => (q as any).step?.k === sk && (q as any).step.icon) as any)?.step.icon
      if (si) { if (contents) icon(`ci-${sk}`, `icon:${si}`, { x: x + cw - 64, y: yy + 12, w: 34, h: 34 }, lit ? '#FFFFFF' : '#7F8C99'); else disc(`ni-${sk}`, `icon:${si}`, { x: x + cw - 82, y: yy - 4, w: 54, h: 54 }, L.color.navy, '#FFFFFF') }
      let ty = yy + 76
      for (const o of d.objects.filter((q) => (q as any).step?.k === sk)) {
        ty = setText(o, o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'body', x, ty, cw - 28) + 8
        if (contents) { (o as any).tone = 'onDark'; if (!lit) (o as any).accent = 'muted' }
      }
      if (ty > footTop) notes.push(`step ${sk}: its text runs past the foot`)
    })
  } else if (k === 'hub') {
    // a radial hub: a central disc (the subject; its icon and a short label from the spoke-0 text) ringed in the structure
    // colour, satellites evenly around it (icon discs with an outer arc), dotted spokes, and a card per satellite with its
    // number, title (exhibit) and text (body), set on the side away from the centre
    const y0h = header(M, top0, W - 2 * M, 2) + 20, cp = chartPalette(L)
    const spokes = [...new Set(d.objects.map((o) => (o as any).spoke?.k).filter((x): x is number => typeof x === 'number' && x > 0))].sort((a, b) => a - b)
    const n = Math.max(1, spokes.length), cy = (y0h + footTop - 10) / 2, cx = W / 2, area = footTop - 10 - y0h
    const R0 = Math.min(84, area * 0.21), Rs = Math.min(38, area * 0.1), orbit = Math.min(area * 0.42, 230), hubCard = Math.min(264, W / 2 - M - 40), ax = Math.min(W * 0.24, 300, W / 2 - M - hubCard - 10 - Rs - 24) // satellites on an ellipse; a card always fits outside its disc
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
    const cardW = hubCard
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
      // a rounded card with a coloured tab on its outer side, its number, title and text; a small dot where the spoke meets the ring
      const hs = objs.reduce((q, o) => q + height(textOf(o as any), L.type[o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'bodySmall'], cardW - 78) + 3, 0), ch = Math.max(62, hs + 20)
      const kx = Math.min(W - M - cardW - 10, Math.max(M + 10, right ? sx + Rs + 20 : sx - Rs - 20 - cardW)), ky = Math.min(footTop - ch - 6, sy - ch / 2)
      decor.push({ id: `hub-tab-${sk}`, kind: 'card', box: { x: right ? kx + cardW - 30 : kx - 10, y: ky + 7, w: 40, h: ch - 14 }, fill: col, round: true })
      decor.push({ id: `hub-card-${sk}`, kind: 'card', box: { x: kx, y: ky, w: cardW, h: ch }, fill: (L as any).dark ? L.color.surface : L.color.paper, stroke: col, round: true })
      decor.push({ id: `hub-dot-${sk}`, kind: 'badge', box: { x: cx + (R0 + 12) * ux - 7, y: cy + (R0 + 12) * uy - 7, w: 14, h: 14 }, fill: col, text: '' })
      decor.push({ id: `hub-num-${sk}`, kind: 'label', box: { x: kx + 14, y: ky + (ch - hs) / 2 - 2, w: 40, h: 30 }, text: String(sk).padStart(2, '0'), pt: 18, bold: true, color: col === cp.accentSoft ? cp.accent : col, align: 'left' })
      let ty = ky + (ch - hs) / 2
      for (const o of objs) ty = setText(o, o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'bodySmall', kx + 58, ty, cardW - 78) + 3
    })
    // cards that cannot keep clear of one another or of a disc are reported, never left overlapping in silence
    const hc = decor.filter((q) => q.id.startsWith('hub-card-')).map((q) => q.box), hd = decor.filter((q) => /^(hub-sat-|disc-hub-sat)/.test(q.id)).map((q) => q.box)
    const meet = (a: Box, b: Box) => a.x < b.x + b.w - 1 && a.x + a.w > b.x + 1 && a.y < b.y + b.h - 1 && a.y + a.h > b.y + 1
    if (hc.some((q, i) => hd.some((z) => meet(q, z)) || hc.some((z, j) => i < j && meet(q, z)))) notes.push('the hub cards overlap: use fewer words or fewer items')
  } else if (k === 'stages') {
    // stage columns: a coloured header with an icon per stage, the stage's rows (lead texts: label and words) under it,
    // a conceptual curve across the stages in a soft fill (words only, never data), a time arrow under the columns
    let y = header(M, top0, W - 2 * M, 2) + 24
    const stages = [...new Set(d.objects.map((o) => (o as any).step?.k).filter((x): x is number => typeof x === 'number'))].sort((a, b) => a - b)
    const n = Math.max(1, stages.length), gap = 14, cw = (W - 2 * M - gap * (n - 1)) / n, cp = chartPalette(L)
    const cols = [cp.dark, cp.focus, cp.accent, cp.struct, cp.peer]
    const headH = 40, bottom = footTop - 46, strong = (q: string) => (q === cp.accent || !onDarkFill(q) ? cp.focus : q)
    const shape = P.curve ?? 'rise-fall'
    let textBottom = 0
    const fy = (t: number) => shape === 'rise' ? 1 - t * t * 0.85 : shape === 'fall' ? 0.15 + t * t * 0.85 : shape === 'cycle' ? 0.5 - 0.38 * Math.sin(t * 2 * Math.PI) : 1 - 0.88 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 1.4
    stages.forEach((sk, i) => {
      const x0 = M + i * (cw + gap), col = cols[i % cols.length]!
      decor.push({ id: `stage-body-${sk}`, kind: 'rule', box: { x: x0, y: y + headH, w: cw, h: bottom - y - headH }, fill: tintHex(col, 0.9) })
      decor.push({ id: `stage-head-${sk}`, kind: 'rule', box: { x: x0, y, w: cw, h: headH }, fill: col })
      const nx = x0 + cw / 2
      decor.push({ id: `stage-notch-${sk}`, kind: 'graphic', box: { x: nx - 11, y: y + headH - 1, w: 22, h: 12 }, name: `frr-stage notch ${sk}`, marks: [{ kind: 'path', name: `frr-stage notch ${sk}`, paths: [[[nx - 11, y + headH - 1], [nx + 11, y + headH - 1], [nx, y + headH + 11], [nx - 11, y + headH - 1]]], box: { x: nx - 11, y: y + headH - 1, w: 22, h: 12 }, stroke: col, width: 0.01, fill: col, closed: true } as any] })
      const objs = d.objects.filter((o) => (o as any).step?.k === sk), title = objs.find((o) => o.kind === 'text' && o.role === 'exhibit'), ic = objs.find((o) => (o as any).step?.icon) as any
      if (ic) disc(`stage-icon-${sk}`, `icon:${ic.step.icon}`, { x: x0 + 9, y: y + 5, w: 30, h: 30 }, '#FFFFFF', col)
      if (title) { setText(title, 'exhibit', x0 + (ic ? 48 : 14), y + 10, cw - (ic ? 56 : 24)); (title as any).tone = 'onDark' }
      let ty = y + headH + 24
      for (const o of objs) if (o !== title) {
        const it = itemsOf(o as any)[0], lead = it?.lead
        if (lead && o.kind === 'text') { // a row: its label at the left, its words at the right in the stage's colour, a hairline under it
          const lab = lead.replace(/\.$/, ''), lwid = Math.min(cw * 0.5, m.measure(lab.toUpperCase(), { fontFamily: L.type.caption.font, fontSizePx: px(9), bold: true, italic: false }) + 14)
          decor.push({ id: `stage-label-${o.id}`, kind: 'label', box: { x: x0 + 14, y: ty + 2, w: lwid, h: 16 }, text: lab.toUpperCase(), pt: 9, bold: true, color: L.color.muted, align: 'left' })
          ;(o as any).text = { ...(o as any).text, lead: undefined }; (o as any).__right = true; (o as any).__color = strong(col); (o as any).__pt = 12
          const y1 = setText(o, 'bodySmall', x0 + 14 + lwid, ty, cw - 28 - lwid)
          rule(`stage-row-${o.id}`, { x: x0 + 14, y: y1 + 4, w: cw - 28, h: 0.75 }, L.color.hair); ty = y1 + 10
        } else ty = setText(o, 'bodySmall', x0 + 14, ty, cw - 28) + 8
      }
      textBottom = Math.max(textBottom, ty)
    })
    // one curve across all stages, from a shared top, so it runs on unbroken from column to column
    const top = Math.max(textBottom + 16, y + headH + (bottom - y - headH) * 0.42), h = bottom - top, steps = 24
    stages.forEach((sk, i) => {
      const x0 = M + i * (cw + gap), col = cols[i % cols.length]!
      const pts = Array.from({ length: steps + 1 }, (_, j) => { const t = (i + j / steps) / n; return [x0 + (cw * j) / steps, top + h * fy(t)] as [number, number] })
      decor.push({ id: `stage-area-${sk}`, kind: 'graphic', box: { x: x0, y: top, w: cw, h }, name: `frr-stage area ${sk}`,
        marks: [{ kind: 'path', name: `frr-stage area ${sk}`, paths: [[...pts, [x0 + cw, bottom], [x0, bottom], pts[0]!]], box: { x: x0, y: top, w: cw, h }, stroke: tintHex(col, 0.7), width: 0.01, fill: tintHex(col, 0.7), closed: true } as any,
          { kind: 'path', name: `frr-stage curve ${sk}`, paths: [pts], box: { x: x0, y: top, w: cw, h }, stroke: col, width: 3.5 } as any,
          { kind: 'path', name: `frr-stage drop ${sk}`, paths: [[pts[steps / 2]!, [x0 + cw / 2, bottom]]], box: { x: x0 + cw / 2, y: pts[steps / 2]![1], w: 1, h: Math.max(1, bottom - pts[steps / 2]![1]) }, stroke: '#FFFFFF', width: 1.5 } as any] })
      const pm = pts[steps / 2]!
      decor.push({ id: `stage-dot-${sk}`, kind: 'badge', box: { x: pm[0] - 9, y: pm[1] - 9, w: 18, h: 18 }, fill: '#FFFFFF', text: '' }, { id: `stage-dot-in-${sk}`, kind: 'badge', box: { x: pm[0] - 6, y: pm[1] - 6, w: 12, h: 12 }, fill: col, text: '' })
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
      const pw = (W - 2 * M) / phases.length, R = 36
      let hb = y
      phases.forEach((sk, i) => {
        const x0 = M + pw * i, col = cols[i % cols.length]!, objs = d.objects.filter((o) => (o as any).step?.k === sk), ic = objs.find((o) => (o as any).step?.icon) as any
        decor.push({ id: `phase-ring-${sk}`, kind: 'badge', box: { x: x0 + pw / 2 - R, y, w: 2 * R, h: 2 * R }, fill: L.color.paper, stroke: col, text: '' })
        if (ic) icon(`phase-icon-${sk}`, `icon:${ic.step.icon}`, { x: x0 + pw / 2 - R * 0.55, y: y + R * 0.45, w: R * 1.1, h: R * 1.1 }, col === cp.accentSoft ? cp.accent : col)
        let ty = y + 2 * R + 8
        for (const o of objs) { ty = setText(o, o.kind === 'text' && o.role === 'exhibit' ? 'exhibit' : 'bodySmall', x0 + 6, ty, pw - 12) + 4; (o as any).__center = true  ; if (o.kind === 'text' && o.role === 'exhibit') (o as any).__color = col === cp.accentSoft ? cp.accent : col }
        hb = Math.max(hb, ty)
      })
      y = hb + 18
    }
    const periods = P.periods ?? [], tasks = d.objects.filter((o) => (o as any).task).sort((a, b) => (a as any).task.row - (b as any).task.row)
    const labW = 230, gx0 = M + labW, gw = W - M - gx0, pcw = gw / Math.max(1, periods.length), headH = 28
    const rowsN = Math.max(1, ...tasks.map((o) => (o as any).task.row)), rowH = Math.min(76, (footTop - 14 - y - headH) / rowsN), taskPt = rowH >= 58 ? 14 : rowH >= 46 ? 12.5 : L.type.bodySmall.pt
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
      { (o as any).__pt = taskPt; const th = height(textOf(o as any), { ...L.type.bodySmall, pt: taskPt }, labW - 26); setText(o, 'bodySmall', M + 20, ry + (rowH - th) / 2 + 1, labW - 26) }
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
  // dark evidence pages are one solid deep field, as the references'; the gradient is kept for openers and lists (rule)
  // an accent rule at the left of each commentary item (Outlook panel): `params.leadRules`
  if (P.leadRules && k === 'columns') for (const o of d.objects) if (o.kind === 'text' && o.role === 'lead' && boxes[o.id]?.h) { const b = boxes[o.id]!; decor.push({ id: `lead-rule-${o.id}`, kind: 'rule', box: { x: b.x - 14, y: b.y + 2, w: 3, h: b.h - 4 }, fill: chartPalette(L).accent }) }
  if ((L as any).dark && k === 'columns' && !background && d.objects.some((o) => o.kind === 'viz' || o.kind === 'map')) background = L.color.paper
  // every content page is numbered at the foot, right, above any panel (rule); the field follows the slide if the order changes
  if (P.page && !['cover', 'divider', 'contents', 'levers', 'agenda', 'statement', 'section', 'agendalist'].includes(c.kind)) {
    const onDarkPanel = decor.some((q) => q.gradient && q.box.x + q.box.w >= W - 1)
    decor.push({ id: 'page-number', kind: 'label', box: { x: W - M - 60, y: H - 32, w: 60, h: 16 }, text: String(P.page), ...((P as any).fixedPage ? {} : { field: 'slidenum' }), pt: 9, color: onDarkPanel || (L as any).dark ? '#FFFFFF' : L.color.ink, align: 'right' })
  }
  return { boxes, sizes, roles, language: L, decor, notes, ...(background ? { background } : {}), zones: { header: { x: 0, y: 0, w: W, h: top0 }, content, footer: { x: M, y: footTop, w: W - 2 * M, h: H - footTop } } }
}
