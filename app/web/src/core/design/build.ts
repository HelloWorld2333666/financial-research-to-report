// Design → editable elements (PD1). A SlideDesign is laid out (layout.ts) and realized as native GenOffice objects:
// text boxes, shapes with text (takeaway band, KPI cards), native or composite charts bound to frr-viz/1 specs, and
// tables bound to datasets. Nothing is rasterized. Applying to a slide that already has a design is a redesign:
// elements are matched by design object id and kept where the user owns them (position, text or chart choice).
import { elementDurableId, materializeSlide, slideDurableId } from '@genoffice/pptx-engine'
import type { Op } from '@genoffice/pptx-ops'
import type { FontMetricsProvider } from '@genoffice/pptx-render'
import { EMU, placeGroup, realizeAt, TABLE_STYLE, tableFill, txn, type Ctx, type Outcome } from '../commands'
import { layout as compositeLayout, type Mark } from '../composite'
import { check } from '../viz'
import { picture } from './assets'
import { findEl, slideIndex } from '../deck'
import { isComposite, realize } from '../viz'
import type { Binding, ElementStyle } from '../types'
import { chartStylePatch, profileColors } from './style'
import { drawsDesigned } from './charts'
import { composeLayout, type ComposedLaid } from './compose'
import { lightAccentOf, runFor, vividAt, type Language } from './language'
import { layoutDesign, type Box, type Laid } from './layout'
import { PROFILES, type DesignProfile } from './profiles'
import { navNumeral, validateDesign, type AppliedDesign, type DesignObject, type DesignText, type SlideDesign } from './spec'

const off = (b: Box) => ({ x: Math.round(b.x * EMU), y: Math.round(b.y * EMU), cx: Math.round(b.w * EMU), cy: Math.round(b.h * EMU) })
const ins = (px: number) => ({ l: px * EMU, t: px * EMU, r: px * EMU, b: px * EMU })

interface ElPlan {
  key: string
  kind: 'text' | 'shape' | 'chart' | 'composite' | 'table' | 'decor' | 'graphic'
  /** graphic: the vector shapes (slide px) that replace the placeholder once it exists */
  marks?: Mark[]; name?: string
  box: Box
  create: Op
  /** the text content, for an in-place text update when the user owns the position */
  paragraphs?: any[]
  bind: (slide: string) => Binding
  fill?: (el: string, index: number) => Op[]
  obj?: DesignObject
}

/** Runs for text with its figures emphasised (bold, in the structure colour). */
function richRuns(t: DesignText, pt: number, color: string, font: string, figColor: string, bold = false) {
  const runs: any[] = [], text = t.text
  let at = 0
  for (const r of t.numbers ?? []) {
    const i = text.indexOf(r.text, at)
    if (i < 0) continue
    if (i > at) runs.push({ text: text.slice(at, i), fontSize: pt, color, bold, fontFamily: font })
    runs.push({ text: r.text, fontSize: pt, color: figColor, bold: true, fontFamily: font })
    at = i + r.text.length
  }
  if (at < text.length) runs.push({ text: text.slice(at), fontSize: pt, color, bold, fontFamily: font })
  return runs
}

