import { describe, expect, it } from 'vitest'
import { composeLayout as compose } from './design/compose'

const T = (id: string, role: string, text: string, k: any = {}) => ({ id, kind: 'text', role, text: { text }, ...k })
const D = (kind: string, objects: any[], params: any = {}, language = 'atlas') => ({ schema: 'frr-design/1', id: 'd', objective: 'x', claim: { text: 'x' }, audience: 'executive', density: 'low', profile: 'institutional', language, rationale: [], layout: { family: 'composed', params: {}, composition: { kind, params } }, objects: [T('headline', 'headline', 'A short title'), ...objects] }) as any
const m: any = { measure: (t: string, f: any) => t.length * f.fontSizePx * 0.5, metrics: (f: any) => ({ lineHeight: f.fontSizePx * 1.2 }) }
const run = (d: any) => { return compose(d, m) as any }
const steps = (n: number) => Array.from({ length: n }, (_, i) => [T(`t${i}`, 'exhibit', 'Title', { step: { k: i + 1 } }), T(`b${i}`, 'body', 'Some words here.', { step: { k: i + 1 } })]).flat()

describe('pages learned from references', () => {
  it('path: four coloured segments, and a note when there are not four steps', () => {
    const L = run(D('path', steps(4)))
    expect(L.decor.filter((x: any) => /^path-\d$/.test(x.id))).toHaveLength(4)
    expect(run(D('path', steps(3))).notes.join()).toMatch(/four steps/)
  })
  it('network: draws each link and reports a missing actor', () => {
    const acts = [T('a', 'body', 'A', { spot: { id: 'a', x: 0, y: 0 } }), T('b', 'body', 'B', { spot: { id: 'b', x: 1, y: 0 } })]
    expect(run(D('network', acts, { links: [{ from: 'a', to: 'b', label: 'pays' }] })).decor.some((x: any) => x.id === 'net-link-0')).toBe(true)
    expect(run(D('network', acts, { links: [{ from: 'a', to: 'z' }] })).notes.join()).toMatch(/missing actor/)
  })
  it('levers: one numbered disc per step', () => {
    expect(run(D('levers', steps(5))).decor.filter((x: any) => /^lever-/.test(x.id))).toHaveLength(5)
  })
})

describe('rules for every page', () => {
  const lead = (id: string) => ({ id, kind: 'text', role: 'lead', slot: id, text: { lead: 'Key phrase.', text: 'A short claim.' } })
  it('numbers content pages with a live field, and not covers', () => {
    expect(run(D('path', steps(4), { page: 3 })).decor.find((x: any) => x.id === 'page-number')?.field).toBe('slidenum')
    expect(run(D('levers', steps(4), { page: 3 })).decor.some((x: any) => x.id === 'page-number')).toBe(false)
  })
  it('sets the claims of a full panel large, with no rules between them', () => {
    const d = D('columns', [T('a', 'body', 'Words', { slot: 'a' }), lead('l1'), lead('l2')], { columns: [{ span: 8, slots: ['a'] }, { span: 4, slots: ['l1', 'l2'], tint: true }] })
    const L = run(d)
    if (L.decor.some((x: any) => x.id.startsWith('col-tint') && x.box.h === 720)) expect(d.objects.find((o: any) => o.id === 'l1').__pt).toBeGreaterThanOrEqual(16)
    else throw new Error('the base language has no full panel')
    expect(L.decor.some((x: any) => x.id.startsWith('lead-rule'))).toBe(false)
  })
  it('gives countries their flags unless the plan says no', async () => {
    const { withFlags } = await import('./design/plans')
    const p: any = { datasets: { 'ds.fr.x': { geo: 'FR' }, 'ds.it.x': { geo: 'IT' }, 'ds.ea.x': { geo: 'EA20' } } }
    const go = (datasets: string[], draw?: any) => (withFlags(p, { objects: [{ id: 'm', kind: 'viz', request: { datasets }, ...(draw ? { draw } : {}) }] } as any).objects[0] as any).draw?.flags
    expect(go(['ds.fr.x', 'ds.it.x'])).toBe(true)
    expect(go(['ds.fr.x', 'ds.it.x'], { flags: false })).toBe(false)
    expect(go(['ds.fr.x', 'ds.ea.x'])).toBeUndefined()
    expect(go(['ds.fr.x'])).toBeUndefined()
  })
})

