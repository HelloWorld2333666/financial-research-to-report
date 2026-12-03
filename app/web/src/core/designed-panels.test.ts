import { describe, expect, it } from 'vitest'
import { designedLayout } from './design/charts'
import { assess, VIZ_SCHEMA, type VizSpec } from './viz'

const B = [['le1', 0, '1 year or less'], ['1_5', 1, '1 to 5 years'], ['gt30', 2, 'over 30 years']] as const
const P = (drop?: string) => {
  const p: any = { datasets: {}, evidence: {}, derivations: {} }
  for (const [g, e, vals] of [['FR', 'France', [19, 41, 3]], ['IT', 'Italy', [26, 44, 3]], ['ES', 'Spain', [14, 35, 3]]] as const)
    B.forEach(([k, order, label], i) => { const id = `ds.${g}.${k}`; if (id !== drop) p.datasets[id] = { id, title: `${e} · ${label}`, entity: e, geo: g, metric: k, unit: '% of GDP', frequency: 'annual', working: {}, observations: [{ date: '2025', value: vals[i], status: 'test', evidence_id: `ev.${id}` }], measure: { kind: 'debt_by_maturity', of: 'GDP', signed: false, additive_parts_of: `${g}.debt`, scale: 'interval', bucket: { order, label } } } })
  return p
}
const S = (p: any, family: any, subtype?: any): VizSpec => ({ schema: VIZ_SCHEMA, id: 'viz_x', title: 't', family, ...(subtype ? { subtype } : {}), view: { datasets: Object.keys(p.datasets), transform: 'buckets', at: '2025' }, missing: 'gap' } as VizSpec)