/** The editable elements for a laid-out design. */
function planElements(ctx: Ctx, d: SlideDesign, pr: DesignProfile, L: Laid): ElPlan[] {
  const c = pr.color, f = pr.font, out: ElPlan[] = []
  const para = (runs: any[], extra: Record<string, unknown> = {}) => ({ runs, ...extra })
  const plain = (text: string, pt: number, color: string, bold = false) => [{ text, fontSize: pt, color, bold, fontFamily: f }]
  const textBind = (role: string, ts: DesignText[]) => (slide: string): Binding => {
    const numbers = ts.flatMap((t) => t.numbers ?? [])
    return { kind: 'text', slide, role, ...(numbers.length ? { numbers: structuredClone(numbers) } : {}) }
  }
  // decoration first (painted underneath): header rule, takeaway line
  for (const x of L.decor) if (x.kind === 'rule') out.push({ key: `decor:${x.id}`, kind: 'decor', box: x.box,
    create: { op: 'addElement', kind: 'rect', offset: off(x.box), fill: x.id === 'rule' ? c.structure : c.accent }, bind: (slide) => ({ kind: 'decor', slide }) })
  for (const o of d.objects) {
    const b = L.boxes[o.id], pt = L.sizes[o.id]
    if (!b) continue
    if (o.kind === 'text') {
      const role = o.role, items = o.items?.length ? o.items : [o.text]
      let paragraphs: any[]
      if (role === 'observations' || role === 'narrative') paragraphs = items.map((t, i) => para([{ text: '•  ', fontSize: pt!, color: c.accent, bold: true, fontFamily: f }, ...richRuns(t, pt!, c.ink, f, c.structure)], i < items.length - 1 ? { spaceAfterPt: 6 } : {}))
      else if (role === 'kicker') paragraphs = [para(plain(pr.treatment.kickerUpper ? o.text.text.toUpperCase() : o.text.text, pt!, c.accent, true))]
      else if (role === 'title') paragraphs = [para(richRuns(o.text, pt!, c.structure, f, c.structure, true))]
      else if (role === 'subtitle' || role === 'source') paragraphs = [para(plain(o.text.text, pt!, c.muted))]
      else if (role === 'caption') paragraphs = [para(plain(o.text.text, pt!, c.structure, true))]
      else paragraphs = [para(richRuns(o.text, pt!, c.structure, f, c.structure, d.layout.family === 'executive_insight'))] // takeaway
      const band = role === 'takeaway' && pr.treatment.takeaway === 'band'
      out.push({ key: o.id, kind: band ? 'shape' : 'text', box: b, obj: o, paragraphs,
        create: band
          ? { op: 'addElement', kind: 'rect', offset: off(b), fill: c.surface, paragraphs, bodyPr: { wrap: 'square', insetsEmu: ins(12), anchor: 'ctr' } }
          : { op: 'addElement', kind: 'textbox', offset: off(b), paragraphs, bodyPr: { wrap: 'square', insetsEmu: ins(0), anchor: 't' } },
        bind: textBind(role, items) })
    } else if (o.kind === 'kpi') {
      const lp = pr.type.kpiLabel
      const paragraphs = [para(richRuns(o.value, pt!, c.structure, f, c.structure, true), { spaceAfterPt: 2 }), para(plain(o.label, lp, c.muted)),
        ...(o.context ? [para(richRuns(o.context, lp, c.ink, f, c.ink), { spaceBeforePt: 4 })] : [])]
      const card = pr.treatment.kpiCard === 'fill' ? { fill: c.surface } : { stroke: { color: c.rule, widthEmu: 12700 } }
      out.push({ key: o.id, kind: 'shape', box: b, obj: o, paragraphs,
        create: { op: 'addElement', kind: 'rect', offset: off(b), ...card, paragraphs, bodyPr: { wrap: 'square', insetsEmu: ins(14), anchor: 't' } },
        bind: textBind('kpi', [o.value, ...(o.context ? [o.context] : [])]) })
    } else if (o.kind === 'viz') {
      const spec = o.viz, native = !isComposite(spec.family)
      const style: ElementStyle = { gridlines: true, gapWidthPct: 70, ...(native ? { colors: profileColors(ctx.project, spec, realize(ctx.project, spec), pr) } : {}), ...(o.emphasis ? { emphasis: o.emphasis, peer: c.peer } : {}) }
      if (isComposite(spec.family) || drawsDesigned(spec, style)) out.push({ key: o.id, kind: 'composite', box: b, obj: o, create: { op: 'addElement', kind: 'rect', offset: off(b) }, bind: (slide) => ({ kind: 'viz', slide, spec, style }) })
      else {
        const r = realize(ctx.project, spec)
        out.push({ key: o.id, kind: 'chart', box: b, obj: o, bind: (slide) => ({ kind: 'viz', slide, spec, style }),
          create: { op: 'addChart', kind: r.kind, ...(r.barDir === 'bar' ? { barDir: 'bar' } : {}), offset: off(b), title: r.title, categories: r.categories, series: r.series, colorScheme: r.colorScheme },
          fill: (el, i) => [{ op: 'setChart', target: { slide: i, el }, patch: chartStylePatch(ctx.project, r, style) }] })
      }
    } else if (o.kind === 'table') {
      const t = structuredClone(o.table), style: ElementStyle = { pt: pr.type.label }
      out.push({ key: o.id, kind: 'table', box: b, obj: o, bind: (slide) => ({ kind: 'table', slide, table: t, style }),
        create: { op: 'addTable', rows: t.datasets.length + 1, cols: t.dates.length + 1, offset: off(b) },
        fill: (el, i) => [{ op: 'setTableStyle', target: { slide: i, el }, ...TABLE_STYLE }, ...tableFill(ctx, el, i, t, pr.type.label)] })
    }
  }
  return out
}

