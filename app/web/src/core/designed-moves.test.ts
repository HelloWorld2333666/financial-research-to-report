import { describe, expect, it } from 'vitest'
import { designedLayout } from './design/charts'
import { assess, VIZ_SCHEMA, type VizSpec } from './viz'

const ob = (date: string, value: number) => ({ date, value, status: 'test', evidence_id: 'ev.x' })
const ds = (id: string, e: string, geo: string, obs: any[], measure?: any) => ({ id, title: `${e} · Debt`, entity: e, geo, metric: 'm', unit: '% of GDP', frequency: 'annual', working: {}, observations: obs, ...(measure ? { measure } : {}) })

describe('forms that prove a claim about change or about what falls due first', () => {
  it('arrows: sorted by change, both dates marked with their own value, falls point back', () => {
    const p: any = { datasets: {}, evidence: {}, derivations: {} }
    for (const [g, e, a, b] of [['FR', 'France', 98, 116], ['EL', 'Greece', 183, 145], ['FI', 'Finland', 65, 88]] as const) p.datasets[`ds.${g}`] = ds(`ds.${g}`, e, g, [ob('2019', a), ob('2025', b)])
    const s: VizSpec = { schema: VIZ_SCHEMA, id: 'viz_x', title: 't', family: 'dumbbell', view: { datasets: Object.keys(p.datasets), transform: 'pair', between: ['2019', '2025'] } } as any
    const m = designedLayout(p, s, assess(p, s).pr!, { w: 620, h: 400 }, { render: 'designed', form: 'arrows', emphasis: 'ds.FR' } as any)!
    expect(m.filter((x) => x.name.startsWith('frr-mark'))).toHaveLength(6)
    const y = (i: number) => m.find((x) => x.name === `frr-cat ${i}`)!.box.y
    expect(y(2)).toBeLessThan(y(0)); expect(y(0)).toBeLessThan(y(1))
    for (const x of m) expect(x.box.x + x.box.w).toBeLessThanOrEqual(621)
  })
  it('changeBars: longest rise first, falls go left, both levels written', () => {
    const p: any = { datasets: {}, evidence: {}, derivations: {} }
    for (const [g, e, a, b] of [['HU', 'Hungary', 3.5, 1.9], ['TR', 'Turkey', 24.7, 31.2], ['PH', 'Philippines', 2.5, 5.6]] as const) p.datasets[`ds.${g}`] = ds(`ds.${g}`, e, g, [ob('2019', a), ob('2025', b)])
    const s: VizSpec = { schema: VIZ_SCHEMA, id: 'viz_x', title: 't', family: 'dumbbell', view: { datasets: Object.keys(p.datasets), transform: 'pair', between: ['2019', '2025'] } } as any
    const m = designedLayout(p, s, assess(p, s).pr!, { w: 620, h: 400 }, { render: 'designed', form: 'changeBars', emphasis: 'ds.HU' } as any)!, bar = (i: number) => m.find((x) => x.name.startsWith(`frr-mark 1 ${i} `))!.box, z = (m.find((x) => x.name === 'frr-zero') as any).paths[0][0][0]
    expect(bar(1).w).toBeGreaterThan(bar(2).w); expect(bar(1).y).toBeLessThan(bar(2).y); expect(bar(0).x).toBeLessThan(z - 1); expect(bar(1).x).toBeGreaterThanOrEqual(z - 0.2)
    for (const x of m) expect(x.box.x + x.box.w).toBeLessThanOrEqual(621)
  })
  it('dueBars: every part is a mark, sorted by the sum of the first parts', () => {
    const p: any = { datasets: {}, evidence: {}, derivations: {} }, B = [['a', 0, '1 year or less'], ['b', 1, '1 to 5 years'], ['c', 2, 'over 5 years']] as const
    for (const [g, e, v] of [['ES', 'Spain', [14, 35, 50]], ['IT', 'Italy', [26, 44, 60]], ['FR', 'France', [19, 41, 55]]] as const) B.forEach(([k, order, label], i) => { p.datasets[`ds.${g}.${k}`] = { ...ds(`ds.${g}.${k}`, e, g, [ob('2025', v[i]!)], { bucket: { order, label }, additive_parts_of: 'total' }) } })
    const s: VizSpec = { schema: VIZ_SCHEMA, id: 'viz_x', title: 't', family: 'bar', subtype: 'percent', view: { datasets: Object.keys(p.datasets), transform: 'buckets', at: '2025' } } as any
    const pr = assess(p, s).pr!, m = designedLayout(p, s, pr, { w: 700, h: 400 }, { render: 'designed', form: 'dueBars', emphasis: 'ds.FR.a', reference: 'ds.FR.b' } as any)!
    expect(m.filter((x) => x.name.startsWith('frr-mark'))).toHaveLength(9)
    const lab = (e: string) => m.find((x) => x.name === `frr-label sum ${pr.categories.indexOf(e)}`) as any
    expect(lab('Italy').box.y).toBeLessThan(lab('France').box.y); expect(lab('France').box.y).toBeLessThan(lab('Spain').box.y)
    expect(JSON.stringify(lab('France'))).toContain('60')
  })
})
