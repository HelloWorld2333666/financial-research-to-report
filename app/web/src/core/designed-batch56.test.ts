import { describe, expect, it } from 'vitest'
import { designedLayout } from './design/charts'
import { assess, VIZ_SCHEMA, type VizSpec } from './viz'

const ob = (date: string, value: number) => ({ date, value, status: 'test', evidence_id: 'ev.x' })
const ds = (id: string, e: string, geo: string, obs: any[], measure?: any) => ({ id, title: `${e} · x`, entity: e, geo, metric: 'm', unit: '% of GDP', frequency: 'annual', working: {}, observations: obs, ...(measure ? { measure } : {}) })
const buckets = (vals: number[], labels: string[]) => {
  const p: any = { datasets: {}, evidence: {}, derivations: {} }
  vals.forEach((v, i) => { p.datasets[`ds.it.b${i}`] = ds(`ds.it.b${i}`, 'Italy', 'IT', [ob('2025', v)], { bucket: { order: i, label: labels[i] }, additive_parts_of: 'it.total' }) })
  const s: VizSpec = { schema: VIZ_SCHEMA, id: 'viz_x', title: 't', family: 'bar', view: { datasets: Object.keys(p.datasets), transform: 'buckets', at: '2025' } } as any
  return { p, s, pr: assess(p, s).pr! }
}
const inside = (m: any[], w: number) => { for (const x of m) expect(x.box.x + x.box.w).toBeLessThanOrEqual(w + 1) }

describe('batch 5 and 6 forms', () => {
  it('downArrows: one arrow per part, length follows the value, the shared scale shortens them', () => {
    const { p, s, pr } = buckets([26, 44, 3], ['short', 'mid', 'long'])
    const m = designedLayout(p, s, pr, { w: 620, h: 400 }, { render: 'designed', form: 'downArrows' } as any)!
    const a = (i: number) => m.find((x) => x.name.startsWith(`frr-mark 0 ${i} `))!.box
    expect(a(1).h).toBeGreaterThan(a(0).h); expect(a(0).h).toBeGreaterThan(a(2).h)
    const m2 = designedLayout(p, s, pr, { w: 620, h: 400 }, { render: 'designed', form: 'downArrows', max: 88 } as any)!
    expect(m2.find((x) => x.name.startsWith('frr-mark 0 1 '))!.box.h).toBeLessThan(a(1).h)
    expect(m.some((x) => x.name.startsWith('frr-key'))).toBe(false)
    inside(m, 620)
  })
  it('iconBars: largest first, values written, no colour key', () => {
    const { p, s, pr } = buckets([5, 24, 9], ['Education', 'Social protection', 'Health'])
    const m = designedLayout(p, s, pr, { w: 700, h: 400 }, { render: 'designed', form: 'iconBars', icons: {} } as any)!
    const x = (i: number) => m.find((q) => q.name.startsWith(`frr-mark 0 ${i} `))!.box.x
    expect(x(1)).toBeLessThan(x(2)); expect(x(2)).toBeLessThan(x(0))
    expect(m.filter((q) => q.name.startsWith('frr-label 0 '))).toHaveLength(3)
    inside(m, 700)
  })
  it('dotRows: one dot per entity past the line, per period, with the count', () => {
    const p: any = { datasets: {}, evidence: {}, derivations: {} }
    for (const [g, e, a, b] of [['FR', 'France', -4, -5], ['DE', 'Germany', -1, -4], ['NL', 'Netherlands', 1, -2]] as const) p.datasets[`ds.${g}`] = ds(`ds.${g}`, e, g, [ob('2023', a), ob('2024', b)])
    const s: VizSpec = { schema: VIZ_SCHEMA, id: 'viz_x', title: 't', family: 'line', view: { datasets: Object.keys(p.datasets), transform: 'none' } } as any
    const pr = assess(p, s).pr!
    const m = designedLayout(p, s, pr, { w: 620, h: 300 }, { render: 'designed', form: 'dotRows', threshold: -3, below: true } as any)!
    const count = (per: string) => (m.find((q) => q.name === `frr-label ${pr.categories.indexOf(per)}`) as any).text
    expect(count('2023')).toBe('1'); expect(count('2024')).toBe('2')
    inside(m, 620)
  })
  it('row stripes: one stripe per grouped row and a key for the groups', () => {
    const p: any = { datasets: {}, evidence: {}, derivations: {} }
    for (const [g, e, v] of [['EL', 'Greece', 150], ['IE', 'Ireland', 40], ['DE', 'Germany', 60]] as const) p.datasets[`ds.${g}`] = ds(`ds.${g}`, e, g, [ob('2024', v)])
    const s: VizSpec = { schema: VIZ_SCHEMA, id: 'viz_x', title: 't', family: 'bar', view: { datasets: Object.keys(p.datasets), transform: 'at', at: '2024' } } as any
    const m = designedLayout(p, s, assess(p, s).pr!, { w: 620, h: 300 }, { render: 'designed', groups: { Greece: 'Rescued', Ireland: 'Rescued', Germany: 'Not' } } as any)!
    expect(m.filter((q) => q.name.startsWith('frr-stripe'))).toHaveLength(3)
    inside(m, 620)
  })
})

describe('batch 7: trend discs on stacked parts', () => {
  it('compares the last column with the same entity, not the first column', () => {
    const p: any = { datasets: {}, evidence: {}, derivations: {} }
    const L = ['short', 'long']
    for (const [g, e, a, b] of [['IT', 'Italy', [30, 10], [20, 12]], ['ES', 'Spain', [10, 20], [15, 20]]] as const) L.forEach((k, i) => { p.datasets[`ds.${g}.${k}`] = ds(`ds.${g}.${k}`, e, g, [ob('2020', a[i]!), ob('2025', b[i]!)], { bucket: { order: i, label: k }, additive_parts_of: `${g}.t` }) })
    const s: VizSpec = { schema: VIZ_SCHEMA, id: 'viz_x', title: 't', family: 'column', subtype: 'stacked', view: { datasets: Object.keys(p.datasets), transform: 'buckets', between: ['2020', '2025'] } } as any
    const pr = assess(p, s).pr!
    const m = designedLayout(p, s, pr, { w: 700, h: 400 }, { render: 'designed', trends: true } as any)
    if (!m) return
    const d = m.filter((x) => x.name.startsWith('frr-trend 0 ')).map((x: any) => x.descr).join(' | ')
    expect(d).toMatch(/Spain[^|]*: up/) // Spain short 10 -> 15, although Italy 2020 had 30
    expect(d).toMatch(/Italy[^|]*: down/)
  })
})
