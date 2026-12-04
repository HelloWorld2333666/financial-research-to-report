// Stage 4 (first step): slide plans written by the design model, resolved into frr-design/1.
//
// A plan is a SlideDesign in JSON with two differences: text never contains a typed figure, only tokens that the
// evidence Writer resolves, and a chart is a request (intent, family, datasets, periods) that the recommender turns into
// a valid frr-viz spec. Everything else (objects, slots, cells, composition, language) is the existing design vocabulary,
// and the result goes through validateDesign like any other design.
//
// Tokens:
//   {{num ds.xx.metric 2026 [long] [signed] [abs]}}   a dataset value
//   {{change ds.xx.metric 2023 2026}}                  end − start (pp for percentages)
//   {{gap ds.a ds.b 2026 [long]}}                       a − b at one period
//   {{spread ds.a ds.b 2026}}                           (a − b) × 100 in bp
//   {{ev ev.some.id}}                                   a sourced figure outside the datasets
//   {{fact ev.some.id}}                                 a sourced text fact (rating / outlook), written as recorded
import type { Project } from '../types'
import { recommend, type Intent } from '../recommend'
import type { VizSpec } from '../viz'
import { Writer } from './insight'
import { DESIGN_SCHEMA, newDesignId, validateDesign, type Composition, type DesignObject, type DesignText, type SlideDesign } from './spec'
import type { DesignCandidate } from './planner'
import { assetKeys, credits } from './assets'

export interface VizRequest { intent: Intent; family: string; subtype?: 'stacked' | 'percent'; accept?: string[]; datasets: string[]; at?: string; between?: [string, string]; title?: string; from?: string; to?: string; evidence?: string[]; params?: { years?: number; rates?: number[]; growth?: number[] } }
type PlanText = string | { text: string; lead?: string }
export interface PlanObject { id: string; kind: 'text' | 'kpi' | 'viz' | 'shape' | 'image' | 'map'; text?: PlanText; items?: PlanText[]; value?: string; context?: PlanText; request?: VizRequest; [k: string]: unknown }
export interface Plan { id: string; label?: string; objective: string; claim: string; language?: string; tone?: 'light' | 'dark'; density?: 'low' | 'medium' | 'high'; /** its place in the deck (set by the build): shown at the foot as a live slide number */ page?: number; composition: Composition; objects: PlanObject[]; rationale?: string[] }

import { darkLanguage } from './language'

const TOKEN = /\{\{\s*(num|change|gap|spread|ev|fact)\s+([^}]*?)\s*\}\}/g