/** PD2: elements for a composed design, every role set in the visual language's typography. */
function planComposed(ctx: Ctx, d: SlideDesign, L: ComposedLaid): ElPlan[] {
  const V = L.language, c = V.color, out: ElPlan[] = []
  const textBind = (role: string, ts: DesignText[]) => (slide: string): Binding => {
    const numbers = ts.flatMap((t) => t.numbers ?? [])
    return { kind: 'text', slide, role, ...(numbers.length ? { numbers: structuredClone(numbers) } : {}) }
  }
  const tr = (role: keyof Language['type']) => V.type[role]
  const runs = (t: DesignText, role: keyof Language['type'], o: { color?: string; figColor?: string; figBold?: boolean } = {}) => {
    const r = tr(role), base = runFor(V, role, '', { color: o.color })
    const figure = { ...base, color: o.figColor ?? o.color ?? r.color, bold: o.figBold ?? true }
    return richRuns(t, base.fontSize, base.color, base.fontFamily, figure.color, base.bold).map((x: any) => ({ ...x, ...(base.letterSpacing ? { letterSpacing: base.letterSpacing } : {}), ...(x.color === figure.color && t.numbers?.some((n) => n.text === x.text) ? { bold: figure.bold } : {}), ...(r.caps ? { text: x.text.toUpperCase() } : {}) }))
  }
  const para = (rs: any[], role: keyof Language['type'], extra: Record<string, unknown> = {}) => ({ runs: rs, ...(tr(role).lineSpacing ? { lineSpacingPct: tr(role).lineSpacing } : {}), ...extra })
  const box = (b: Box) => off(b)
  // rules and hairlines first (painted beneath), then shapes, charts, text
  // decoration (never data-bearing): every kind becomes a native, editable element bound as 'decor'
  const stroke = (color: string, pt = 0.75) => ({ color, widthEmu: Math.round(pt * 12700) })
  const decorOp = (x: Laid['decor'][number]): any => {
    const at = box(x.box)
    switch (x.kind) {
      case 'badge': // a numbered or marker circle: filled, or outlined when it has a stroke
        return { op: 'addElement', kind: 'ellipse', offset: at, fill: x.stroke ? c.paper : (x.fill ?? c.navy), ...(x.stroke ? { stroke: stroke(x.stroke, 1.25) } : {}),
          paragraphs: [{ runs: [{ text: x.text ?? '', fontSize: x.pt ?? 10.5, bold: true, color: x.color ?? (x.stroke ? x.stroke : c.onDark), fontFamily: V.fonts.text }], align: 'center' }], bodyPr: { wrap: 'square', insetsEmu: ins(0), anchor: 'ctr' } }
      case 'card': // a bordered box behind a diagram node or module; a rounded pill for a tier chip
        return { op: 'addElement', kind: x.round ? 'roundRect' : 'rect', offset: at, fill: x.fill ?? c.paper, ...(x.stroke ? { stroke: stroke(x.stroke, 1) } : {}) }
      case 'graphic': // a placeholder, replaced by the group of vector shapes once created (applyDesign)
        return { op: 'addElement', kind: 'rect', offset: at, fill: 'none' }
      case 'arrow': return { op: 'addElement', kind: 'lineArrow', offset: at, stroke: stroke(x.color ?? c.gold, 1.25) }
      case 'line': return { op: 'addElement', kind: 'line', offset: at, stroke: stroke(x.color ?? c.gold, 1.25) }
      case 'head': return { op: 'addElement', kind: 'triangle', offset: at, fill: x.color ?? c.gold } // an upward arrowhead
      case 'label': // an edge or section label: words only (validated), not bound to evidence
        return { op: 'addElement', kind: 'textbox', offset: at, paragraphs: [{ runs: [{ text: x.text ?? '', ...(x.field ? { field: x.field } : {}), fontSize: x.pt ?? 10, bold: !!x.bold, color: x.color ?? c.muted, fontFamily: x.font ?? V.fonts.text }], align: x.align ?? 'center' }], bodyPr: { wrap: 'square', insetsEmu: ins(0), anchor: 't' } }
      case 'asset': // a decorative picture (self-authored motif or a licensed asset); provenance in descr
        return { op: 'addPicture', offset: at, bytes: x.dataUrl, ext: /^data:image\/jpe?g/.test(x.dataUrl ?? '') ? 'jpg' : 'png', name: `decor ${x.id}`, ...(x.descr ? { descr: x.descr } : {}) }
      default:
        return { op: 'addElement', kind: 'rect', offset: box({ ...x.box, h: Math.max(x.box.h, 0.75) }), fill: x.fill ?? c.hair }
    }
  }
  for (const x of L.decor) out.push({ key: `decor:${x.id}`, kind: x.kind === 'graphic' ? 'graphic' : 'decor', box: x.box, create: decorOp(x), bind: (slide) => ({ kind: 'decor', slide }),
    ...(x.kind === 'graphic' ? { marks: x.marks, name: x.name ?? `frr-graphic ${x.id}` } : {}),
    ...(x.gradient ? { fill: (el: string, i: number) => [{ op: 'setFill', target: { slide: i, el }, fill: { stops: [{ pos: 0, color: x.gradient!.from }, { pos: 1, color: x.gradient!.to }], angle: x.gradient!.angle * 60000 } }] as any } : {}) })
  for (const o of d.objects) if (o.kind === 'shape' && L.boxes[o.id] && !['asset', 'pattern'].includes((o as any).role)) {
    const fill = o.role === 'panel' ? c.navyDeep : o.role === 'masthead' ? c.navy : c.gold
    out.push({ key: o.id, kind: 'decor', box: L.boxes[o.id]!, obj: o, create: { op: 'addElement', kind: 'rect', offset: box(L.boxes[o.id]!), fill }, bind: (slide) => ({ kind: 'decor', slide }) })
  }
  for (const o of d.objects) {
    const b = L.boxes[o.id]
    if (!b || o.kind === 'shape' || (o as any).__inlined) continue // a unit folded into its exhibit title has no element
    if (o.kind === 'viz') {
      const spec = o.viz, style: ElementStyle = { render: 'designed', lang: V.id, ...(o.emphasis ? { emphasis: o.emphasis } : {}),
        // a chart in a figure band is a sparkline unless the plan says otherwise
        ...(d.layout.composition?.kind === 'bands' && o.role === 'secondary' && !o.draw ? { mini: true } : {}),
        // a plan's clustered columns are designed grouped columns (calibrated, u04) unless the plan says otherwise
        ...(spec.family === 'column' && !spec.subtype ? { form: 'grouped' as const } : {}), ...structuredClone(o.draw ?? {}) }
      const shapes = isComposite(spec.family) || drawsDesigned(spec, style)
      if (shapes) out.push({ key: o.id, kind: 'composite', box: b, obj: o, create: { op: 'addElement', kind: 'rect', offset: box(b) }, bind: (slide) => ({ kind: 'viz', slide, spec, style }) })
      else {
        const r = realize(ctx.project, spec), st: ElementStyle = { gridlines: true, gapWidthPct: 70, colors: r.colorScheme, ...(o.emphasis ? { emphasis: o.emphasis, peer: c.peer } : {}) }
        out.push({ key: o.id, kind: 'chart', box: b, obj: o, bind: (slide) => ({ kind: 'viz', slide, spec, style: st }),
          create: { op: 'addChart', kind: r.kind, ...(r.barDir === 'bar' ? { barDir: 'bar' } : {}), offset: box(b), title: '', // composed slides title their exhibits in text (exhibit/unit); the chart repeats nothing
           categories: r.categories, series: r.series, colorScheme: r.colorScheme },
          fill: (el, i) => [{ op: 'setChart', target: { slide: i, el }, patch: chartStylePatch(ctx.project, r, st) }] })
      }
      continue
    }
    if (o.kind === 'kpi') {
      const role = (L.roles[o.id] ?? 'heroSmall') as keyof Language['type'], dark = o.tone === 'onDark'
      const rw = (o as any).__row as { figPt: number; fw: number; color: string } | undefined
      if (rw) { // a big figure with its sentence beside it: one bound text box, the words reached by a tab stop's worth of indent
        const fig = runs(o.value, 'hero', { color: rw.color, figColor: rw.color, figBold: true }).map((x: any) => ({ ...x, fontSize: rw.figPt }))
        out.push({ key: o.id, kind: 'text', box: { ...b, w: rw.fw }, obj: o, paragraphs: [para(fig, 'hero')], create: { op: 'addElement', kind: 'textbox', offset: box({ ...b, w: rw.fw }), paragraphs: [para(fig, 'hero')], bodyPr: { wrap: 'square', insetsEmu: ins(0), anchor: 'ctr' } }, bind: textBind('kpi', [o.value]) })
        const words = [para([{ ...runFor(V, 'lead', o.label, { color: rw.color }), bold: true }], 'lead'), ...(o.context ? [para(runs(o.context, 'lead', { color: rw.color, figColor: rw.color }), 'lead')] : [])], wb = { ...b, x: b.x + rw.fw + 14, w: b.w - rw.fw - 14 }
        out.push({ key: `${o.id}:words`, kind: 'text', box: wb, obj: o, paragraphs: words, create: { op: 'addElement', kind: 'textbox', offset: box(wb), paragraphs: words, bodyPr: { wrap: 'square', insetsEmu: ins(0), anchor: 'ctr' } }, bind: textBind('label', o.context ? [o.context] : []) })
        continue
      }
      const paragraphs = [para(runs(o.value, role, { color: dark ? c.onDark : undefined, figColor: dark ? lightAccentOf((V as any).primary ?? c.navy) : tr(role).color, figBold: !!tr(role).bold }), role), // calibrated: big figures in the bold serif
        para([runFor(V, (o as any).__cap ?? 'caption', o.label, { color: (o as any).__cap ? c.onDark : dark ? c.onDarkMuted : undefined })], (o as any).__cap ?? 'caption', { spaceBeforePt: (o as any).__cap ? 6 : 2 }),
        ...(o.context ? [para(runs(o.context, 'bodySmall', { color: dark ? c.onDark : c.muted, figColor: dark ? '#FFFFFF' : c.gold }), 'bodySmall', { spaceBeforePt: 4 })] : [])]
      if (o.variant === 'circle') for (const q of paragraphs) (q as any).align = 'center' // a circled total is centred in its ring
      out.push({ key: o.id, kind: 'text', box: b, obj: o, paragraphs,
        create: { op: 'addElement', kind: 'textbox', offset: box(b), paragraphs, bodyPr: { wrap: 'square', insetsEmu: ins(0), anchor: 't' } },
        bind: textBind('kpi', [o.value, ...(o.context ? [o.context] : [])]) })
      continue
    }
    if (o.kind !== 'text') continue
    const role = (L.roles[o.id] ?? 'body') as keyof Language['type'], dark = o.tone === 'onDark', items = o.items?.length ? o.items : [o.text]
    const chip = (o as any).cell?.chip as number | undefined
    const chipText = (o as any).__chipText as string | undefined
    const color = chipText ? chipText : chip && chip <= 3 ? c.onDark : o.accent === 'gold' ? c.gold : o.accent === 'focus' ? c.navy : o.accent === 'ink' ? c.ink : o.accent === 'muted' ? (dark ? c.onDarkMuted : c.muted) : dark ? (role === 'label' ? c.goldSoft : c.onDark) : undefined
    const multi = o.role === 'note' || o.role === 'body' || o.role === 'narrative' || o.role === 'observations'
    // a bold lead-in ("France rose.") opens the paragraph in the text colour; figures stay emphasised in the primary colour
    const leadRun = (t: DesignText) => (t.lead ? [{ ...runFor(V, role, t.lead + ' ', { color: chipText ?? (dark || (chip && chip <= 3) ? c.onDark : c.ink) }), bold: true }] : [])
    // calibrated: figures bold in the text's own colour, as in the references (a focus accent keeps the structure colour)
    const paragraphs = items.map((t, i) => para([...leadRun(t), ...runs(t, role, { color, figColor: chipText ?? (dark ? c.onDark : o.accent === 'focus' ? c.navy : (tr(role).color ?? c.ink)) })], role, multi && i < items.length - 1 ? { spaceAfterPt: 7 } : {}))
    // a part card: its name on a line of its own, then the sentence
    if (typeof (o as any).card === 'number' && items[0]?.lead) paragraphs.splice(0, paragraphs.length, para([{ ...runFor(V, 'exhibit', items[0].lead, { color: dark ? c.onDark : c.ink }), bold: true }], 'lead'), para(runs({ ...items[0], lead: undefined } as DesignText, role, { color, figColor: dark ? c.onDark : c.ink }), role, { spaceBeforePt: 2 }))
    if ((o as any).__pt) for (const q of paragraphs) for (const r of (q as any).runs) r.fontSize = (o as any).__pt
    if ((o as any).__color) for (const q of paragraphs) for (const r of (q as any).runs) r.color = (o as any).__color
    if ((o as any).__right) for (const q of paragraphs) (q as any).align = 'right'
    if ((o as any).__center) for (const q of paragraphs) (q as any).align = 'center' // a hub centre or a roadmap phase is centred
    // an exhibit title with its unit folded in: ", unit" in the unit's regular style on the same line
    if ((o as any).__unit) (paragraphs[0] as any).runs.push(runFor(V, 'unit', `, ${(o as any).__unit}`, { bold: false, color: tr('exhibit').color }))
    out.push({ key: o.id, kind: 'text', box: b, obj: o, paragraphs,
      ...(typeof (o as any).__rot === 'number' ? { fill: (el: string, i: number) => [{ op: 'setTransform', target: { slide: i, el }, box: box(b), rotDeg: (o as any).__rot }] as any } : {}),
      create: { op: 'addElement', kind: 'textbox', offset: box(b), paragraphs, bodyPr: { wrap: 'square', insetsEmu: ins(0), anchor: typeof (o as any).__rot === 'number' ? 'ctr' : 't' } },
      bind: textBind(navNumeral(d, o) ? 'nav' : o.role === 'headline' ? 'title' : o.role === 'standfirst' ? 'subtitle' : o.role, items) })
  }
  return out
}

