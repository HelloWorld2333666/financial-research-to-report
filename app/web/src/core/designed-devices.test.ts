// Design devices learned from the references (DESIGN-DEVICES 2026-12-02): line-work patterns, paper covers, treemap,
// ring gauges, proportional squares and nested circles; every value still a named mark integrity checks.
import { describe, expect, it } from 'vitest'
import fixture from './fixtures/france-project.json'
import { layout, type Mark } from './composite'
import { check, VIZ_SCHEMA, type VizSpec } from './viz'
import { languageOf } from './design/language'
import { patternBox, patternMarks } from './design/patterns'
import { Store } from './store'
import { integrity } from './integrity'
import { BUNDLE_SCHEMA, type ElementStyle, type Project } from './types'
import { DESIGN_SCHEMA, type SlideDesign } from './design/spec'

const BUCKETS = [['le1', '1 year or less', 15], ['1_5', '1 to 5 years', 34], ['5_10', '5 to 10 years', 27], ['10_30', '10 to 30 years', 28], ['gt30', 'over 30 years', 10]] as const
function P(): Project {
  const p = structuredClone(fixture) as unknown as Project, src = p.datasets['ds.fr.debt']!
  BUCKETS.forEach(([k, label, v], order) => {
    const id = `ds.fr.rmd_${k}`
    p.datasets[id] = { ...structuredClone(src), id, metric: `rmd_${k}`, title: `France · debt maturing ${label}`, measure: { ...(src as any).measure, kind: 'debt_by_maturity', additive_parts_of: 'fr.debt_by_maturity', bucket: { order, label } },
      observations: src.observations.map((o) => ({ ...o, value: v, evidence_id: `ev.t.${k}.${o.date}` })) } as any
    src.observations.forEach((o) => { (p.evidence as any)[`ev.t.${k}.${o.date}`] = { ...structuredClone(p.evidence[o.evidence_id!]!), id: `ev.t.${k}.${o.date}`, value: v } })
  })
  return p
}
const ids = BUCKETS.map(([k]) => `ds.fr.rmd_${k}`)
const S = (family: VizSpec['family'], view: VizSpec['view']): VizSpec => ({ schema: VIZ_SCHEMA, id: 'v1', title: '', family, view, missing: 'gap' })
const st = (x: Partial<ElementStyle>): ElementStyle => ({ render: 'designed', lang: 'atlas', ...x })
const draw = (p: Project, s: VizSpec, x: Partial<ElementStyle>) => layout(p, s, check(p, s), { w: 900, h: 420 }, st(x))
const marks = (m: Mark[]) => m.filter((x) => x.name.startsWith('frr-mark '))
const label = (m: Mark[], n: string) => (m.find((x) => x.name === n) as any)?.text
const L = languageOf('atlas')

describe('patterns: line work in the identity, as vector shapes', () => {
  it('draws a fan of lines, outline hexagons and a diagonal inside their boxes', () => {
    const b = patternBox('right', 1280, 720)
    const fan = patternMarks('fan', b, L), hex = patternMarks('hexagons', patternBox('corner', 1280, 720), L), dia = patternMarks('diagonal', patternBox('full', 1280, 720), L)
    expect(fan.reduce((a, m) => a + (m as any).paths.length, 0)).toBe(48) // one family; its reversed, unevenly spaced ends make the curve
    for (const m of fan) for (const run of (m as any).paths) for (const [x, y] of run) { expect(x).toBeGreaterThanOrEqual(b.x - 0.01); expect(y).toBeLessThanOrEqual(b.y + b.h + 0.01) }
    expect((hex[0] as any).paths.length).toBeGreaterThan(5)
    expect((dia[0] as any).paths.length).toBe(1)
  })
})