function fill(w: Writer, s: string): string {
  return s.replace(TOKEN, (_m, op: string, args: string) => {
    const a = args.split(/\s+/), has = (k: string) => a.includes(k)
    if (op === 'num') return w.num(a[0]!, a[1]!, { long: has('long'), signed: has('signed'), abs: has('abs') })
    if (op === 'change') return w.change(a[0]!, a[1]!, a[2]!, { abs: has('abs') })
    if (op === 'gap') return w.gap(a[0]!, a[1]!, a[2]!, { long: has('long') })
    if (op === 'spread') return w.spread(a[0]!, a[1]!, a[2]!)
    if (op === 'fact') return w.fact(a[0]!)
    return w.ev(a[0]!, { long: has('long') })
  })
}
/** Typographic apostrophes, before any token is filled (a quoted fact keeps its own characters). */
const curly = (s: string) => s.replace(/([A-Za-z])'(?=[A-Za-z])/g, '$1’')
const text = (w: Writer, t: PlanText): DesignText => {
  const s = typeof t === 'string' ? { text: t } : t
  const out = w.text(fill(w, curly(s.text)))
  return s.lead ? { ...out, lead: curly(s.lead) } : out
}

function vizFor(p: Project, r: VizRequest): VizSpec {
  const rec = recommend(p, { intent: r.intent, datasets: r.datasets, ...(r.at ? { at: r.at } : {}), ...(r.between ? { between: r.between } : {}), ...(r.title ? { title: r.title } : {}), ...(r.evidence ? { evidence: r.evidence } : {}), ...(r.params ? { params: r.params } : {}) })
  // `subtype` picks stacked or 100% stacked; `accept` keeps named warnings the plan has answered (a designed waterfall
  // breaks its axis for small steps, so it may accept `small_steps`); any other warning still refuses the request
  const ok = (x: (typeof rec.candidates)[number]) => x.state === 'valid' || (x.state === 'warning' && !!r.accept?.length && x.warnings.every((f) => r.accept!.includes(f.code)))
  const sub = r.subtype ?? (r.family === 'column' && r.intent === 'composition' ? 'stacked' : undefined)
  const c0 = rec.candidates.find((x) => x.family === r.family && x.subtype === sub && ok(x) && x.spec)
  const c = c0 && c0.state === 'warning' ? { ...c0, spec: { ...c0.spec!, accepted_warnings: c0.warnings.map((f) => f.code) } } : c0
  if (!c?.spec) {
    const why = rec.error ?? rec.candidates.filter((x) => x.family === r.family).map((x) => x.refused ?? x.invalid?.reason ?? x.warnings.map((f) => f.reason).join(', ') ?? x.state).join('; ')
    throw new Error(`no valid ${r.family} for ${r.intent} of ${r.datasets.join(', ')}${why ? ` (${why})` : ''}`)
  }
  return r.from || r.to ? { ...c.spec, view: { ...c.spec.view, ...(r.from ? { from: r.from } : {}), ...(r.to ? { to: r.to } : {}) } } : c.spec
}

/** The assets a plan uses (pictures, maps, flags, icons): load them with prepareAssets before resolving. */
/** Countries carry their flags (rule): a chart whose every entity is a country, and which compares two or more, shows them
 *  unless the plan says `flags: false`. */
export function withFlags(p: Project, plan: Plan): Plan {
  return { ...plan, objects: (plan.objects ?? []).map((o) => {
    const ids = o.request?.datasets ?? [], ds = ids.map((x) => p.datasets[x]), draw = (o as any).draw
    if (o.kind !== 'viz' || draw?.flags !== undefined || (o as any).cell || draw?.mini || draw?.spark) return o
    const geos = new Set(ds.map((x) => x?.geo?.toUpperCase()))
    return geos.size > 1 && [...geos].every((x) => /^[A-Z]{2}$/.test(x ?? '') && x !== 'EA') ? { ...o, draw: { ...draw, flags: true } } : o
  }) }
}
export const planAssets = (p: Project, plan0: Plan, plan = withFlags(p, plan0)) => assetKeys(plan.objects, (ds) => p.datasets[ds]?.geo)

export function resolvePlan(p: Project, plan: Plan): DesignCandidate {
  const w = new Writer(p)
  plan = withFlags(p, plan)
  // photographs, logos and map geometry are credited in the source line (licences and authors from the asset library)
  const credit = credits(planAssets(p, plan))
  if (credit) plan = { ...plan, objects: plan.objects.map((o) => (o.kind === 'text' && (o as any).role === 'source' && typeof o.text === 'string' && !o.text.includes(credit) ? { ...o, text: `${o.text.replace(/\.?\s*$/, '.')} Visuals: ${credit}.` } : o)) }
  // every chart has a title of its own (rule): one a plan left untitled takes its view's words and unit
  if (plan.composition?.kind === 'columns') {
    const out: PlanObject[] = [], cols = plan.composition.params?.columns ?? []
    for (const o of plan.objects) {
      const col = cols.find((c) => c.slots.includes((o as any).slot)), seq = col ? col.slots.flatMap((sl) => plan.objects.filter((q) => (q as any).slot === sl)) : []
      const at = seq.indexOf(o), prev = seq.slice(0, Math.max(0, at)).reverse().find((q) => q.kind === 'viz' || (q.kind === 'text' && ['exhibit', 'label'].includes((q as any).role)))
      if (o.kind === 'viz' && col && !(o as any).cell && !(prev && prev.kind === 'text') && !(o.request?.datasets ?? []).some((x) => !p.datasets[x])) {
        const ds0 = p.datasets[o.request!.datasets[0] ?? ''], words = (ds0?.title.split(' · ').slice(1).join(' · ') ?? '').replace(/[,:]?\s*\S*\d.*$/, '')
        if (words) out.push({ id: `${o.id}-title`, kind: 'text', role: 'exhibit', slot: (o as any).slot, text: words.charAt(0).toUpperCase() + words.slice(1) }, ...(ds0!.unit && !/\d/.test(ds0!.unit) ? [{ id: `${o.id}-unit`, kind: 'text' as const, role: 'unit', slot: (o as any).slot, text: ds0!.unit }] : []))
      }
      out.push(o)
    }
    plan = { ...plan, objects: out }
  }
  // a photograph is always credited (rule): a page with no source line gets one
  if (credit && !plan.objects.some((o) => o.kind === 'text' && (o as any).role === 'source')) plan = { ...plan, objects: [...plan.objects, { id: 'credit-source', kind: 'text', role: 'source', text: `Visuals: ${credit}.` }] }
  const objects: DesignObject[] = plan.objects.map((o) => {
    const { request, text: t, items, value, context, ...rest } = o
    if (o.kind === 'text') return { ...rest, text: text(w, t ?? ''), ...(items ? { items: items.map((x) => text(w, x)) } : {}) } as DesignObject
    if (o.kind === 'kpi' && typeof (rest as any).label === 'string' && /\{\{/.test((rest as any).label)) throw new Error(`${o.id}: a KPI label takes words only; put figures in its value or context`)
    if (o.kind === 'kpi') return { ...rest, value: text(w, value ?? ''), ...(context ? { context: text(w, context) } : {}) } as DesignObject
    if (o.kind === 'viz') return { ...rest, viz: vizFor(p, request!) } as DesignObject
    return rest as DesignObject
  })
  const d: SlideDesign = { schema: DESIGN_SCHEMA, id: newDesignId(), objective: plan.objective, claim: text(w, plan.claim), audience: 'executive', density: plan.density ?? 'high',
    layout: { family: 'composed', params: {}, composition: plan.page ? { ...plan.composition, params: { ...plan.composition.params, page: plan.page } } : plan.composition }, profile: 'institutional', language: plan.tone === 'dark' ? darkLanguage(plan.language ?? p.identity?.id ?? 'atlas') : plan.language ?? p.identity?.id ?? 'atlas', objects, rationale: plan.rationale ?? [],
    ...(w.derivations.length ? { derivations: [...w.derivations] } : {}) }
  return { label: plan.label ?? plan.id, design: d, problems: validateDesign(p, d) }
}