/** Elements of a slide composed before PD1, matched to design object ids by what they are bound to. */
function adoptLegacy(ctx: Ctx, slide: string): Record<string, string> {
  const out: Record<string, string> = {}, n: Record<string, number> = {}
  for (const [id, b] of Object.entries(ctx.sidecar.bindings)) {
    if (b.slide !== slide || !findEl(ctx.deck, id)) continue
    const k = b.kind === 'text' ? ({ body: 'observations', label: 'caption1' } as Record<string, string>)[b.role] ?? b.role
      : b.kind === 'viz' ? 'primary' : b.kind === 'table' ? 'secondary' : b.kind === 'decor' ? 'decor:rule' : null
    if (!k) continue
    n[k] = (n[k] ?? 0) + 1
    out[n[k]! > 1 ? `${k}${n[k]}` : k] = id
  }
  return out
}

export interface DesignApplyOptions { metrics: FontMetricsProvider }
let METRICS: FontMetricsProvider | null = null
/** The font metrics layout measures with (the store sets its own, the same the canvas draws with). */
export const setDesignMetrics = (m: FontMetricsProvider) => { METRICS = m }

/**
 * Apply a design: to a new slide (no `slide`), or as a redesign of `slide`. One command, so one undo step.
 * The summary is the diff: what moved, was rewritten, added, removed, or kept because the user owns it.
 */