describe('maturity buckets of several countries', () => {
  it('draws one named mark per country and bucket, the focus country on its own scale', () => {
    const p = P(), s = S(p, 'column'), a = assess(p, s)
    expect(a.invalid).toBeNull()
    expect(a.pr!.categories).toEqual(['France', 'Italy', 'Spain'])
    const m = designedLayout(p, s, a.pr!, { w: 800, h: 420 }, { render: 'designed', form: 'panels', emphasis: 'ds.FR.le1', reference: 'ds.FR.le1', flags: true } as any)!
    expect(m.filter((x) => x.name.startsWith('frr-mark'))).toHaveLength(9)
    expect(m.some((x) => x.name === 'frr-note scale')).toBe(true)
  })
  it('allows 100% bars, since the parts add up inside each country, and refuses a missing bucket', () => {
    const p = P(); expect(assess(p, S(p, 'bar', 'percent')).invalid).toBeNull()
    const q = P('ds.IT.gt30'); expect(assess(q, S(q, 'bar', 'percent')).invalid?.reason).toMatch(/every bucket once/)
  })
  it('colours ordered buckets from dark to light', async () => {
    const { rampColors } = await import('./design/charts'), { languageOf } = await import('./design/language')
    const lum = (h: string) => [1, 3, 5].reduce((a, i) => a + parseInt(h.slice(i, i + 2), 16), 0), c = rampColors(languageOf('atlas'), 5).map(lum)
    expect([...c].sort((a, b) => a - b)).toEqual(c)
  })
  it('opens one whole into its parts, with a bracket', () => {
    const p = P(); for (const id of Object.keys(p.datasets)) if (!id.startsWith('ds.FR')) delete p.datasets[id]
    const s = S(p, 'doughnut'), pr = assess(p, s).pr!
    const m = designedLayout(p, s, pr, { w: 270, h: 340 }, { render: 'designed', form: 'opened', emphasis: 'ds.FR.1_5', reference: 'ds.FR.le1' } as any)!
    expect(m.filter((x) => x.name.startsWith('frr-mark'))).toHaveLength(3)
    expect(m.some((x) => x.name === 'frr-bracket tables')).toBe(true)
  })
  it('draws a table of bars sorted by the later value, with the change as text', () => {
    const p = P(); for (const d of Object.values(p.datasets) as any[]) d.observations.unshift({ date: '2020', value: d.observations[0].value - 2, status: 'test', evidence_id: 'ev.x' })
    const s = { ...S(p, 'dumbbell'), view: { datasets: ['ds.FR.1_5', 'ds.IT.1_5', 'ds.ES.1_5'], transform: 'pair', between: ['2020', '2025'] } } as VizSpec
    const m = designedLayout(p, s, assess(p, s).pr!, { w: 400, h: 340 }, { render: 'designed', form: 'barTable', part: 'dark', flags: true } as any)!
    expect(m.filter((x) => x.name.startsWith('frr-mark')).map((x) => x.name.split(' ')[2])).toEqual(['1', '0', '2'])
    expect((m.find((x) => x.name === 'frr-label change 0') as any).text).toMatch(/^\+2(\.0)? pp$/)
  })
  it('draws paired columns with changes under them, coloured by which way is better', () => {
    const p = P(); for (const d of Object.values(p.datasets) as any[]) d.observations.unshift({ date: '2020', value: d.observations[0].value + 2, status: 'test', evidence_id: 'ev.x' })
    const s = { ...S(p, 'dumbbell'), view: { datasets: ['ds.FR.1_5', 'ds.IT.1_5'], transform: 'pair', between: ['2020', '2025'] } } as VizSpec
    const draw = (good: string) => designedLayout(p, s, assess(p, s).pr!, { w: 600, h: 400 }, { render: 'designed', form: 'pairs', good } as any)!
    expect(draw('fall').filter((x) => x.name.startsWith('frr-mark'))).toHaveLength(4)
    const col = (g: string) => (draw(g).find((x) => x.name === 'frr-label change1 0') as any).color
    expect(col('fall')).not.toBe(col('rise'))
  })
  it('gauges carry a mini title per ring and a key for both colours', () => {
    const p = P(), s = S(p, 'bar', 'percent')
    const m = designedLayout(p, s, assess(p, s).pr!, { w: 600, h: 200 }, { render: 'designed', form: 'gauge', emphasis: 'ds.FR.le1', titles: ['One', 'Two', 'Three'], keys: ['Soon', 'Later'] } as any)!
    const words = m.filter((x) => x.kind === 'text').map((x: any) => x.text)
    for (const t of ['One', 'Two', 'Three', 'Soon', 'Later', '30%']) expect(words).toContain(t)
    expect(m.filter((x) => x.name.startsWith('frr-mark'))).toHaveLength(9)
  })
  it('cross squares: four areas to one scale, names beside them, no extra key', () => {
    const p = P(); p.datasets['ds.DE.le1'] = { ...p.datasets['ds.ES.le1'], id: 'ds.DE.le1', entity: 'Germany', geo: 'DE' }
    const s = { ...S(p, 'bar'), view: { datasets: ['ds.FR.le1', 'ds.IT.le1', 'ds.ES.le1', 'ds.DE.le1'], transform: 'at', at: '2025' } } as VizSpec
    const m = designedLayout(p, s, assess(p, s).pr!, { w: 400, h: 400 }, { render: 'designed', form: 'cross' } as any)!
    const a = m.filter((x) => x.name.startsWith('frr-mark')).map((x) => x.box.w * x.box.h)
    expect(a[0]! / a[1]!).toBeCloseTo(19 / 26, 1)
    expect(m.some((x) => x.name.startsWith('frr-key'))).toBe(false)
  })
  it('stacks two periods per country in panels', () => {
    const p = P(); for (const d of Object.values(p.datasets) as any[]) d.observations.unshift({ date: '2020', value: d.observations[0].value + 2, status: 'test', evidence_id: 'ev.x' })
    const s = S(p, 'column', 'stacked'); s.view = { datasets: s.view.datasets, transform: 'buckets', between: ['2020', '2025'] } as any
    const a = assess(p, s); expect(a.invalid).toBeNull()
    expect(a.pr!.categories.slice(0, 2)).toEqual(['France, 2020', 'France, 2025'])
    const m = designedLayout(p, s, a.pr!, { w: 800, h: 420 }, { render: 'designed', form: 'panels', emphasis: 'ds.FR.le1' } as any)!
    expect(m.filter((x) => x.name.startsWith('frr-mark'))).toHaveLength(18)
    expect((m.find((x) => x.name === 'frr-label total 0') as any).text).toMatch(/^69/)
  })
  it('takes any whole in parts, not only debt by maturity', () => {
    const p = P(), labels = ['Wind', 'Gas', 'Coal']
    for (const d of Object.values(p.datasets) as any[]) d.measure = { ...d.measure, kind: 'part', bucket: { order: d.measure.bucket.order, label: labels[d.measure.bucket.order] } }
    for (const [f, sub, st] of [['column', undefined, { form: 'panels' }], ['bar', 'percent', {}], ['bar', 'percent', { form: 'gauge' }]] as const) {
      const s = S(p, f, sub), a = assess(p, s); expect(a.invalid).toBeNull(); expect(a.warnings).toEqual([])
      const m = designedLayout(p, s, a.pr!, { w: 800, h: 420 }, { render: 'designed', emphasis: 'ds.FR.le1', ...st } as any)!
      expect(a.pr!.label).toMatch(/^Parts/); expect(m.some((x: any) => /Wind/.test(x.text ?? ''))).toBe(true)
    }
  })
  it('staggered bars share one line at the split; the table fills the largest part; half gauges draw every part', () => {
    const p = P(), s = S(p, 'bar', 'percent'), pr = assess(p, s).pr!, draw = (form: string) => designedLayout(p, s, pr, { w: 800, h: 400 }, { render: 'designed', form, emphasis: 'ds.FR.le1', reference: 'ds.FR.le1' } as any)!
    const st = draw('staggered'), ends = [0, 1, 2].map((c) => { const b = st.find((x) => x.name.startsWith(`frr-mark 0 ${c} `))!.box; return b.x + b.w })
    for (const e of ends) expect(e).toBeCloseTo(ends[0]!, 0)
    const tb = draw('heatTable').filter((x) => x.name.startsWith('frr-mark')) as any[]
    expect(tb.filter((x) => x.fill !== '#FFFFFF' && x.name.startsWith('frr-mark 1'))).toHaveLength(3)
    expect(draw('halfgauge').filter((x) => x.name.startsWith('frr-mark'))).toHaveLength(9)
  })
  it('radar: a dot per value on a round scale, values written; falls back when it cannot be read', () => {
    const p = P(), s = S(p, 'bar', 'percent'), pr = assess(p, s).pr!, draw = (q: any) => designedLayout(p, s, q, { w: 700, h: 420 }, { render: 'designed', form: 'radar', emphasis: 'ds.FR.le1' } as any)!
    const m = draw(pr); expect(m.filter((x) => x.name.startsWith('frr-mark'))).toHaveLength(9)
    for (const x of m.filter((y) => y.name.startsWith('frr-tick')) as any[]) expect(parseInt(x.text) % 5).toBe(0)
    const four = { ...pr, categories: [...pr.categories, 'Peru'], series: pr.series.map((q) => ({ ...q, values: [...q.values, 9], cells: [...q.cells, q.cells[0]!] })) }
    expect(draw(four).some((x) => x.name.startsWith('frr-spoke'))).toBe(false)
  })
})
