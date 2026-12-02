// Designed waterfall, donut and stacked charts (technique audit 2026-12-01): drawn in the deck identity, every value a
// named mark the integrity check compares, labels computed from the data, and verified end to end in a saved slide.
import { describe, expect, it } from 'vitest'
import fixture from './fixtures/france-project.json'
import { layout, type Mark } from './composite'
import { check, VIZ_SCHEMA, type VizSpec } from './viz'
import { chartPalette, drawsDesigned } from './design/charts'
import { languageOf } from './design/language'
import { Store } from './store'
import { integrity } from './integrity'
import { BUNDLE_SCHEMA, type ElementStyle, type Project } from './types'
import { DESIGN_SCHEMA, type SlideDesign } from './design/spec'

const BUCKETS = [['le1', '1 year or less', [12, 13, 14, 15]], ['1_5', '1 to 5 years', [30, 31, 33, 34]], ['5_10', '5 to 10 years', [28, 28, 27, 27]], ['10_30', '10 to 30 years', [30, 30, 29, 28]], ['gt30', 'over 30 years', [12, 11, 11, 10]]] as const
/** The France fixture plus test-only debt-by-maturity parts (values invented for the test, each bound to its own evidence). */
function P(): Project {
  const p = structuredClone(fixture) as unknown as Project, src = p.datasets['ds.fr.debt']!
  BUCKETS.forEach(([k, label, vals], order) => {
    const id = `ds.fr.rmd_${k}`
    p.datasets[id] = { ...structuredClone(src), id, metric: `rmd_${k}`, title: `France · debt maturing ${label}`,
      measure: { ...(src as any).measure, kind: 'debt_by_maturity', additive_parts_of: 'fr.debt_by_maturity', bucket: { order, label } } as any,
      observations: src.observations.map((o, i) => ({ ...o, value: vals[i]!, evidence_id: `ev.test.${k}.${o.date}` })) } as any
    src.observations.forEach((o, i) => { p.evidence[`ev.test.${k}.${o.date}`] = { ...structuredClone(p.evidence[o.evidence_id!]!), id: `ev.test.${k}.${o.date}`, value: vals[i]! } as any })
  })
  return p
}
const ids = BUCKETS.map(([k]) => `ds.fr.rmd_${k}`)
const spec = (family: VizSpec['family'], view: VizSpec['view'], subtype?: VizSpec['subtype']): VizSpec => ({ schema: VIZ_SCHEMA, id: 'v1', title: '', family, ...(subtype ? { subtype } : {}), view, missing: 'gap' })
const style = (x: Partial<ElementStyle> = {}): ElementStyle => ({ render: 'designed', lang: 'atlas', ...x })
const draw = (p: Project, s: VizSpec, st = style()) => layout(p, s, check(p, s), { w: 900, h: 420 }, st)
const marks = (m: Mark[]) => m.filter((x) => x.name.startsWith('frr-mark '))
const label = (m: Mark[], name: string) => (m.find((x) => x.name === name) as any)?.text
const L = languageOf('atlas')

describe('designed waterfall', () => {
  it('draws levels in the structure colour, changes floating, signed labels, no generic title', () => {
    const p = P(), s = spec('waterfall', { datasets: ['ds.fr.debt'], transform: 'bridge', between: ['2022', '2025'] })
    expect(drawsDesigned(s, style())).toBe(true)
    const m = draw(p, s), pr = check(p, s)
    expect(m.some((x) => x.name === 'frr-title')).toBe(false)
    expect(marks(m).length).toBe(pr.series[0]!.values.filter((v) => v != null).length)
    const first = marks(m)[0] as any, last = marks(m).at(-1) as any
    expect(first.fill).toBe(chartPalette(L).dark); expect(last.fill).toBe(chartPalette(L).dark)
    const deltas = pr.kinds!.map((k, i) => (k === 'delta' ? i : -1)).filter((i) => i >= 0)
    for (const i of deltas) expect(label(m, `frr-label 0 ${i}`)).toMatch(/^[+−]?\d/)
    expect(label(m, 'frr-unit')).toMatch(/changes in pp; level bars shortened/)
    expect(m.filter((x) => x.name.startsWith('frr-break ')).length).toBe(2) // both level bars show the break
  })
})