export function applyDesign(ctx: Ctx, design: SlideDesign, slide?: string): Outcome {
  const problems = validateDesign(ctx.project, design)
  if (problems.length) throw new Error('design not valid: ' + problems.join('; '))
  const pr = PROFILES[design.profile]!
  const metrics = METRICS ?? (() => { throw new Error('design metrics not set') })()
  const composed = design.layout.family === 'composed'
  const L: Laid = composed ? composeLayout(design, metrics) : layoutDesign(design, pr, metrics)
  for (const x of design.derivations ?? []) if (!ctx.project.derivations?.[x.id]) (ctx.project.derivations ??= {})[x.id] = structuredClone(x)
  let si: number
  if (slide) { si = slideIndex(ctx.deck, slide); if (si < 0) throw new Error('that slide is no longer in the deck') }
  else {
    si = ctx.deck.deck.slides.findIndex((s: any) => s.elements.length === 0)
    if (si < 0) { txn(ctx, [{ op: 'addBlankSlide', target: { slide: ctx.deck.deck.slides.length - 1 } }]); si = ctx.deck.deck.slides.length - 1 }
  }
  const sId = slideDurableId(ctx.deck.deck.slides[si]!)
  const prev = (ctx.sidecar.designs ??= {})[sId]
  const elements: Record<string, string> = prev ? { ...prev.elements } : slide ? adoptLegacy(ctx, sId) : {}
  const owned = (ctx.sidecar.owned ??= {})
  const plans = composed ? planComposed(ctx, design, L as ComposedLaid) : planElements(ctx, design, pr, L)
  const diff: string[] = [], keep: Record<string, string> = {}, redrawn = new Set<string>()
  const live = (id?: string) => (id ? findEl(ctx.deck, id) : null)
  const bd = composed && !(L as ComposedLaid).background ? (L as ComposedLaid).language.frame.backdrop : undefined
  txn(ctx, [bd ? { op: 'setBackground', target: { slide: si }, kind: 'gradient', from: bd.from, to: bd.to, angleDeg: bd.angleDeg }
    : { op: 'setBackground', target: { slide: si }, kind: 'solid', color: composed ? ((L as ComposedLaid).background ?? (L as ComposedLaid).language.color.paper) : pr.color.background }])
  // 1. existing elements: keep what the user owns, update in place what is compatible, remove the rest
  const toCreate: ElPlan[] = []
  for (const p of plans) {
    const id = elements[p.key], f = live(id), mine = (id && owned[id]) || {}
    if (!f || !id) { toCreate.push(p); continue }
    const isData = p.kind === 'chart' || p.kind === 'composite' || p.kind === 'table'
    const bound = ctx.sidecar.bindings[id]
    if (isData && bound && (bound.kind === 'viz' || bound.kind === 'table')) {
      // charts and tables keep their element (and so their provenance, and any chart choice the user made)
      if (bound.kind === 'viz' && p.obj?.kind === 'viz') {
        const userChart = !!mine.content
        if (!userChart) bound.spec = structuredClone(p.obj.viz)
        ;(bound as any).style = (p.bind(sId) as any).style
        if (!mine.box) txn(ctx, [{ op: 'setTransform', target: { slide: si, el: f.el.id }, box: off(p.box) }])
        const g = findEl(ctx.deck, id)!
        realizeAt(ctx, g, bound.spec, !mine.box && (isComposite(bound.spec.family) || drawsDesigned(bound.spec, (bound as any).style)) ? { w: Math.round(p.box.w), h: Math.round(p.box.h) } : undefined)
        diff.push(`${p.key}: ${userChart ? 'your chart choice kept' : 'chart redrawn'}${mine.box ? ', your position kept' : ''}`)
        keep[p.key] = id; continue
      }
      if (bound.kind === 'table' && p.obj?.kind === 'table' && JSON.stringify(bound.table) === JSON.stringify(p.obj.table)) {
        ;(bound as any).style = (p.bind(sId) as any).style
        if (!mine.box) txn(ctx, [{ op: 'setTransform', target: { slide: si, el: f.el.id }, box: off(p.box) }])
        const g = findEl(ctx.deck, id)!; txn(ctx, tableFill(ctx, g.el.id, g.index, bound.table, (bound as any).style?.pt))
        diff.push(`${p.key}: table restyled${mine.box ? ', your position kept' : ''}`); keep[p.key] = id; continue
      }
      if (mine.content || mine.box) { diff.push(`${p.key}: kept as you set it`); keep[p.key] = id; continue }
      txn(ctx, [{ op: 'deleteElement', target: { slide: si, el: f.el.id } }]); delete ctx.sidecar.bindings[id]; toCreate.push(p); redrawn.add(p.key); continue
    }
    if (mine.text && mine.box) { diff.push(`${p.key}: kept as you set it`); keep[p.key] = id; continue }
    // a shape's fill and outline follow the design unless the user restyled it (style ownership is not tracked yet)
    const restyle = (el: string): Op[] => p.kind !== 'shape' ? [] : [{ op: 'setFill', target: { slide: si, el }, fill: (p.create as any).fill ?? 'none' }, { op: 'setStroke', target: { slide: si, el }, stroke: (p.create as any).stroke ?? null }]
    if (mine.text) { // the user's wording stays; the element moves to its new place
      txn(ctx, [{ op: 'setTransform', target: { slide: si, el: f.el.id }, box: off(p.box) }, ...restyle(f.el.id)]); diff.push(`${p.key}: your text kept, moved`); keep[p.key] = id; continue
    }
    if (mine.box && p.paragraphs) { // the user's position stays; the text and style follow the design
      txn(ctx, [{ op: 'setText', target: { slide: si, el: f.el.id }, paragraphs: p.paragraphs }, ...restyle(f.el.id)])
      const nb = p.bind(sId) as any, ob = ctx.sidecar.bindings[id] as any
      if (ob?.kind === 'text') { if (nb.numbers) ob.numbers = nb.numbers; else delete ob.numbers }
      diff.push(`${p.key}: rewritten, your position kept`); keep[p.key] = id; continue
    }
    txn(ctx, [{ op: 'deleteElement', target: { slide: si, el: f.el.id } }]); delete ctx.sidecar.bindings[id]; toCreate.push(p); redrawn.add(p.key)
  }
  for (const [key, id] of Object.entries(elements)) {
    if (keep[key] || plans.some((p) => p.key === key && toCreate.includes(p))) continue
    const f = live(id); if (!f) continue
    if (owned[id]) { diff.push(`${key}: not in the new design, kept because you edited it`); keep[key] = id; continue }
    txn(ctx, [{ op: 'deleteElement', target: { slide: si, el: f.el.id } }]); delete ctx.sidecar.bindings[id]
    if (!key.startsWith('decor:')) diff.push(`${key}: removed`)
  }
  // 2. new elements, then bindings, fills and composite drawings
  if (toCreate.length) {
    txn(ctx, toCreate.map((p) => ({ ...p.create, target: { slide: si } })))
    materializeSlide(ctx.deck, si)
    const added = (ctx.deck.deck.slides[si] as any).elements.slice(-toCreate.length), fills: Op[] = [], composites: [string, ElPlan][] = [], graphics: [string, ElPlan][] = []
    added.forEach((el: any, i: number) => {
      const p = toCreate[i]!, id = elementDurableId(el)!
      keep[p.key] = id; ctx.sidecar.bindings[id] = p.bind(sId)
      if (p.fill) fills.push(...p.fill(el.id, si))
      if (p.kind === 'composite') composites.push([id, p])
      if (p.kind === 'graphic') graphics.push([id, p])
      if ((prev || slide) && !p.key.startsWith('decor:')) diff.push(`${p.key}: ${redrawn.has(p.key) ? 'redrawn' : 'added'}`)
    })
    txn(ctx, fills); materializeSlide(ctx.deck, si)
    for (const [id, p] of composites) { const b = ctx.sidecar.bindings[id] as any; realizeAt(ctx, findEl(ctx.deck, id)!, b.spec, { w: Math.round(p.box.w), h: Math.round(p.box.h) }) }
    // maps and icons: the placeholder becomes a group of editable vector shapes
    for (const [id, p] of graphics) placeGroup(ctx, findEl(ctx.deck, id)!, p.marks ?? [], p.name ?? 'frr-graphic')
    // flags beside entity names in designed tables: pictures over the slots the table leaves for them (decoration)
    const flagOps: any[] = [], flagKeys: string[] = []
    for (const [, p] of composites) {
      if (p.obj?.kind !== 'viz' || !p.obj.draw?.flags) continue
      const bnd = p.bind(sId) as any, size = { w: Math.round(p.box.w), h: Math.round(p.box.h) }
      for (const mk of compositeLayout(ctx.project, bnd.spec, check(ctx.project, bnd.spec), size, bnd.style).filter((x) => x.name.startsWith('frr-flagslot '))) {
        const geo = mk.name.slice(13).toLowerCase(), r = picture(`flag:${geo}`, mk.box.w, mk.box.h, { fit: 'contain' })
        if (!r) continue
        flagOps.push({ op: 'addPicture', target: { slide: si }, offset: off({ x: p.box.x + mk.box.x, y: p.box.y + mk.box.y + (mk.box.h - r.h) / 2, w: r.w, h: r.h }), bytes: r.dataUrl, ext: 'png', name: `decor flag ${geo}`, descr: r.descr })
        flagKeys.push(`decor:flag-${p.key}-${geo}`)
      }
    }
    if (flagOps.length) {
      txn(ctx, flagOps); materializeSlide(ctx.deck, si)
      const els = (ctx.deck.deck.slides[si] as any).elements.slice(-flagOps.length)
      els.forEach((el: any, i: number) => { const id = elementDurableId(el)!; keep[flagKeys[i]!] = id; ctx.sidecar.bindings[id] = { kind: 'decor', slide: sId } })
    }
  }
  materializeSlide(ctx.deck, si)
  ctx.sidecar.designs[sId] = { design: structuredClone(design), elements: keep } satisfies AppliedDesign
  const what = `${design.layout.family.replace('_', ' ')} layout`
  return { summary: prev || slide ? `Redesign slide as ${what}${diff.length ? ': ' + diff.join('; ') : ''}` : `Add slide “${design.objective}” (${what})`, slides: [sId], created: Object.values(keep) }
}
