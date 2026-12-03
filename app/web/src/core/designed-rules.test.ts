// The general rules (ST-style, Required on every chart) hold for every designed chart, not page by page.
import { describe, expect, it } from 'vitest'
import { designedLayout } from './design/charts'
import { assess, VIZ_SCHEMA, type VizSpec } from './viz'

const B = [['le1', 0, '1 year or less'], ['1_5', 1, '1 to 5 years'], ['gt30', 2, 'over 30 years']] as const
const p: any = { datasets: {}, evidence: {}, derivations: {} }
for (const [g, e, vals] of [['FR', 'France', [19, 41, 3]], ['IT', 'Italy', [26, 44, 3]], ['ES', 'Spain', [14, 35, 3]], ['DE', 'Germany', [11, 21, 9]]] as const)
  B.forEach(([k, order, label], i) => { const id = `ds.${g}.${k}`; p.datasets[id] = { id, title: `${e} · ${label}`, entity: e, geo: g, metric: k, unit: '% of GDP', frequency: 'annual', working: {}, observations: ['2019', '2021', '2023', '2025'].map((date, y) => ({ date, value: vals[i]! + y, status: 't', evidence_id: `${id}.${date}` })), measure: { kind: 'debt_by_maturity', of: 'GDP', signed: false, additive_parts_of: `${g}.debt`, scale: 'interval', bucket: { order, label } } } })
