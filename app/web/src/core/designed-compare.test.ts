// Designed slope, dot, lollipop, range and rating timeline (technique audit 2026-12-01, second batch): drawn in the
// deck identity, values as named marks, labels from the data, verified by integrity in a saved slide.
import { describe, expect, it } from 'vitest'
import fixture from './fixtures/france-project.json'
import { layout, type Mark } from './composite'
import { check, VIZ_SCHEMA, type VizSpec } from './viz'
import { chartPalette, drawsDesigned, vivid, K } from './design/charts'
import { languageOf } from './design/language'
import { Store } from './store'
import { integrity } from './integrity'
import { BUNDLE_SCHEMA, type ElementStyle, type Project } from './types'
import { DESIGN_SCHEMA, type SlideDesign } from './design/spec'

const YEARS = ['2020', '2021', '2022', '2023', '2024', '2025']
const ROWS: Record<string, [string, number[]]> = { FR: ['France', [-9, -6.6, -4.8, -5.5, -5.8, -5.1]], DE: ['Germany', [-4.4, -3.2, -2.1, -2.5, -2.8, -2.9]],
  IT: ['Italy', [-9.4, -8.7, -8.1, -7.2, -3.4, -3.1]], ES: ['Spain', [-10, -6.7, -4.6, -3.5, -3.2, -2.4]], PT: ['Portugal', [-5.8, -2.9, -0.3, 1.2, 0.7, 0.7]] }
/** The France fixture plus test-only balances (invented values) and test rating actions. */
function P(): Project {
  const p = structuredClone(fixture) as unknown as Project
  for (const [geo, [name, vals]] of Object.entries(ROWS)) {
    const id = `ds.${geo.toLowerCase()}.bal`
    p.datasets[id] = { id, title: `${name} · government balance (test)`, entity: name, geo, metric: 'bal', unit: '% of GDP', frequency: 'annual', origin: 'test', verification: 'test', source_url: '', source_note: 'synthetic',
      working: {}, observations: YEARS.map((date, i) => ({ date, value: vals[i]!, status: 'test', evidence_id: `ev.t.${geo}.${date}` })), measure: { kind: 'balance_ratio', of: 'GDP', signed: true, additive_parts_of: null, scale: 'interval' } } as any
    YEARS.forEach((date, i) => { (p.evidence as any)[`ev.t.${geo}.${date}`] = { id: `ev.t.${geo}.${date}`, kind: 'observation', value: vals[i], verification: 'test', statement: `${name} ${date} (test)` } })
  }
  const rating = (id: string, agency: string, date: string, r: string, outlook: string | null, action: string) =>
    ((p.evidence as any)[id] = { id, kind: 'fact', subject: 'France', statement: `${agency} ${action} France at ${r} (test)`, verification: 'verified', rating: { agency, action, rating: r, outlook, date } })
  rating('ev.r.1', 'Agency A (test)', '2023-04-28', 'AA', 'negative', 'affirmed')
  rating('ev.r.2', 'Agency A (test)', '2024-05-31', 'AA-', 'stable', 'downgraded')
  rating('ev.r.3', 'Agency B (test)', '2023-10-20', 'AA (high)', 'stable', 'confirmed')
  rating('ev.r.4', 'Agency B (test)', '2025-03-14', 'AA', 'stable', 'downgraded')
  return p
}
const FIVE = Object.keys(ROWS).map((g) => `ds.${g.toLowerCase()}.bal`)
const S = (family: VizSpec['family'], view: VizSpec['view']): VizSpec => ({ schema: VIZ_SCHEMA, id: 'v1', title: '', family, view, missing: 'gap' })
const st = (x: Partial<ElementStyle> = {}): ElementStyle => ({ render: 'designed', lang: 'atlas', ...x })
const draw = (p: Project, s: VizSpec, style = st()) => layout(p, s, check(p, s), { w: 900, h: 420 }, style)
const named = (m: Mark[], pre: string) => m.filter((x) => x.name.startsWith(pre))
const label = (m: Mark[], name: string) => (m.find((x) => x.name === name) as any)?.text
const L = languageOf('atlas')
const overlaps = (a: Mark, b: Mark) => a.box.x < b.box.x + b.box.w && b.box.x < a.box.x + a.box.w && a.box.y < b.box.y + b.box.h && b.box.y < a.box.y + a.box.h

