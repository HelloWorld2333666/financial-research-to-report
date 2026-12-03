// Guard against layouts that only suit the decks they were made on: every page composition with counts, word lengths, titles and
// identities it was not tuned on. Text stays on the page, does not collide, reads on what is under it; a page that cannot hold
// its content says so in its notes.
import { describe, expect, it } from 'vitest'
import { composeLayout } from './design/compose'

const VOC = ['river', 'teamwork', 'the', 'schools', 'responsibility', 'energy', 'and', 'customers', 'a', 'neighbourhood', 'trial', 'of']
const say = (n: number, s: number) => { const t = Array.from({ length: n }, (_, i) => VOC[(i * 5 + s * 7) % VOC.length]).join(' '); return t.charAt(0).toUpperCase() + t.slice(1) }
const T = (id: string, role: string, text: string, k: any = {}) => ({ id, kind: 'text', role, text: { text }, ...k })
const m: any = { measure: (t: string, f: any) => t.length * f.fontSizePx * (f.bold ? 0.53 : 0.49), metrics: (f: any) => ({ lineHeight: f.fontSizePx * 1.2 }) }
const steps = (n: number, w: number) => Array.from({ length: n }, (_, i) => [T(`t${i}`, 'exhibit', say(i % 2 ? 1 : 2, i), { step: { k: i + 1 } }), T(`b${i}`, 'body', say(w, i + 3), { step: { k: i + 1 } })]).flat()
const heads = (n: number) => steps(n, 1).filter((o) => o.role === 'exhibit')
const kpi = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `k${i}`, kind: 'kpi', variant: 'stat', value: { text: ['7%', '1,204.5', '−38.2%', '0.4'][i % 4] }, label: say(3, i), context: { text: say(5, i) } }))
// composition: [counts it is meant for, objects for a count and a word length, params]
const K: Record<string, [number[], (n: number, w: number) => any[], any?]> = {
  process: [[3, 4, 5, 6], steps], path: [[4], steps], numbered: [[3, 4, 5], steps], 'numbered:rows': [[3, 4, 5], steps, { rows: true }], levers: [[3, 4, 5, 6], (n) => heads(n)], agendalist: [[3, 4, 5, 6], (n) => heads(n)], contents: [[3, 4, 6], (n) => heads(n)],
  hexes: [[2, 3, 4, 5, 6], (n, w) => [T('core', 'exhibit', 'Core'), ...steps(n, w)]], funnel: [[3, 4, 5], steps], risers: [[2, 3, 4], steps], questions: [[3, 4, 5, 6], (n, w) => [T('core', 'exhibit', say(4, 1)), ...steps(n, w)]],
  hub: [[3, 4, 5, 6], (n, w) => [T('c', 'exhibit', 'Centre', { spoke: { k: 0 } }), ...Array.from({ length: n }, (_, i) => [T(`t${i}`, 'exhibit', say(1, i), { spoke: { k: i + 1 } }), T(`b${i}`, 'body', say(w, i), { spoke: { k: i + 1 } })]).flat()]],
  stages: [[3, 4, 5], (n, w) => Array.from({ length: n }, (_, i) => [T(`t${i}`, 'exhibit', say(1, i), { step: { k: i + 1 } }), ...[0, 1, 2].map((r) => ({ ...T(`r${i}${r}`, 'lead', say(Math.min(3, w), i + r), { step: { k: i + 1 } }), text: { lead: 'Item.', text: say(Math.min(2, w), i + r) } }))]).flat()],
  roadmap: [[3, 6, 8], (n) => Array.from({ length: n }, (_, i) => T(`r${i}`, 'body', say(3, i), { task: { row: i + 1, from: i % 3, to: (i % 3) + 2 } })), { periods: ['Q', 'R', 'S', 'U', 'V'] }],
  figures: [[3, 4, 6], (n) => kpi(n)], section: [[1], () => [T('s', 'standfirst', say(9, 2))], { number: 4 }],
  network: [[4], () => [['a', 0, 0], ['b', 1, 0], ['c', 0, 1], ['d', 1, 1]].map(([id, x, y], i) => T(String(id), 'body', say(2, i), { spot: { id, x, y } })), { links: [{ from: 'a', to: 'b', label: 'pays' }, { from: 'c', to: 'd', label: 'advises' }] }],
  wheel: [[6, 9], (n) => [1, 2, 3].flatMap((g) => [T(`g${g}`, 'exhibit', say(1, g), { wheel: { group: g } }), ...Array.from({ length: n / 3 }, (_, s) => [T(`c${g}${s}`, 'body', 'Topic', { wheel: { group: g, sector: s + 1 } }), ...[1, 2, 3].map((r) => T(`x${g}${s}${r}`, 'body', 'Try it', { wheel: { group: g, sector: s + 1, ring: r } }))]).flat()]), { rings: ['Near', 'Mid', 'Far'] }],
  tree: [[4, 6], (n) => [T('r', 'body', say(2, 0), { branch: { id: 'r' } }), ...Array.from({ length: n }, (_, i) => T(`n${i}`, 'body', say(2, i), { branch: { id: `n${i}`, parent: i < 2 ? 'r' : `n${i % 2}` } }))]],
  pyramid: [[3, 4], (n) => Array.from({ length: n }, (_, r) => Array.from({ length: r + 1 }, (_, i) => T(`p${r}${i}`, 'exhibit', say(1, r + i), { step: { k: r + 1 } }))).flat()],
}
const ROT = (o: any) => typeof o.__rot === 'number'
describe('every page layout with content it was not tuned on', () => {
  for (const [name, [counts, make, params]] of Object.entries(K)) it(name, () => {
    const bad = new Set<string>(), why = new Set<string>(); let reported = 0, runs = 0
    for (const n of counts) for (const w of [3, 8, 15]) for (const lang of ['atlas', 'burgundy', 'atlas~dark']) for (const title of [4, 13]) {
      const objects = [T('headline', 'headline', say(title, n)), ...structuredClone(make(n, w))], d: any = { schema: 'frr-design/1', id: 'd', objective: 'x', claim: { text: 'x' }, audience: 'executive', density: 'low', profile: 'institutional', language: lang, rationale: [], layout: { family: 'composed', params: {}, composition: { kind: name.split(':')[0], params: { ...(params ?? {}), tag: 'Illustrative' } } }, objects }
      const L: any = composeLayout(d, m); runs++
      if (L.notes.filter((q: string) => !/photograph|not loaded|large actor/.test(q)).length) { reported++; why.add(L.notes[0].replace(/\d+/g, '#')); continue }
      const at = `n=${n} w=${w} title=${title} ${lang}`
      const bx = objects.map((o: any) => ({ o, b: L.boxes[o.id] }))
      for (const { o, b } of bx) { if (!b) { bad.add(`missing ${o.id.replace(/\d+/g, '#')} ${at}`); continue } if (b.x < -1 || b.y < -1 || b.x + b.w > 1282 || b.y + b.h > 724) bad.add(`off page ${o.id.replace(/\d+/g, '#')} ${at}`) }
      for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) { const a = bx[i]!, c = bx[j]!; if (!a.b || !c.b || ROT(a.o) || ROT(c.o)) continue; if (Math.min(a.b.x + a.b.w, c.b.x + c.b.w) - Math.max(a.b.x, c.b.x) > 6 && Math.min(a.b.y + a.b.h, c.b.y + c.b.h) - Math.max(a.b.y, c.b.y) > 7) bad.add(`overlap ${a.o.id.replace(/\d+/g, '#')}/${c.o.id.replace(/\d+/g, '#')} ${at}`) }
    }
    const q = [...bad], kinds = [...new Set(q.map((x) => x.split(' n=')[0]))].map((k0) => `${k0}: ${q.filter((x) => x.startsWith(k0 + ' n=')).slice(0, 3).map((x) => x.slice(k0.length + 1)).join(' ; ')} (${q.filter((x) => x.startsWith(k0 + ' n=')).length})`)
    expect(kinds).toEqual([])
    expect(reported / runs, `${reported} of ${runs} refused: ${[...why].slice(0, 3).join(' | ')}`).toBeLessThan(0.55)
  })
})