describe('designed donut', () => {
  it('puts the focus part in the structure colour, the rest grey, and its share in the centre', () => {
    const p = P(), s = spec('doughnut', { datasets: ids, transform: 'buckets', at: '2025' })
    const m = draw(p, s, style({ emphasis: 'ds.fr.rmd_le1' }))
    const segs = marks(m) as any[]
    expect(segs.length).toBe(5)
    expect(segs[0].fill).toBe(chartPalette(L).dark); expect(segs.slice(1).every((x) => x.fill !== chartPalette(L).dark)).toBe(true)
    expect(segs.every((x) => x.closed && x.kind === 'path')).toBe(true)
    expect(label(m, 'frr-label centre')).toBe(`${Math.round((100 * 15) / 114)}%`)
    expect(label(m, 'frr-label centre note')).toBe('1 year or less')
    expect(label(m, 'frr-label 0 3')).toBe('28.0%') // value in its unit; the share beside it
  })
  it('without a focus: an identity ramp and the total in the centre', () => {
    const p = P(), m = draw(p, spec('doughnut', { datasets: ids, transform: 'buckets', at: '2025' }))
    expect(new Set((marks(m) as any[]).map((x) => x.fill)).size).toBe(5)
    expect(label(m, 'frr-label centre')).toBe('114.0%')
  })
})

describe('designed stacked columns and bars', () => {
  it('stacks parts with totals above and names beside the last column', () => {
    const p = P(), s = spec('column', { datasets: ids, transform: 'none' }, 'stacked')
    expect(drawsDesigned(s, style())).toBe(true)
    expect(drawsDesigned(spec('column', { datasets: ids, transform: 'none' }), style())).toBe(false) // clustered columns stay native
    const m = draw(p, s)
    expect(marks(m).length).toBe(20)
    expect(label(m, 'frr-label total 3')).toBe('114.0')
    expect(m.filter((x) => x.name.startsWith('frr-series ')).length).toBe(5)
    // parts stack without gaps: each part starts where the one below ends
    const col = (marks(m) as any[]).filter((x) => x.name.split(' ')[2] === '3')
    for (let k = 1; k < col.length; k++) expect(col[k].box.y + col[k].box.h).toBeCloseTo(col[k - 1].box.y, 0)
  })
  it('100% stacked writes shares that add to about 100, with no totals', () => {
    const p = P(), m = draw(p, spec('column', { datasets: ids, transform: 'none' }, 'percent'))
    expect(m.some((x) => x.name.startsWith('frr-label total'))).toBe(false)
    const shares = [0, 1, 2, 3, 4].map((si) => label(m, `frr-label ${si} 3`)).filter(Boolean).map((t: string) => parseInt(t))
    expect(shares.length).toBe(5)
    expect(Math.abs(shares.reduce((a, b) => a + b, 0) - 100)).toBeLessThanOrEqual(2)
  })
  it('horizontal stacked bars carry a key and totals at the bar ends', () => {
    const p = P(), m = draw(p, spec('bar', { datasets: ids, transform: 'none' }, 'stacked'))
    expect(m.filter((x) => x.name.startsWith('frr-key ')).length).toBe(5)
    expect(label(m, 'frr-label total 0')).toBe('112.0')
  })
})

describe('designed parts in a saved slide', () => {
  it('integrity verifies every value of each new designed chart', async () => {
    const charts: [string, VizSpec, Partial<ElementStyle>][] = [
      // the designed waterfall breaks its axis for small steps, so the plan may keep the small-steps warning
      ['waterfall', { ...spec('waterfall', { datasets: ['ds.fr.debt'], transform: 'bridge', between: ['2022', '2025'] }), accepted_warnings: ['small_steps'] }, {}],
      ['donut', spec('doughnut', { datasets: ids, transform: 'buckets', at: '2025' }), { emphasis: 'ds.fr.rmd_le1' }],
      ['stacked', spec('column', { datasets: ids, transform: 'none' }, 'stacked'), {}],
      ['percent bars', spec('bar', { datasets: ids, transform: 'none' }, 'percent'), {}]]
    for (const [name, v, draw] of charts) {
      const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: P(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
      const d: SlideDesign = { schema: DESIGN_SCHEMA, id: `t-${name}`, objective: 'o', claim: { text: 'Head' }, audience: 'executive', density: 'low', profile: 'institutional', language: 'atlas', rationale: [],
        layout: { family: 'composed', params: {}, composition: { kind: 'columns', params: { columns: [{ span: 12, slots: ['m'] }] } } },
        objects: [{ id: 'h', kind: 'text', role: 'headline', text: { text: 'Head' } }, { id: 'c', kind: 'viz', role: 'primary', slot: 'm', viz: v, draw } as any,
          { id: 's', kind: 'text', role: 'source', text: { text: 'Source: test' } }] as any }
      const r = s.exec({ kind: 'design.apply', design: d }, { actor: 'ai' })
      expect(r.ok, `${name}: ${r.error}`).toBe(true)
      const ig = integrity(s.deck, s.project, s.sidecar)
      expect(ig.ok, `${name}: ${ig.mismatch.join('; ')}`).toBe(true)
      expect(ig.points, name).toBeGreaterThan(3)
    }
  })
})