describe('map fitting', () => {
  it('contain keeps every corner of the view inside the box', async () => {
    const { projector } = await import('./design/assets')
    const box = { x: 0, y: 0, w: 1000, h: 500 }, v: any = [-170, -30, 170, 74], at = projector(v, box, 'contain')
    for (const [lon, lat] of [[-170, 74], [170, 74], [-170, -30], [170, -30]] as const) { const [x, y] = at(lon, lat); expect(x).toBeGreaterThanOrEqual(-0.01); expect(x).toBeLessThanOrEqual(1000.01); expect(y).toBeGreaterThanOrEqual(-0.01); expect(y).toBeLessThanOrEqual(500.01) }
  })
})

describe('quarter wheel', () => {
  const objs = (on: boolean) => [T('g', 'exhibit', 'Group', { wheel: { group: 1 } }), ...[1, 2].flatMap((s) => [T(`c${s}`, 'body', 'Category', { wheel: { group: 1, sector: s } }), ...[1, 2].map((r) => T(`x${s}${r}`, 'body', 'Do it', { wheel: { group: 1, sector: s, ring: r, ...(on && r === 1 ? { on: true } : {}) } }))])]
  it('draws every cell, turns its text along its ray and keeps it on the page', () => {
    const d = D('wheel', objs(false)), L = run(d)
    expect(L.decor.filter((x: any) => x.id.startsWith('wheel-cell'))).toHaveLength(4)
    for (const o of d.objects.filter((q: any) => q.wheel)) { expect(typeof o.__rot).toBe('number'); const b = L.boxes[o.id]; expect(b.x).toBeGreaterThan(0); expect(b.x + b.w).toBeLessThan(1280) }
  })
  it('outlines the chosen cells with one line', () => {
    const o = run(D('wheel', objs(true), { highlight: true })).decor.find((x: any) => x.id === 'wheel-outline')
    expect(o.marks[0].paths).toHaveLength(6) // two outer and two inner arcs, and only the two outside edges
  })
})

describe('placing cards on maps', () => {
  it('finds a place for seven crowded points with no card over another, over the title, or off the area', async () => {
    const { placeCards } = await import('./design/place')
    const pts: [number, number][] = [[400, 215], [405, 275], [718, 230], [731, 250], [757, 238], [765, 268], [1170, 290]], avoid: any[] = [[46, 420, 400, 200]]
    const got = placeCards(pts, { w: 212, h: 84, area: [56, 24, 1178, 630], clear: 34, avoid })
    expect(got.every(Boolean)).toBe(true)
    const rs = got.map((q) => [q![0], q![1], 212, 84]), hit = (a: number[], b: number[]) => a[0]! < b[0]! + b[2]! && a[0]! + a[2]! > b[0]! && a[1]! < b[1]! + b[3]! && a[1]! + a[3]! > b[1]!
    rs.forEach((r, i) => { expect(hit(r, avoid[0])).toBe(false); expect(r[0]!).toBeGreaterThanOrEqual(56); expect(r[0]! + 212).toBeLessThanOrEqual(1234); rs.forEach((q, j) => { if (i < j) expect(hit(r, q)).toBe(false) }) })
  })
})

describe('page layouts with other counts and longer words', () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => ['plan', 'review', 'responsibility', 'cost', 'market'][i % 5]).join(' ')
  const inside = (L: any, ids: string[]) => ids.forEach((id) => { const b = L.boxes[id]; expect(b, id).toBeTruthy(); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.w, id).toBeLessThanOrEqual(1281); expect(b.y + b.h, id).toBeLessThanOrEqual(725) })
  for (const n of [3, 4, 5, 6]) for (const len of [4, 16]) it(`process and hub: ${n} items of ${len} words`, () => {
    const st = Array.from({ length: n }, (_, i) => [T(`t${i}`, 'exhibit', words(2), { step: { k: i + 1 } }), T(`b${i}`, 'body', words(len), { step: { k: i + 1 } })]).flat()
    inside(run(D('process', st)), st.map((o) => o.id))
    const sp = [T('c', 'exhibit', 'Centre', { spoke: { k: 0 } }), ...Array.from({ length: n }, (_, i) => [T(`t${i}`, 'exhibit', words(2), { spoke: { k: i + 1 } }), T(`b${i}`, 'body', words(Math.min(10, len)), { spoke: { k: i + 1 } })]).flat()]
    const L = run(D('hub', sp)); inside(L, sp.map((o) => o.id))
    const cards = L.decor.filter((x: any) => x.id.startsWith('hub-card-')).map((x: any) => x.box), discs = L.decor.filter((x: any) => /^(hub-sat|disc-hub-sat)/.test(x.id)).map((x: any) => x.box)
    const hit = (a: any, b: any) => a.x < b.x + b.w - 1 && a.x + a.w > b.x + 1 && a.y < b.y + b.h - 1 && a.y + a.h > b.y + 1
    if (L.notes.some((q: string) => /hub cards overlap/.test(q))) { expect(n >= 5 && len > 4, 'reported only when it is crowded').toBe(true); return }
    cards.forEach((c: any, i: number) => { discs.forEach((q: any) => expect(hit(c, q), `card ${i} on a disc, ${n} items`).toBe(false)); cards.forEach((q: any, j: number) => { if (i < j) expect(hit(c, q), `cards ${i},${j}, ${n} items`).toBe(false) }) })
  })
  for (const rows of [3, 8]) it(`roadmap: ${rows} rows`, () => {
    const t = Array.from({ length: rows }, (_, i) => T(`r${i}`, 'body', words(4), { task: { row: i + 1, from: i % 3, to: (i % 3) + 2 } }))
    inside(run(D('roadmap', t, { periods: ['A', 'B', 'C', 'D', 'E', 'F'] })), t.map((o) => o.id))
  })
})

