// Guard against fitting today's data only: every designed chart drawn with few and many entities, short and long names, small
// and large numbers, narrow and wide modules, light, dark, red and green identities. Marks stay in the box; words don't collide.
import { describe, expect, it } from 'vitest'
import { designedLayout } from './design/charts'
import { assess, VIZ_SCHEMA, type VizSpec } from './viz'

const B = [['a', 0, '1 year or less'], ['b', 1, '1 to 5 years'], ['c', 2, '5 to 10 years'], ['d', 3, 'over 10 years']] as const
const NAMES = ['United Kingdom', 'Spain', 'Bosnia and Herzegovina', 'Italy', 'United States', 'Peru', 'South Korea', 'Chad', 'New Zealand', 'Oman'], GEO = ['GB', 'ES', 'BA', 'IT', 'US', 'PE', 'KR', 'TD', 'NZ', 'OM']
const project = (n: number, mag: number) => {
  const p: any = { datasets: {}, evidence: {}, derivations: {} }
  for (let k = 0; k < n; k++) B.forEach(([b, order, label], i) => { const id = `ds.x${k}.${b}`; p.datasets[id] = { id, title: `${NAMES[k]} · ${label}`, entity: NAMES[k], geo: GEO[k], metric: b, unit: '% of GDP', frequency: 'annual', working: {}, observations: ['2019', '2021', '2023', '2025'].map((date, y) => ({ date, value: Math.round((((k * 37 + i * 17 + y * 5) % 40) + 4) * mag * 10) / 10, status: 't', evidence_id: `${id}.${date}` })), measure: { kind: 'debt_by_maturity', of: 'GDP', signed: false, additive_parts_of: `x${k}.debt`, scale: 'interval', bucket: { order, label } } } })
  return p
}
const S = (family: any, view: any, subtype?: any): VizSpec => ({ schema: VIZ_SCHEMA, id: 'viz_x', title: 't', family, ...(subtype ? { subtype } : {}), view, missing: 'gap' } as VizSpec)
const cases = (n: number): [string, VizSpec, any, number, number][] => {
  const e = Array.from({ length: n }, (_, k) => `ds.x${k}.a`), f = B.map(([b]) => `ds.x0.${b}`), g = Array.from({ length: n }, (_, k) => B.map(([b]) => `ds.x${k}.${b}`)).flat()
  const at = { datasets: e, transform: 'at', at: '2025' }, pr = { datasets: e, transform: 'pair', between: ['2019', '2025'] }, bk = { datasets: g, transform: 'buckets', at: '2025' }, one = { datasets: f, transform: 'buckets', at: '2025' }
  // name, spec, style, the largest entity count it is meant for, the narrowest module
  return [['bar', S('bar', at), {}, 10, 330], ['rings', S('bar', at), { form: 'rings' }, 10, 400], ['dot', S('dot', at), {}, 10, 330], ['lollipop', S('lollipop', at), {}, 10, 330],
    ['dumbbell', S('dumbbell', pr), {}, 10, 400], ['pairs', S('dumbbell', pr), { form: 'pairs' }, 7, 560], ['barTable', S('dumbbell', pr), { form: 'barTable' }, 10, 330], ['delta', S('dumbbell', pr), { form: 'delta' }, 5, 330], ['slope', S('slope', pr), {}, 8, 480],
    ['panels', S('column', bk), { form: 'panels' }, 7, 760], ['stackedPanels', S('column', { ...bk, between: ['2019', '2025'] }, 'stacked'), { form: 'panels' }, 7, 760], ['shares', S('bar', bk, 'percent'), {}, 10, 420], ['gauge', S('bar', bk, 'percent'), { form: 'gauge' }, 3, 400],
    ['staggered', S('bar', bk, 'percent'), { form: 'staggered', reference: 'ds.x0.b' }, 10, 520], ['halfgauge', S('bar', bk, 'percent'), { form: 'halfgauge' }, 8, 420], ['heatTable', S('bar', bk, 'percent'), { form: 'heatTable' }, 8, 720], ['radar', S('bar', bk, 'percent'), { form: 'radar' }, 3, 520],
    ['opened', S('doughnut', one), { form: 'opened', reference: 'ds.x0.b' }, 10, 250], ['area', S('column', { datasets: f, transform: 'none' }, 'percent'), { form: 'area' }, 10, 400], ['line', S('line', { datasets: e, transform: 'none' }), {}, 5, 400], ['nested', S('dumbbell', pr), { form: 'nested' }, 5, 600]]
}
const textW = (t: string, pt: number) => t.length * pt * 0.5 * 1.333
describe('drawn with data it was not tuned on', () => {
  const bad: Record<string, Set<string>> = {}
  for (const n of [2, 3, 4, 7, 10]) for (const mag of [0.1, 1, 12]) for (const lang of ['atlas', 'atlas~dark', 'burgundy']) for (const w0 of [0, 1]) {
    const p = project(n, mag)
    for (const [name, spec, st, max, minW] of cases(n)) {
      if (n > max || (n === 2 && /anels/.test(name))) continue
      const a = assess(p, spec); if (a.invalid || !a.pr) continue
      const W = w0 ? Math.max(minW, 760) : minW, H = w0 ? 420 : 360
      const m = designedLayout(p, spec, a.pr, { w: W, h: H }, { render: 'designed', lang, emphasis: 'ds.x0.a', flags: true, ...st } as any)!
      const say = (k: string) => (bad[name] ??= new Set()).add(`${k} n=${n} mag=${mag} W=${W}`)
      for (const x of m) if (x.box.x < -8 || x.box.y < -10 || x.box.x + x.box.w > W + 10 || x.box.y + x.box.h > H + 10) if (x.kind !== 'text' || textW((x as any).text, (x as any).size) > 0) say(`out:${x.name.replace(/[-\d. ]+$/, '')}`)
      const ts = m.filter((x) => x.kind === 'text' && /^frr-(cat|label)/.test(x.name)).map((x: any) => { const w = Math.min(textW(x.text, x.size), x.box.w || 999), cx = x.align === 'r' ? x.box.x + x.box.w - w : x.align === 'ctr' ? x.box.x + (x.box.w - w) / 2 : x.box.x, h = x.size * 1.15, cy = x.box.y + x.box.h / 2; return { n: x.name, x: cx, y: cy - h / 2, w, h } })
      for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) { const q = ts[i]!, r = ts[j]!; if (Math.min(q.x + q.w, r.x + r.w) - Math.max(q.x, r.x) > 5 && Math.min(q.y + q.h, r.y + r.h) - Math.max(q.y, r.y) > 4) say(`over:${q.n.split(' ')[0]}/${r.n.split(' ')[0]}`) }
    }
  }
  it('reports', () => { const t = Object.entries(bad).map(([k, v]) => `${k}: ${[...v].slice(0, 6).join(' | ')} (${v.size})`).join('\n'); expect(t.split('\n').filter(Boolean)).toEqual([]) })
})