describe('proportion exhibits', () => {
  it('treemap: part areas proportional to their values, filling the box', () => {
    const p = P(), m = draw(p, S('doughnut', { datasets: ids, transform: 'buckets', at: '2025' }), { form: 'treemap' })
    const r = marks(m), area = (x: Mark) => (x.box.w + 2) * (x.box.h + 2)
    expect(r.length).toBe(5)
    const total = BUCKETS.reduce((a, b) => a + b[2], 0)
    for (const x of r) { const v = Number(x.name.split(' ').at(-1)); expect(area(x) / r.reduce((a, y) => a + area(y), 0)).toBeCloseTo(v / total, 2) }
  })
  it('rings: an arc per entity proportional to its percent, the figure in the centre', () => {
    const p = P(), m = draw(p, S('bar', { datasets: ['ds.fr.rmd_le1', 'ds.fr.rmd_1_5', 'ds.fr.rmd_5_10'], transform: 'at', at: '2025' }), { form: 'rings' })
    expect(marks(m).length).toBe(3)
    expect(label(m, 'frr-label 0 1')).toBe('34.0%')
  })
  it('squares: areas proportional to the values on one baseline', () => {
    const p = P(), m = draw(p, S('bar', { datasets: ['ds.fr.rmd_le1', 'ds.fr.rmd_1_5'], transform: 'at', at: '2025' }), { form: 'squares' })
    const [a, b] = marks(m) as Mark[]
    expect((b!.box.w * b!.box.h) / (a!.box.w * a!.box.h)).toBeCloseTo(34 / 15, 2)
    expect(a!.box.y + a!.box.h).toBeCloseTo(b!.box.y + b!.box.h, 5)
  })
  it('nested circles: the later value around the earlier one, the ratio written large', () => {
    const p = structuredClone(fixture) as unknown as Project
    const m = draw(p, S('dumbbell', { datasets: ['ds.fr.debt', 'ds.de.debt'], transform: 'pair', between: ['2022', '2025'] }), { form: 'nested' })
    expect(marks(m).length).toBe(4)
    expect(label(m, 'frr-label ratio 0')).toMatch(/^~[\d.]+x$/)
  })
})