describe('section opener', () => {
  it('sets the number, keeps the title in the field and asks for a photograph', () => {
    const L = run(D('section', [], { number: 3 }))
    expect(L.decor.find((x: any) => x.id === 'section-number').text).toBe('3')
    expect(L.boxes.headline.x + L.boxes.headline.w).toBeLessThan(1280 * 0.47)
    expect(L.notes.join()).toMatch(/photograph/)
  })
})

describe('agenda, big figures and questions with other counts', () => {
  for (const n of [3, 4, 5, 6]) it(`${n} items`, () => {
    const st = Array.from({ length: n }, (_, i) => [T(`t${i}`, 'exhibit', 'A longer title here', { step: { k: i + 1 } }), T(`b${i}`, 'body', 'A question of about eight words for the reader?', { step: { k: i + 1 } })]).flat()
    for (const [kind, objs] of [['questions', [T('core', 'exhibit', 'The centre'), ...st]], ['agendalist', st.filter((o) => o.role === 'exhibit')]] as const) {
      const L = run(D(kind, objs as any, {}, kind === 'agendalist' ? 'atlas~dark' : 'atlas'))
      if (L.notes.some((q: string) => /overlap/.test(q))) { expect(n).toBeGreaterThanOrEqual(6); continue }
      for (const o of objs) { const b = L.boxes[o.id]; expect(b, o.id).toBeTruthy(); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.w).toBeLessThanOrEqual(1281); expect(b.y + b.h).toBeLessThanOrEqual(722) }
    }
    const kp = Array.from({ length: n }, (_, i) => ({ id: `k${i}`, kind: 'kpi', variant: 'stat', value: { text: i ? '2.2%' : '1,115.7%' }, label: 'A label', context: { text: 'Some words.' } }))
    const L = run(D('figures', kp, {}, 'atlas~dark')), ys = kp.map((k) => L.boxes[k.id].y)
    ys.forEach((y, i) => { if (i) expect(y - ys[i - 1]).toBeGreaterThan(60) })
  })
})

describe('honeycomb, funnel and risers with other counts', () => {
  const mk = (n: number, len: number) => Array.from({ length: n }, (_, i) => [T(`t${i}`, 'exhibit', 'A short title', { step: { k: i + 1 } }), T(`b${i}`, 'body', Array.from({ length: len }, () => 'reform').join(' '), { step: { k: i + 1 } })]).flat()
  for (const [kind, ns] of [['hexes', [2, 3, 4, 5, 6]], ['funnel', [3, 4, 5]], ['risers', [2, 3, 4]]] as const) for (const n of ns) for (const len of [4, 14]) it(`${kind}: ${n} items of ${len} words`, () => {
    const objs = mk(n, len), L = run(D(kind, objs, {}))
    if (L.notes.length) { expect(len, L.notes.join()).toBe(14); return } // a crowded page is reported
    for (const o of objs) { const b = L.boxes[o.id]; expect(b, o.id).toBeTruthy(); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.w).toBeLessThanOrEqual(1281); expect(b.y).toBeGreaterThanOrEqual(0); expect(b.y + b.h, o.id).toBeLessThanOrEqual(724) }
    const hit = (a: any, b: any) => a.x < b.x + b.w - 2 && a.x + a.w > b.x + 2 && a.y < b.y + b.h - 4 && a.y + a.h > b.y + 4
    objs.forEach((o, i) => objs.forEach((q, j) => { if (i < j) expect(hit(L.boxes[o.id], L.boxes[q.id]), `${o.id} on ${q.id}`).toBe(false) }))
  })
})