const CASES: [string, VizSpec, Partial<ElementStyle>][] = [
  ['slope', S('slope', { datasets: FIVE, transform: 'pair', between: ['2020', '2025'] }), { emphasis: 'ds.fr.bal', annotate: 'change' }],
  ['dot', S('dot', { datasets: FIVE, transform: 'rank', at: '2025' }), { emphasis: 'ds.fr.bal', reference: 'ds.de.bal' }],
  ['lollipop', S('lollipop', { datasets: FIVE, transform: 'rank', at: '2025' }), { emphasis: 'ds.it.bal', flags: true }],
  ['range', S('range', { datasets: FIVE, transform: 'range', between: ['2020', '2025'] }), { emphasis: 'ds.fr.bal' }],
  ['ratings', S('rating_timeline', { datasets: [], transform: 'ratings', evidence: ['ev.r.1', 'ev.r.2', 'ev.r.3', 'ev.r.4'] }), {}],
  ['grouped', S('column', { datasets: ['ds.fr.bal', 'ds.de.bal'], transform: 'none', from: '2022' }), { form: 'grouped', annotate: 'change' }],
  ['multiples', S('multiples', { datasets: FIVE, transform: 'none' }), { emphasis: 'ds.fr.bal' }],
]

describe('designed comparison charts', () => {
  it('are drawn by the design engine, with no generic title', () => {
    for (const [name, s, x] of CASES) {
      expect(drawsDesigned(s, st(x)), name).toBe(true)
      expect(draw(P(), s, st(x)).some((m) => m.name === 'frr-title'), name).toBe(false)
    }
  })
  it('slope: the focus line heavy in the vivid accent, peers solid, its change written, labels never overlapping', () => {
    const m = draw(P(), CASES[0]![1], st(CASES[0]![2]))
    const fr = named(m, 'frr-link ').find((x) => x.name === 'frr-link 0') as any, de = named(m, 'frr-link ').find((x) => x.name === 'frr-link 1') as any
    const c = chartPalette(L)
    expect(fr.stroke).toBe(c.accent); expect(de.stroke).toBe(c.peer); expect(fr.width).toBeGreaterThan(de.width)
    expect(label(m, 'frr-label 1 0')).toBe('−5.1  France  +3.9 pp')
    for (const side of ['0', '1']) {
      const ls = named(m, `frr-label ${side} `)
      for (let a = 0; a < ls.length; a++) for (let b = a + 1; b < ls.length; b++) expect(overlaps(ls[a]!, ls[b]!), `${ls[a]!.name} / ${ls[b]!.name}`).toBe(false)
    }
  })
  it('dot: focus row emphasised and a benchmark line at the reference entity', () => {
    const m = draw(P(), CASES[1]![1], st(CASES[1]![2]))
    expect(named(m, 'frr-mark ').length).toBe(5)
    expect(label(m, 'frr-reference label')).toBe('Germany −2.9%')
    expect(m.some((x) => x.name === 'frr-band focus')).toBe(true)
  })
  it('lollipop: stems from zero, flags, negative values labelled to the left', () => {
    const m = draw(P(), CASES[2]![1], st(CASES[2]![2]))
    expect(named(m, 'frr-stem ').length).toBe(5)
    expect(m.some((x) => x.name === 'frr-zero')).toBe(true)
    const neg = named(m, 'frr-label 0 ').find((x) => (x as any).text.startsWith('−')) as any
    expect(neg.align).toBe('r')
  })
  it('range: sorted by the latest value, extremes and latest labelled, a key in words', () => {
    const m = draw(P(), CASES[3]![1], st(CASES[3]![2]))
    expect(named(m, 'frr-mark ').length).toBe(15)
    expect(label(m, 'frr-key band text')).toBe('lowest to highest, 2020–2025')
    const ys = Object.keys(ROWS).map((_, i) => named(m, `frr-cat ${i}`)[0]!.box.y)
    expect(ys[4]).toBeLessThan(ys[0]!) // Portugal (+0.7 latest) above France (−5.1)
  })
  it('rating timeline: one dot per dated action, agencies named at the line ends', () => {
    const m = draw(P(), CASES[4]![1])
    expect(named(m, 'frr-rating ').length).toBe(4)
    expect(label(m, 'frr-series 0')).toBe('Agency A (test)  AA- stable')
    expect(named(m, 'frr-line ').length).toBe(2)
  })
  it('integrity verifies each of them in a saved slide', async () => {
    for (const [name, v, draw] of CASES) {
      const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: P(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
      const d: SlideDesign = { schema: DESIGN_SCHEMA, id: `t-${name}`, objective: 'o', claim: { text: 'Head' }, audience: 'executive', density: 'low', profile: 'institutional', language: 'atlas', rationale: [],
        layout: { family: 'composed', params: {}, composition: { kind: 'columns', params: { columns: [{ span: 12, slots: ['m'] }] } } },
        objects: [{ id: 'h', kind: 'text', role: 'headline', text: { text: 'Head' } }, { id: 'c', kind: 'viz', role: 'primary', slot: 'm', viz: v, ...(draw.emphasis ? { emphasis: draw.emphasis } : {}), draw } as any,
          { id: 's', kind: 'text', role: 'source', text: { text: 'Source: test' } }] as any }
      const r = s.exec({ kind: 'design.apply', design: d }, { actor: 'ai' })
      expect(r.ok, `${name}: ${r.error}`).toBe(true)
      const ig = integrity(s.deck, s.project, s.sidecar)
      expect(ig.ok, `${name}: ${ig.mismatch.join('; ')}`).toBe(true)
      expect(ig.points, name).toBeGreaterThan(3)
    }
  })
})

describe('grouped columns and small multiples', () => {
  it('grouped: one solid column per series and a key; no change pills when the series are two countries, not two periods', () => {
    const m = draw(P(), CASES[5]![1], st(CASES[5]![2]))
    expect(named(m, 'frr-mark ').length).toBe(8)
    expect(named(m, 'frr-key ').length).toBe(2)
    expect(named(m, 'frr-pill ').length).toBe(0) // a gap between countries must not be written as a change
  })
  it('multiples: one panel per series, the focus panel tinted with its line in the accent', () => {
    const m = draw(P(), CASES[6]![1], st(CASES[6]![2]))
    expect(named(m, 'frr-panel ').filter((x) => !x.name.includes('focus')).length).toBe(5)
    expect((m.find((x) => x.name === 'frr-line 0') as any).stroke).toBe(chartPalette(L).accent)
  })
})

describe('the size of a change, without its sign', () => {
  it('writes abs(end − start) as a derived figure bound to both inputs', async () => {
    const { Writer } = await import('./design/insight')
    const p = P(), w = new Writer(p)
    const t = w.text(`cut by ${w.change('ds.pt.bal', '2025', '2020', { abs: true })}`)
    expect(t.text).toBe('cut by 6.5 pp')
    const der = (w as any).derivations.find((d: any) => d.formula === 'abs(end - start)')
    expect(der).toMatchObject({ value: 6.5, unit: 'pp', inputs: { start: 'ev.t.PT.2025', end: 'ev.t.PT.2020' } })
  })
})

describe('calibrated visual weight', () => {
  it('derives a vivid second colour of the same hue, unless the identity names one', async () => {
    expect(vivid('#0D4A64')).toBe('#119AD4') // teal → cyan
    expect(vivid('#0F5C4F')).toBe('#0DA389') // dark green → a calm teal-green, not fluorescent mint
    expect(vivid('#6E1F3B')).toBe('#D67094') // red hues kept calmer
    const { registerIdentity } = await import('./design/language')
    const id = registerIdentity({ id: 'test-two-colours', primary: '#22325C', secondary: '#00A9F4' })
    expect(chartPalette(languageOf(id)).accent).toBe('#00A9F4')
  })
  it('writes names and values at 12 pt, never smaller than 10.5 pt', () => {
    for (const [name, s, x] of CASES) {
      const sizes = draw(P(), s, st(x)).filter((m) => m.kind === 'text').map((m) => (m as any).size as number)
      expect(Math.min(...sizes), name).toBeGreaterThanOrEqual(K.small)
      expect(sizes.filter((z) => z >= K.val).length, name).toBeGreaterThan(3)
    }
  })
})

describe('dark tone (STYLE-SPEC §1.3)', () => {
  it('derives a dark language: deep paper with a gradient backdrop, white text, accent figures, white chart fields', async () => {
    const { darkLanguage, languageOf: lo, deepOf, registerIdentity } = await import('./design/language')
    const id = registerIdentity({ id: 'test-dark', primary: '#0E5468', type: 'serif' })
    const D = lo(darkLanguage(id))
    expect(D.color.paper).toBe(deepOf('#0E5468'))
    expect(D.frame.backdrop?.from).toBe(D.color.paper)
    expect(D.type.headline.color).toBe('#FFFFFF'); expect(D.type.body.color).toBe('#FFFFFF')
    expect(D.type.hero.color).toBe(chartPalette(D).accent)
    expect(chartPalette(D).dark).toBe('#FFFFFF')
    expect(lo(id + '~dark').id).toBe(id + '~dark') // found again by id after a reload
    const m = draw(P(), CASES[1]![1], { render: 'designed', lang: D.id, emphasis: 'ds.fr.bal', reference: 'ds.de.bal' })
    expect((m.find((x) => x.name.startsWith('frr-mark ')) as any).fill).toBe('#FFFFFF')
  })
  it('a dark page is one solid deep field when it shows evidence, a native gradient otherwise; integrity holds', async () => {
    const { resolvePlan } = await import('./design/plans')
    const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: P(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
    const plan: any = { id: 'd1', objective: 'o', claim: 'c', tone: 'dark', composition: { kind: 'columns', params: { columns: [{ span: 8, slots: ['m'] }, { span: 4, slots: ['k'], tint: true }] } },
      objects: [{ id: 'headline', kind: 'text', role: 'headline', text: 'Balances on a dark page' }, { id: 'm', kind: 'viz', role: 'primary', slot: 'm', request: { intent: 'ranking', family: 'bar', at: '2025', datasets: FIVE } },
        { id: 'k', kind: 'text', role: 'lead', slot: 'k', text: { lead: 'Note.', text: 'Words only.' } }, { id: 'source', kind: 'text', role: 'source', text: 'Source: test' }] }
    const c = resolvePlan(s.project, plan)
    expect(c.problems).toEqual([])
    expect(c.design.language).toMatch(/~dark$/)
    const r = s.exec({ kind: 'design.apply', design: c.design }, { actor: 'ai' })
    expect(r.ok, r.error).toBe(true)
    expect(integrity(s.deck, s.project, s.sidecar).ok).toBe(true)
    const last = () => JSON.stringify(s.deck.deck.slides.at(-1))
    // a deck of several plans: each page carries a live slide-number field and integrity holds
    for (const page of [2, 3]) { const q = resolvePlan(s.project, { ...plan, id: `n${page}`, page }); expect(q.problems).toEqual([]); expect(s.exec({ kind: 'design.apply', design: q.design }, { actor: 'ai' }).ok).toBe(true); expect(last()).toMatch(/slidenum/) }
    expect(integrity(s.deck, s.project, s.sidecar).ok).toBe(true)
    expect(last()).not.toMatch(/gradFill/)
    // a big-figure row is two text boxes; the figure and the figure in its sentence both stay bound to evidence
    const d0 = plan.objects.find((o: any) => o.kind === 'viz').request.datasets[0]
    const fg = resolvePlan(s.project, { ...plan, id: 'f1', composition: { kind: 'figures', params: {} }, objects: [plan.objects[0], { id: 'k1', kind: 'kpi', variant: 'stat', value: `{{num ${d0} 2025}}`, label: 'A label', context: `It was {{num ${d0} 2025}} before.` }, plan.objects.at(-1)] })
    expect(fg.problems).toEqual([])
    const applied = s.exec({ kind: 'design.apply', design: fg.design }, { actor: 'ai' }); expect(applied.ok, applied.error).toBe(true)
    const ig = integrity(s.deck, s.project, s.sidecar); expect(ig.ok, JSON.stringify(ig).slice(0, 400)).toBe(true)
    expect(Object.values(s.sidecar.bindings).filter((b: any) => b.kind === 'text' && b.numbers?.length && ['kpi', 'label'].includes(b.role)).length).toBeGreaterThanOrEqual(2)
    const step = (n: number) => ({ id: `t${n}`, kind: 'text', role: 'exhibit', text: 'A question', step: { k: n } })
    const list = resolvePlan(s.project, { ...plan, id: 'd2', composition: { kind: 'levers', params: {} }, objects: [plan.objects[0], step(1), step(2), step(3)] })
    expect(list.problems).toEqual([])
    expect(s.exec({ kind: 'design.apply', design: list.design }, { actor: 'ai' }).ok).toBe(true)
    expect(JSON.stringify(s.deck)).toMatch(/gradFill|"gradient"/)
  })
})