describe('colours come from the identity', () => {
  it('no leftover blue in a warm identity, on any layout', async () => {
    const { registerIdentity } = (await import('./design/language')) as any
    if (registerIdentity) registerIdentity({ id: 'warm-test', base: 'atlas', primary: '#9A3B1E', type: 'serif' })
    const { languageOf } = await import('./design/language'), id = registerIdentity ? 'warm-test' : 'burgundy'
    expect(languageOf(id)).toBeTruthy()
    const blue = (h: unknown) => { if (typeof h !== 'string' || !/^#[0-9A-F]{6}$/i.test(h)) return false; const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return b! > r! + 24 && b! > g! }
    const found = new Set<string>()
    for (const tone of ['', '~dark']) for (const [name, [counts, make, params]] of Object.entries(K)) {
      const d: any = { schema: 'frr-design/1', id: 'd', objective: 'x', claim: { text: 'x' }, audience: 'executive', density: 'low', profile: 'institutional', language: id + tone, rationale: [], layout: { family: 'composed', params: {}, composition: { kind: name.split(':')[0], params: params ?? {} } }, objects: [T('headline', 'headline', 'A title'), ...structuredClone(make(counts[0]!, 4))] }
      const L: any = composeLayout(d, m)
      for (const x of L.decor) for (const c of [x.fill, x.color, x.stroke, ...(x.marks ?? []).flatMap((q: any) => [q.fill, q.stroke, q.color])]) if (blue(c)) found.add(`${name}${tone} ${x.id.replace(/\d+/g, '#')} ${c}`)
      for (const o of d.objects) if (blue(o.__color)) found.add(`${name}${tone} ${o.id} ${o.__color}`)
    }
    expect([...found]).toEqual([])
  })
})

describe('amber and brown identities stay clear', () => {
  it('pair ink blue with a saturated amber instead of mud', async () => {
    const { registerIdentity, languageOf } = (await import('./design/language')) as any, { chartPalette } = await import('./design/charts')
    for (const primary of ['#7A4A00', '#8B5E1A', '#B8860B']) {
      registerIdentity({ id: 'amb-test', base: 'atlas', primary, type: 'serif' })
      const c = chartPalette(languageOf('amb-test')), sat = (h: string) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return (Math.max(...v) - Math.min(...v)) / Math.max(...v) }
      expect(sat(c.accent)).toBeGreaterThan(0.85); expect(sat(c.focus)).toBeGreaterThan(0.85); expect(c.dark).toBe('#14233A')
    }
  })
})