const ents = ['FR', 'IT', 'ES', 'DE'].map((g) => `ds.${g}.le1`), fr = B.map(([k]) => `ds.FR.${k}`), grid = Object.keys(p.datasets)
const S = (family: any, view: any, subtype?: any): VizSpec => ({ schema: VIZ_SCHEMA, id: 'viz_x', title: 't', family, ...(subtype ? { subtype } : {}), view, missing: 'gap' } as VizSpec)
const at = { datasets: ents, transform: 'at', at: '2025' }, pair = { datasets: ents, transform: 'pair', between: ['2019', '2025'] }, time = { datasets: fr, transform: 'none' }
const CASES: [string, VizSpec, any][] = [
  ['bar', S('bar', at), {}], ['bar, no focus', S('bar', at), { emphasis: undefined }], ['rings', S('bar', at), { form: 'rings' }], ['squares', S('bar', at), { form: 'squares' }],
  ['dot', S('dot', at), {}], ['lollipop', S('lollipop', at), {}], ['line', S('line', { datasets: ents, transform: 'none' }), {}],
  ['dumbbell', S('dumbbell', pair), {}], ['delta', S('dumbbell', pair), { form: 'delta' }], ['pairs', S('dumbbell', pair), { form: 'pairs' }], ['nested', S('dumbbell', pair), { form: 'nested' }], ['barTable', S('dumbbell', pair), { form: 'barTable' }], ['benchList', S('dumbbell', pair), { form: 'benchList' }], ['slope', S('slope', pair), {}],
  ['stacked', S('column', time, 'stacked'), {}], ['percent', S('column', time, 'percent'), {}], ['area', S('column', time, 'percent'), { form: 'area' }], ['grouped', S('column', { datasets: ents, transform: 'none' }), { form: 'grouped' }],
  ['panels', S('column', { datasets: grid, transform: 'buckets', at: '2025' }), { form: 'panels' }], ['percent bars', S('bar', { datasets: grid, transform: 'buckets', at: '2025' }, 'percent'), {}], ['gauge', S('bar', { datasets: grid, transform: 'buckets', at: '2025' }, 'percent'), { form: 'gauge' }],
  ['doughnut', S('doughnut', { datasets: fr, transform: 'buckets', at: '2025' }), {}], ['treemap', S('doughnut', { datasets: fr, transform: 'buckets', at: '2025' }), { form: 'treemap' }], ['opened', S('doughnut', { datasets: fr, transform: 'buckets', at: '2025' }), { form: 'opened' }],
  ['waterfall', S('waterfall', { datasets: ['ds.FR.le1'], transform: 'bridge' }), {}], ['multiples', S('multiples', { datasets: ents, transform: 'none' }), {}], ['range', S('range', { datasets: ents, transform: 'range' }), {}],
]
describe('every chart explains its colours', () => {
  for (const [name, s, st] of CASES) it(name, () => {
    const a = assess(p, s)
    expect(a.invalid, JSON.stringify(a.invalid)).toBeNull()
    const m = designedLayout(p, s, a.pr!, { w: 640, h: 400 }, { render: 'designed', emphasis: 'ds.FR.le1', ...st } as any)!
    const cols = new Set(m.filter((x) => x.name.startsWith('frr-mark')).map((x: any) => [x.fill, x.stroke].find((v) => v && v !== 'none')?.toUpperCase()).filter(Boolean))
    if (cols.size < 2) return
    const keys = new Set(m.filter((x) => x.name.startsWith('frr-key')).map((x: any) => [x.fill, x.stroke].find((v) => v && v !== 'none')?.toUpperCase()).filter(Boolean))
    const texts = m.filter((x) => x.kind === 'text').map((x: any) => x.text).join(' | ')
    // either a key with every colour, or the name of every entity or part set directly beside its mark
    const named = [...a.pr!.categories, ...a.pr!.series.map((q) => q.name)].filter((t) => texts.toLowerCase().includes(t.toLowerCase())).length >= Math.max(cols.size, Math.min(a.pr!.categories.length, 3))
    const keyed = [...cols].every((c: any) => keys.has(c))
    expect(keyed || named).toBe(true)
  })
  it('a key never shows one colour for two meanings', () => {
    for (const [name, s0, st] of CASES) {
      const m = designedLayout(p, s0, assess(p, s0).pr!, { w: 640, h: 400 }, { render: 'designed', emphasis: 'ds.FR.le1', ...st } as any)!
      const cs = m.filter((x) => x.name.startsWith('frr-key ') && x.kind === 'rect').map((x: any) => x.fill)
      expect(new Set(cs).size, name).toBe(cs.length)
    }
  })
  it('dashes projections, and tells every line apart from the page and from the others', () => {
    const q = structuredClone(p); for (const d of Object.values(q.datasets) as any[]) d.source_note = 'x (projections from 2023)'
    const s0 = S('line', { datasets: ents, transform: 'none' }), m = designedLayout(q, s0, assess(q, s0).pr!, { w: 640, h: 400 }, { render: 'designed', emphasis: 'ds.FR.le1' } as any)!
    expect(m.filter((x) => x.name.startsWith('frr-line projected') && (x as any).dash)).toHaveLength(4)
    const lum = (h: string) => [1, 3, 5].reduce((a, i) => a + parseInt(h.slice(i, i + 2), 16), 0) / 765
    const cols = m.filter((x) => /^frr-line \d/.test(x.name)).map((x: any) => x.stroke)
    expect(new Set(cols).size).toBe(4)
    for (const c of cols) expect(lum(c)).toBeLessThan(0.88)
  })
  it('paired columns keep seven long country names apart', () => {
    const q = structuredClone(p); ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach((n) => { q.datasets[`ds.${n}`] = { ...structuredClone(q.datasets['ds.FR.le1']), id: `ds.${n}`, entity: `United ${n}kingdom`, geo: n + n } })
    const s0 = S('dumbbell', { datasets: ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => `ds.${n}`), transform: 'pair', between: ['2019', '2025'] })
    const m = designedLayout(q, s0, assess(q, s0).pr!, { w: 640, h: 400 }, { render: 'designed', form: 'pairs' } as any)!
    const b = m.filter((x) => /^frr-cat \d$/.test(x.name)).map((x) => x.box).sort((x, y) => x.x - y.x)
    for (let i = 1; i < b.length; i++) expect(b[i]!.x).toBeGreaterThanOrEqual(b[i - 1]!.x + b[i - 1]!.w - 0.2)
  })
})