describe('devices in saved slides', () => {
  it('a paper cover with a fan and each proportion exhibit build and pass integrity', async () => {
    const charts: [string, VizSpec, Partial<ElementStyle>][] = [
      ['treemap', S('doughnut', { datasets: ids, transform: 'buckets', at: '2025' }), { form: 'treemap' }],
      ['rings', S('bar', { datasets: ['ds.fr.rmd_le1', 'ds.fr.rmd_1_5'], transform: 'at', at: '2025' }), { form: 'rings' }],
      ['squares', S('bar', { datasets: ['ds.fr.rmd_le1', 'ds.fr.rmd_1_5'], transform: 'at', at: '2025' }), { form: 'squares' }],
      ['nested', S('dumbbell', { datasets: ['ds.fr.debt', 'ds.de.debt'], transform: 'pair', between: ['2022', '2025'] }), { form: 'nested' }]]
    for (const [name, v, draw0] of charts) {
      const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: P(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
      const d: SlideDesign = { schema: DESIGN_SCHEMA, id: `t-${name}`, objective: 'o', claim: { text: 'Head' }, audience: 'executive', density: 'low', profile: 'institutional', language: 'atlas', rationale: [],
        layout: { family: 'composed', params: {}, composition: { kind: 'columns', params: { columns: [{ span: 12, slots: ['m'] }] } } },
        objects: [{ id: 'h', kind: 'text', role: 'headline', text: { text: 'Head' } }, { id: 'c', kind: 'viz', role: 'primary', slot: 'm', viz: v, draw: draw0 } as any,
          { id: 'pt', kind: 'shape', role: 'pattern', pattern: 'hexagons', place: 'corner' }, { id: 's', kind: 'text', role: 'source', text: { text: 'Source: test' } }] as any }
      const r = s.exec({ kind: 'design.apply', design: d }, { actor: 'ai' })
      expect(r.ok, `${name}: ${r.error}`).toBe(true)
      const ig = integrity(s.deck, s.project, s.sidecar)
      expect(ig.ok, `${name}: ${ig.mismatch.join('; ')}`).toBe(true)
    }
    const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: P(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
    const cover: SlideDesign = { schema: DESIGN_SCHEMA, id: 't-cover', objective: 'o', claim: { text: 'A white cover' }, audience: 'executive', density: 'low', profile: 'institutional', language: 'atlas', rationale: [],
      layout: { family: 'composed', params: {}, composition: { kind: 'cover', params: { paper: true, art: 'corner' } } },
      objects: [{ id: 'h', kind: 'text', role: 'headline', text: { text: 'A white cover' } }, { id: 'f', kind: 'shape', role: 'pattern', pattern: 'fan', place: 'right' }] as any }
    const r = s.exec({ kind: 'design.apply', design: cover }, { actor: 'ai' })
    expect(r.ok, r.error).toBe(true)
  })
})

describe('second batch of devices: trend discs, dark panel, circled total, process, elbow line', () => {
  const g7: any = () => {
    const p = P()
    for (const [g, name, v] of [['us', 'United States', 12.1], ['gb', 'United Kingdom', 6.8], ['jp', 'Japan', 0.6]] as const) {
      const id = `ds.${g}.ir`, src = p.datasets['ds.fr.debt']!
      p.datasets[id] = { ...structuredClone(src), id, entity: name, geo: g.toUpperCase(), metric: 'ir', unit: '% of revenue', title: `${name} · interest`, observations: src.observations.map((o) => ({ ...o, value: v, evidence_id: `ev.ir.${g}.${o.date}` })) } as any
      src.observations.forEach((o) => { (p.evidence as any)[`ev.ir.${g}.${o.date}`] = { ...structuredClone(p.evidence[o.evidence_id!]!), id: `ev.ir.${g}.${o.date}`, value: v } })
    }
    return p
  }
  it('builds a page with a dark gradient panel, a circled total, trend discs and an elbow line; integrity holds', async () => {
    const { resolvePlan } = await import('./design/plans')
    const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: g7(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
    const plan: any = { id: 'dv', objective: 'o', claim: 'c', composition: { kind: 'columns', params: { columns: [{ span: 8, slots: ['m'] }, { span: 4, slots: ['k', 'l'], tint: 'dark' }] } },
      objects: [{ id: 'headline', kind: 'text', role: 'headline', text: 'Interest' }, { id: 'm', kind: 'viz', role: 'primary', slot: 'm', request: { intent: 'ranking', family: 'bar', at: '2025', datasets: ['ds.us.ir', 'ds.gb.ir', 'ds.jp.ir'] } },
        { id: 'k', kind: 'kpi', variant: 'circle', slot: 'k', value: '{{num ds.us.ir 2025}}', label: 'United States' },
        { id: 'l', kind: 'text', role: 'lead', slot: 'l', mark: 'trend:down', text: { lead: 'Japan.', text: 'Lowest.' } },
        { id: 'e', kind: 'shape', role: 'pattern', pattern: 'elbow', place: 'top' }, { id: 'source', kind: 'text', role: 'source', text: 'Source: test' }] }
    const c = resolvePlan(s.project, plan)
    expect(c.problems).toEqual([])
    const r = s.exec({ kind: 'design.apply', design: c.design }, { actor: 'ai' })
    expect(r.ok, r.error).toBe(true)
    expect(integrity(s.deck, s.project, s.sidecar).ok).toBe(true)
    const deck = JSON.stringify(s.deck)
    expect(deck).toMatch(/gradFill|"gradient"/) // the dark panel's native gradient
    expect(deck).toMatch(/frr-pattern elbow/)
  })
  it('a process slide places one ring and numbered step per step, in order', async () => {
    const { resolvePlan } = await import('./design/plans')
    const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: g7(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
    const plan: any = { id: 'pr', objective: 'o', claim: 'Steps', composition: { kind: 'process' }, objects: [{ id: 'headline', kind: 'text', role: 'headline', text: 'Steps' },
      ...[1, 2, 3].flatMap((k) => [{ id: `t${k}`, kind: 'text', role: 'exhibit', text: ['Retrieve', 'Verify', 'Check'][k - 1], step: { k } }, { id: `b${k}`, kind: 'text', role: 'body', text: 'Words.', step: { k } }])] }
    const c = resolvePlan(s.project, plan)
    expect(c.problems, JSON.stringify(c.problems)).toEqual([])
    const r = s.exec({ kind: 'design.apply', design: c.design }, { actor: 'ai' })
    expect(r.ok, r.error).toBe(true)
  })
})

describe('Phosphor icons, regional maps, hub, stages and roadmap', () => {
  it('draws a Phosphor duotone icon as a soft fill under its line work, scaled from its 256 grid', async () => {
    const { ASSETS, iconMarks } = await import('./design/assets')
    ASSETS.set('icon:ph-test--duotone', { meta: { key: 'icon:ph-test--duotone', kind: 'icon', license: 'MIT', attribution: 'Phosphor', source_url: '', media_type: 'image/svg+xml' },
      svg: '<svg viewBox="0 0 256 256"><rect width="256" height="256" fill="none"/><polygon points="24 96 232 96 128 32" opacity="0.2"/><line x1="0" y1="0" x2="256" y2="256" fill="none" stroke="currentColor" stroke-width="16"/></svg>' })
    const m = iconMarks('icon:ph-test--duotone', { x: 0, y: 0, w: 32, h: 32 }, '#0E5468')!
    expect(m.map((x) => x.name)).toEqual(['frr-icon ph-test--duotone soft', 'frr-icon ph-test--duotone'])
    expect((m[1] as any).paths[0]).toEqual([[0, 0], [32, 32]]) // the invisible 256 frame is skipped, the line scaled
    expect((m[1] as any).width).toBeCloseTo(16 * (32 / 256) * 0.95, 5)
  })
  it('draws a regional map from ISO 3166-2 shapes, the focus region in the structure colour', async () => {
    const { ASSETS, mapMarks } = await import('./design/assets')
    ASSETS.set('regions:ZZ', { meta: { key: 'regions:ZZ', kind: 'regions', license: 'MIT', attribution: '', source_url: '', media_type: 'image/svg+xml' },
      svg: '<svg><path d="M0,0 100,0 100,100 0,100Z" iso_3166_2="ZZ-AA" name_en="Alpha"/><path d="M100,0 200,0 200,100 100,100Z" iso_3166_2="ZZ-BB" name_en="Beta"/></svg>' })
    const m = mapMarks({ view: [0, 0, 1, 1], country: 'ZZ', regions: [{ geo: 'ZZ-AA', tone: 'focus' }], labels: [{ lon: 0, lat: 0, geo: 'ZZ-AA', text: 'Alpha' }] }, { x: 0, y: 0, w: 400, h: 200 }, L)!
    expect((m.find((x) => x.name === 'frr-map ZZ-AA') as any).fill).toBe(L.color.navy)
    expect(m.some((x) => x.name === 'frr-map label Alpha')).toBe(true)
  })
  it('lays out hub, stages and roadmap slides that build and pass integrity', async () => {
    const { resolvePlan } = await import('./design/plans')
    const plans: any[] = [
      { id: 'hb', objective: 'o', claim: 'Levers', composition: { kind: 'hub' }, objects: [{ id: 'headline', kind: 'text', role: 'headline', text: 'Levers' }, { id: 'c', kind: 'text', role: 'exhibit', text: 'Centre', spoke: { k: 0 } },
        ...[1, 2, 3].flatMap((k) => [{ id: `t${k}`, kind: 'text', role: 'exhibit', text: ['Growth', 'Rates', 'Balance'][k - 1], spoke: { k } }, { id: `b${k}`, kind: 'text', role: 'body', text: 'Words.', spoke: { k } }])] },
      { id: 'st', objective: 'o', claim: 'Stages', composition: { kind: 'stages', params: { curve: 'rise-fall' } }, objects: [{ id: 'headline', kind: 'text', role: 'headline', text: 'Stages' },
        ...[1, 2].flatMap((k) => [{ id: `s${k}`, kind: 'text', role: 'exhibit', text: ['Rise', 'Fall'][k - 1], step: { k } }, { id: `r${k}`, kind: 'text', role: 'lead', text: { lead: 'Debt.', text: 'Words' }, step: { k } }])] },
      { id: 'rm', objective: 'o', claim: 'Roadmap', composition: { kind: 'roadmap', params: { periods: ['2026', '2027', '2028'] } }, objects: [{ id: 'headline', kind: 'text', role: 'headline', text: 'Roadmap' },
        { id: 'p1', kind: 'text', role: 'exhibit', text: 'Plan', step: { k: 1 } }, { id: 'a', kind: 'text', role: 'body', text: 'Review', task: { row: 1, from: 0, to: 1 } }, { id: 'b', kind: 'text', role: 'body', text: 'Reform', task: { row: 2, from: 1, to: 2 } }] },
    ]
    for (const plan of plans) {
      const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: P(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
      const c = resolvePlan(s.project, plan)
      expect(c.problems, `${plan.id}: ${JSON.stringify(c.problems)}`).toEqual([])
      const r = s.exec({ kind: 'design.apply', design: c.design }, { actor: 'ai' })
      expect(r.ok, `${plan.id}: ${r.error}`).toBe(true)
      expect(integrity(s.deck, s.project, s.sidecar).ok).toBe(true)
    }
  })
})

describe('detail pass: phases on lines, units folded into exhibit titles, large matrix figures', () => {
  it('writes named phases over a designed line chart', () => {
    const p = structuredClone(fixture) as unknown as Project, s = S('line', { datasets: ['ds.fr.deficit', 'ds.de.deficit'], transform: 'none' })
    const m = layout(p, s, check(p, s), { w: 900, h: 420 }, st({ phases: [{ from: '2020', to: '2021', label: 'Pandemic' }, { from: '2022', to: '2025', label: 'Recovery' }] }))
    expect(m.filter((x) => /^frr-phase \d$/.test(x.name)).map((x) => (x as any).text)).toEqual(['Pandemic', 'Recovery'])
    expect(m.some((x) => x.name === 'frr-phase edge 1')).toBe(true)
  })
  it('folds a unit into its exhibit title on one line and builds no element for it', async () => {
    const { resolvePlan } = await import('./design/plans')
    const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: P(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
    const plan: any = { id: 'u', objective: 'o', claim: 'c', composition: { kind: 'columns', params: { columns: [{ span: 12, slots: ['ex', 'u', 'm'] }] } },
      objects: [{ id: 'headline', kind: 'text', role: 'headline', text: 'Head' }, { id: 'ex', kind: 'text', role: 'exhibit', slot: 'ex', text: 'Debt' }, { id: 'un', kind: 'text', role: 'unit', slot: 'u', text: '% of GDP' },
        { id: 'm', kind: 'viz', role: 'primary', slot: 'm', request: { intent: 'trend', family: 'line', datasets: ['ds.fr.debt'] } }, { id: 'source', kind: 'text', role: 'source', text: 'Source: test' }] }
    const c = resolvePlan(s.project, plan)
    expect(s.exec({ kind: 'design.apply', design: c.design }, { actor: 'ai' }).ok).toBe(true)
    const els = s.sidecar.designs![Object.keys(s.sidecar.designs!)[0]!]!.elements as Record<string, string>
    expect(els.un).toBeUndefined()
    expect(JSON.stringify(s.deck)).toContain(', % of GDP')
  })
})

describe('rule: figures on dark backgrounds use a light accent', () => {
  it('sets dark-page figures in a light blue (relative luminance at least 0.4)', async () => {
    const { darkLanguage, languageOf: lo, registerIdentity, lightAccentOf } = await import('./design/language')
    const id = registerIdentity({ id: 'test-light-on-dark', primary: '#22325C' }), D = lo(darkLanguage(id))
    const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i]!, 0)
    expect(lum(D.type.hero.color)).toBeGreaterThanOrEqual(0.4)
    expect(lum(lightAccentOf('#22325C'))).toBeGreaterThanOrEqual(0.4)
  })
})

describe('full library pass: pyramid, contents, numbered columns, caveat tag', () => {
  const mk = (kind: string, params: any = {}): any => ({ id: kind, objective: 'o', claim: 'c', composition: { kind, params }, objects: [{ id: 'headline', kind: 'text', role: 'headline', text: 'Head' }, ...['Growth', 'Rates', 'Debt'].map((t, i) => ({ id: `s${i}`, kind: 'text', role: 'exhibit', text: t, step: { k: i + 1 } }))] })
  it('builds each layout, and refuses figures in a tag', async () => {
    const { resolvePlan } = await import('./design/plans')
    for (const plan of [mk('pyramid', { tag: 'Illustrative' }), mk('contents', { current: 2 }), mk('numbered')]) {
      const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: P(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
      const c = resolvePlan(s.project, plan)
      expect(c.problems).toEqual([])
      const r = s.exec({ kind: 'design.apply', design: c.design }, { actor: 'ai' })
      expect(r.ok, r.error).toBe(true)
      expect(integrity(s.deck, s.project, s.sidecar).ok).toBe(true)
    }
    const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: P(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
    expect(resolvePlan(s.project, mk('pyramid', { tag: 'Up 5%' })).problems.join()).toMatch(/words only/)
    expect(resolvePlan(s.project, mk('network', { links: [{ from: 'a', to: 'b', label: 'pays 12%' }] })).problems.join()).toMatch(/link label carries words only/)
  })
})

describe('stacked area, then-and-now scatter, driver tree', () => {
  it('each builds in a saved slide and integrity checks its values', async () => {
    const { resolvePlan } = await import('./design/plans')
    const base = (id: string, o: any[], kind = 'columns', params: any = { columns: [{ span: 12, slots: ['m'] }] }): any => ({ id, objective: 'o', claim: 'c', composition: { kind, params }, objects: [{ id: 'headline', kind: 'text', role: 'headline', text: 'Head' }, ...o] })
    const viz = (draw: any, request: any) => ({ id: 'm', kind: 'viz', role: 'primary', slot: 'm', draw, request })
    const plans = [base('a', [viz({ form: 'area' }, { intent: 'composition', family: 'column', subtype: 'stacked', datasets: ids })]),
      base('q', [viz({ form: 'quadrant' }, { intent: 'change', family: 'dumbbell', between: ['2022', '2025'], datasets: ['ds.fr.debt', 'ds.de.debt'] })]),
      base('t', [{ id: 'r', kind: 'text', role: 'body', text: 'Debt', branch: { id: 'r' } }, { id: 'x', kind: 'text', role: 'body', text: 'Growth', branch: { id: 'x', parent: 'r' } }], 'tree', {})]
    for (const plan of plans) {
      const s = await Store.fromBundle({ schema: BUNDLE_SCHEMA, project: P(), sidecar: { schema: 'frr-sidecar/1', bindings: {} }, journal: [], threads: {}, deck: null })
      const c = resolvePlan(s.project, plan)
      expect(c.problems).toEqual([])
      const r = s.exec({ kind: 'design.apply', design: c.design }, { actor: 'ai' })
      expect(r.ok, r.error).toBe(true)
      const ig = integrity(s.deck, s.project, s.sidecar)
      expect(ig.ok, ig.mismatch.join()).toBe(true)
      if (plan.id !== 't') expect(ig.points).toBe(plan.id === 'a' ? 20 : 4)
    }
  })
})
