// frr-design/1 (PD1): a renderer-independent description of one slide's design. It sits between the research
// (Evidence Core, frr-viz/1 specs) and the editable deck:
//   findings → storyline → slide objective → layout plan (this) → editable GenOffice elements.
// It references evidence and datasets; it never holds dataset values. Every figure in its text carries a NumberRef
// to the evidence item or derivation it came from, and the validator below refuses a design that breaks that.
import type { Derivation, NumberRef, Project, TableSpec } from '../types'
import { assess, vizDatasets, type VizSpec } from '../viz'
import { figures, textNumbers } from '../evidence'
import { PROFILES } from './profiles'
import type { MapSpec, Treatment } from './assets'

export const DESIGN_SCHEMA = 'frr-design/1'
export type LayoutFamily = 'analytical_hero' | 'comparative' | 'executive_insight' | 'composed'
export const FAMILIES: LayoutFamily[] = ['analytical_hero', 'comparative', 'executive_insight', 'composed']

/** PD2: a composition arranges the slide's semantic objects in a visual language (compose.ts). */
export type CompositionKind = 'rail' | 'statement' | 'wide' | 'bands' | 'lead_panel'
  // Gate E: a declarative layout. The composition's params give the columns (12-column grid spans) and the slots
  // stacked in each; objects name their slot. New layouts are data (recipes.json), not code
  | 'columns'
  // Gate C (recipe R9): deck navigation, no evidence
  | 'agenda' | 'divider'
  // a cover or section opener over a picture or map: the art fills one side (or the whole slide) on the deep panel colour
  | 'cover'
  // a numbered process timeline (DESIGN-DEVICES D1): icon rings on a thick accent arrow, a title and text under each step
  | 'process'
  // a radial hub (template study): a central disc with satellites around it, each a numbered card; objects carry `spoke`
  | 'hub'
  // stage columns (template study): coloured stage headers, rows of words per stage, a conceptual curve across the stages
  | 'stages'
  // a roadmap (template study): phase headers with icons over a period grid, task bars spanning periods; objects carry `task`
  | 'roadmap'
  // learned from the full library pass: building blocks (rows of `step`, apex first), a contents page (serif numerals; the
  // current section lit), and serif-numbered columns
  // a driver tree: objects carry `branch` (root has no parent), drawn left to right
  | 'tree' | 'pyramid' | 'contents' | 'numbered'
  // a winding path of four steps (u05), a network of actors with a panel (u08), a dark numbered list over a photograph (u20)
  | 'path' | 'network' | 'levers'
  // a map as a section opener: a tall title over empty sea, callout cards on leaders (u13)
  | 'mapcover'
  // a section opener: a flat colour field with a large tone-on-tone numeral, a photograph filling the rest
  | 'section'
  // a dark agenda with outlined numbers and icons; a dark list of big figures beside a photograph; a central question with
  // icon discs and boxes around it
  | 'agendalist' | 'figures' | 'questions'
  // a honeycomb with texts on leaders; an inverted funnel with texts beside its bands; rising boxes along two named axes
  | 'hexes' | 'funnel' | 'risers' | 'petals' | 'ring' | 'loop'
  // a picture that is the argument: texts pinned by leaders to the parts of one large illustration
  | 'scene'
  // a quarter wheel (u14, u15): groups as the outer band, categories inside it, cells by ambition; a highlight greys the rest
  | 'wheel'
export const NAVIGATION: CompositionKind[] = ['agenda', 'divider']
export interface Composition {
  kind: CompositionKind
  params?: {
    side?: 'left' | 'right'; chartCols?: number; emphasis?: 'first' | 'even'
    /** rail (recipe R1): plain hairline, tinted full-height panel, or dark full-height panel (its objects onDark) */
    rail?: 'plain' | 'tinted' | 'dark'
    /** agenda/divider: the 0-based section being opened */
    current?: number
    /** the slide's place in the deck, shown at the foot as a live slide-number field (rule for every content page) */
    page?: number
    /** section: the number of the section being opened */
    number?: number
    /** columns: left to right, each a span of the 12-column grid and the slots stacked in it, top to bottom */
    columns?: { span: number; slots: string[]; /** true: a light panel; 'dark': a deep gradient panel, its text white and figures in the accent */ tint?: boolean | 'dark' }[]
    /** columns: a matrix slot's column widths (relative) and whether row 0 is a header */
    matrix?: { widths: number[]; header?: boolean; /** figures set large (a big-figure list) */ figure?: 'large' }
    /** columns: per-slot tables (overrides `matrix` for that slot) and their share of the free height (weight, default 1) */
    /** a matrix's figures large (a big-figure list: serif figures with their sentences beside them) */
    matrices?: Record<string, { widths: number[]; header?: boolean; weight?: number ; figure?: 'large' }>
    /** columns: the first column is a full-height colour field holding the title (split background) */
    split?: boolean
    /** columns: hairline dividers between analytical modules */
    dividers?: boolean
    /** columns: a diagram slot's grid and its edges (node ids); 'back' routes a feedback edge under the row */
    diagram?: { cols: number; rows: number; edges: { from: string; to: string; label?: string; back?: boolean }[] }
    /** risers: what the horizontal and the vertical direction mean (words only) */
    axes?: [string, string]
    /** wheel: the names of the rings, inner first (words only); highlight: only cells marked `on` keep their tone */
    rings?: string[]; highlight?: boolean; /** what the outline means, words only */ key?: string
    /** network: the arrows between actors (words only) */
    links?: { from: string; to: string; label?: string; both?: boolean }[]
    /** cover: where the art sits (right columns, or the full slide behind a faded left side) and how many columns it takes */
    art?: 'right' | 'full' | 'corner'; artCols?: number; /** a white cover page with a dark display title (u18, u19) */ paper?: boolean
    /** stages: the conceptual curve across the stages ('rise-fall' life cycle, 'rise', 'fall', 'cycle'; words only); roadmap: period labels */
    /** the name under a topic icon (`mark: icon:…` on the headline), words only */
    topic?: string
    /** the words before the flags of the countries covered, at the foot (image objects with `group: 'countries'`) */
    countries?: string
    /** a caveat under the title, words only ("Illustrative", "Not exhaustive") */
    tag?: string
    curve?: 'rise-fall' | 'rise' | 'fall' | 'cycle'; periods?: string[]
    /** columns: each column's first exhibit text on a deep chevron banner (u15), for a before/after or two-view comparison */
    banners?: boolean
    /** columns: an accent rule at the left of each lead (commentary) item */
    leadRules?: boolean
  }
  /** the recipe (recipes.json) this composition was built from, for the rationale and for retrieval feedback */
  recipe?: string
}
export type Density = 'low' | 'medium' | 'high'
export type Audience = 'executive' | 'analyst' | 'committee'

/** Knobs within a family. Ranges are checked by `validateDesign`; the layout engine reads them. */
export interface LayoutParams {
  /** analytical_hero: share of the content width given to the primary visual (0.55 to 1) */
  heroShare?: number
  /** analytical_hero: where the supporting observations go */
  support?: 'side' | 'below' | 'none'
  /** comparative: two visuals side by side, a chart with a table, or two visuals stacked */
  arrangement?: 'side_by_side' | 'chart_table' | 'stacked'
  /** comparative: share of the content width for the first object (0.4 to 0.7) */
  split?: number
  /** executive_insight: KPI cards in a row under the claim, or a column beside the narrative */
  kpiPlacement?: 'row' | 'column'
  /** where the takeaway sits: a band above the content, a line under it, or none */
  takeaway?: 'top' | 'bottom' | 'none'
}

/** Text with the evidence behind each figure in it. */
export interface DesignText { text: string; numbers?: NumberRef[]
  /** Gate E: a bold lead-in set before the text ("France rose." …); words only, never a figure */
  lead?: string }

export type TextRole = 'kicker' | 'title' | 'subtitle' | 'takeaway' | 'observations' | 'narrative' | 'caption' | 'source'
  // PD2 roles, styled by the visual language
  | 'section' | 'headline' | 'standfirst' | 'label' | 'note' | 'body'
  // Gate E: an exhibit title stating a finding, its unit line, commentary with bold lead-ins, the closing "so what", a matrix cell
  | 'exhibit' | 'unit' | 'lead' | 'conclusion' | 'cell'
export type DesignObject =
  | { id: string; kind: 'text'; role: TextRole; text: DesignText; items?: DesignText[]; group?: string; tone?: 'onDark'; accent?: 'gold' | 'muted' | 'focus' | 'ink' } & Placed
  /** a chart; `viz` is a frr-viz/1 spec (the visual's meaning); `emphasis` is styling only (the dataset drawn in the focus colour) */
  | { id: string; kind: 'viz'; role: 'primary' | 'secondary'; viz: VizSpec; emphasis?: string; group?: string; draw?: ChartDraw } & Placed
  | { id: string; kind: 'table'; role: 'primary' | 'secondary'; table: TableSpec }
  /** a KPI callout: one bound figure, what it measures (with its unit), and optional bound context */
  | { id: string; kind: 'kpi'; role: 'kpi'; value: DesignText; label: string; context?: DesignText; variant?: 'hero' | 'stat' | 'band' | 'circle'; group?: string; tone?: 'onDark' } & Placed
  /** PD2: structural shapes of a composition (masthead band, dark panel, rules); native shapes, not data */
  | { id: string; kind: 'shape'; role: 'masthead' | 'panel' | 'rule' }
  /** a decorative visual asset (never data): a self-authored motif from motifs.ts, or a licensed image with provenance */
  | { id: string; kind: 'shape'; role: 'asset'; motif: string; slot?: string; place?: 'bottom' | 'top' | 'fill'; opacity?: number }
  /** decorative line work drawn as vector shapes in the identity (patterns.ts): a line fan, outline hexagons, a diagonal */
  | { id: string; kind: 'shape'; role: 'pattern'; pattern: 'fan' | 'hexagons' | 'diagonal' | 'elbow'; place?: 'right' | 'left' | 'corner' | 'corner-tl' | 'top' | 'full'; mirror?: boolean; density?: number }
  /** a picture from the asset library (assets.ts): a photograph (cropped to its box, optionally treated in the language's
   *  colours), a logo or a flag (fitted); decoration or identification, never data; provenance in the picture's description */
  | { id: string; kind: 'image'; role: 'photo' | 'logo' | 'flag'; asset: string; fit?: 'cover' | 'contain'; focus?: [number, number]; treatment?: Treatment[]; group?: string } & Placed
  /** a map drawn as editable shapes (assets.ts MapSpec): countries shaded by tier, routes, chokepoints, place names (words
   *  only); figures on a map are text or KPI objects anchored to it */
  | { id: string; kind: 'map'; role: 'primary' | 'backdrop'; map: MapSpec; group?: string } & Placed

/** Where an object sits in a 'columns' composition: its slot, and for a matrix slot its cell (row, column); a cell in
 *  column 0 may carry a badge (a numeral in a filled circle, a position, not a figure). */
export interface Placed { slot?: string
  /** a matrix cell; column 0 may carry a badge (numeral), a flag (ISO alpha-2), an icon (in a filled circle) or a logo; a
   *  tier chip (1 strongest to 4 lightest) sets the cell on a pill in the intensity ramp of the structure colour */
  cell?: { r: number; c: number; badge?: string; flag?: string; icon?: string; logo?: string; chip?: 1 | 2 | 3 | 4 }
  /** a diagram node; an icon sits in a filled circle at the node's head */
  node?: { r: number; c: number; icon?: string }
  /** a text or KPI pinned to a map point (degrees); the box opens to the right of the point unless `side` says otherwise */
  anchor?: { map: string; lon: number; lat: number; w?: number; side?: 'left' | 'right'; /** a filled bubble with the earlier value (the kpi's `context`) as a lighter circle inside it (u03) */ before?: boolean; /** a circle sized by the figure's own value (kpi) */ bubble?: boolean; /** mapcover: the callout card's top-left corner (0 to 1 of the page) */ at?: [number, number] }
  /** an identifier set at the object's left: an asset key, "flag:bh", "icon:ship", or a trend disc "trend:up|down|flat" */
  mark?: string
  /** which way is better, for a trend arrow: green or red; without it the arrow is neutral (rule) */
  good?: 'rise' | 'fall'
  /** text in a tinted column: a rounded card filled with the colour of part k of the stacked exhibit beside it (u02) */
  card?: number
  /** a step of a process composition (1-based), with the icon shown in its ring; also a stage of a `stages` composition */
  step?: { k: number; icon?: string; art?: string; pin?: [number, number]; side?: 'l' | 'r' }
  /** an actor of a `network` composition: its place (0 to 1 in the network's field), outlined or filled, the side its name
   *  stands on; the icon comes from `step.icon` */
  spot?: { id: string; x: number; y: number; outline?: boolean; side?: 'left' | 'right' | 'below'; big?: boolean }
  /** a `wheel` text: an outer group (group only), a category (group + sector) or a cell (group + sector + ring, 1 = inner) */
  wheel?: { group: number; sector?: number; ring?: number; on?: boolean }
  /** a node of a `tree` composition */
  branch?: { id: string; parent?: string }
  /** a satellite of a `hub` composition (1-based, clockwise from the top), with its icon; k 0 is the centre */
  spoke?: { k: number; icon?: string }
  /** a task bar of a `roadmap` composition: its row (1-based) and the first and last period (0-based column indexes) */
  task?: { row: number; from: number; to: number } }

/** How a designed chart is drawn (presentation only; the spec is the meaning). Recipes R2 and R3 add the last four. */
export interface ChartDraw {
  annotate?: 'change' | 'gap'; mini?: boolean; reference?: string
  /** R2: a light panel behind the bars; rank numerals at the left */
  panel?: boolean; ranks?: boolean
  /** R3: a shaded band over a period (categories, inclusive), labelled with the period; one callout on the focus series */
  band?: { from: string; to: string }; callout?: 'max' | 'min'
  /** named phases over a time axis: serif titles with arrows spanning each phase (words only) */
  phases?: { from: string; to: string; label: string }[]
  /** Gate E: a two-period spec drawn as a ranked table (rank, name, bar of the latest value, earlier value, change) */
  form?: 'rankTable' | 'delta' | 'benchList' | 'grouped' | 'treemap' | 'rings' | 'squares' | 'nested' | 'area' | 'quadrant' | 'panels' | 'opened' | 'barTable' | 'pairs' | 'gauge' | 'cross' | 'staggered' | 'halfgauge' | 'heatTable' | 'radar' | 'arrows' | 'dueBars' | 'changeBars' | 'downArrows' | 'iconBars' | 'dotRows'; titles?: string[]; keys?: string[]; /** iconBars: an icon key (ph-…) per category name */ icons?: Record<string, string>; /** downArrows: one scale shared by several charts on a page */ max?: number; /** dotRows: the line a value must cross, and whether under it counts */ threshold?: number; /** stacked columns: a trend disc beside each part, first column to last */ trends?: boolean; below?: boolean; /** row stripes / dot colours: a group name per category or series name */ groups?: Record<string, string>; notes?: { from: string; to: string; lead: string; text?: string; trend?: 'up' | 'down' | 'flat' }[]; good?: 'rise' | 'fall'; part?: 'accent' | 'dark'
  /** category flags beside entity names (national flags drawn as native shapes) */
  flags?: boolean
  /** a sparkline in a matrix cell: no end labels (the cell's figures carry the values) */
  spark?: boolean
  /** rankTable: rows largest first (debt, interest burden) instead of smallest first (deficits) */
  order?: 'desc'
  /** ranked bars: negative values in a muted alert tint, positive in the peer grey (the focus keeps its colour) */
  signs?: boolean
}

export interface SlideDesign {
  schema: typeof DESIGN_SCHEMA
  id: string
  /** what the slide must achieve, in one sentence */
  objective: string
  /** the single most important message (the takeaway) */
  claim: DesignText
  audience: Audience
  density: Density
  layout: { family: LayoutFamily; params: LayoutParams; composition?: Composition }
  /** PD2: the visual language (language.ts); compositions require one */
  language?: string
  /** design profile id (project-level style) */
  profile: string
  objects: DesignObject[]
  /** the planner's answers: message, evidence, visual, emphasis, amount, layout, form, fit with the deck */
  rationale: string[]
  /** figures computed from evidence that the text cites (a change in pp, a spread); added to the project on apply */
  derivations?: Derivation[]
}

/** The project as the design sees it: its own derivations included (they are formulas over evidence, not data). */
export function withDerivations(p: Project, d: SlideDesign): Project {
  if (!d.derivations?.length) return p
  return { ...p, derivations: { ...(p.derivations ?? {}), ...Object.fromEntries(d.derivations.map((x) => [x.id, x])) } }
}

/** What a slide's design looks like once applied: the design, and which element realizes each object. */
export interface AppliedDesign { design: SlideDesign; elements: Record<string, string> }
/** Who last set an element's position, text or chart choice by hand. AI redesigns keep what the user owns. */
export interface Owned { box?: true; text?: true; content?: true }

export function designDatasets(d: SlideDesign): string[] {
  const out = new Set<string>()
  for (const o of d.objects) {
    if (o.kind === 'viz') vizDatasets(o.viz).forEach((x) => out.add(x))
    if (o.kind === 'table') o.table.datasets.forEach((x) => out.add(x))
  }
  return [...out]
}

/** A section numeral on an agenda or divider: one or two digits and nothing else. Bound with role "nav". */
export const navNumeral = (d: SlideDesign, o: DesignObject) => o.kind === 'text' && o.role === 'label' && NAVIGATION.includes(d.layout?.composition?.kind as CompositionKind) && /^\s*\d{1,2}\s*$/.test(o.text.text)

export function designTexts(d: SlideDesign): { where: string; t: DesignText }[] {
  const out: { where: string; t: DesignText }[] = [{ where: 'claim', t: d.claim }]
  for (const o of d.objects) {
    // source notes cite dataset codes and retrieval dates, not figures (integrity skips them too); so are navigation numerals
    if (o.kind === 'text' && o.role !== 'source' && !navNumeral(d, o)) { out.push({ where: o.id, t: o.text }); (o.items ?? []).forEach((t, i) => out.push({ where: `${o.id}[${i}]`, t })) }
    if (o.kind === 'kpi') { out.push({ where: o.id, t: o.value }); if (o.context) out.push({ where: `${o.id}.context`, t: o.context }) }
  }
  return out
}

const FORBIDDEN_KEYS = ['values', 'observations', 'working', 'series_values']
const inRange = (v: number | undefined, a: number, b: number) => v == null || (Number.isFinite(v) && v >= a && v <= b)

/**
 * Deterministic checks a design must pass before it can reach the deck: schema, layout parameters, the objects
 * the family needs, valid visuals for the data, and every figure bound to evidence that still says so.
 * Returns the problems (empty: valid). A creative proposal from the model goes through the same checks.
 */
export function validateDesign(project: Project, d: SlideDesign): string[] {
  const errs: string[] = [], p = withDerivations(project, d)
  if (d.schema !== DESIGN_SCHEMA) errs.push(`schema must be ${DESIGN_SCHEMA}`)
  if (!d.objective?.trim()) errs.push('a slide needs a communication objective')
  if (!d.claim?.text?.trim()) errs.push('a slide needs one main takeaway')
  if (!FAMILIES.includes(d.layout?.family)) errs.push(`unknown layout family "${d.layout?.family}"`)
  if (!PROFILES[d.profile]) errs.push(`unknown design profile "${d.profile}"`)
  const pr = d.layout?.params ?? {}
  if (!inRange(pr.heroShare, 0.55, 1)) errs.push('heroShare must be between 0.55 and 1')
  if (!inRange(pr.split, 0.4, 0.7)) errs.push('split must be between 0.4 and 0.7')
  const ids = new Set<string>()
  for (const o of d.objects ?? []) { if (ids.has(o.id)) errs.push(`duplicate object id "${o.id}"`); ids.add(o.id) }
  // the design layer refers to data; it must not carry a copy of it
  const scan = (x: any, path: string) => { if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (FORBIDDEN_KEYS.includes(k) && !path.includes('.viz')) errs.push(`${path}.${k}: datasets are referenced, not copied into the design`); scan(v, `${path}.${k}`) } }
  scan(d.objects, 'objects')
  const visuals = (d.objects ?? []).filter((o) => o.kind === 'viz' || o.kind === 'table')
  const kpis = (d.objects ?? []).filter((o) => o.kind === 'kpi')
  if (d.layout?.family === 'analytical_hero' && !(d.objects ?? []).some((o) => o.kind === 'viz' && o.role === 'primary')) errs.push('an analytical hero needs one primary chart')
  if (d.layout?.family === 'comparative' && visuals.length < 2) errs.push('a comparative layout needs two visual objects (charts or a chart and a table)')
  if (d.layout?.family === 'executive_insight' && (kpis.length < 2 || kpis.length > 4)) errs.push('an executive insight needs 2 to 4 KPIs')
  const nav = d.layout?.family === 'composed' && NAVIGATION.includes(d.layout.composition?.kind as CompositionKind)
  if (nav) {
    if (!(d.objects ?? []).some((o) => o.kind === 'text' && o.role === 'headline')) errs.push('a navigation slide needs a title')
    if ((d.objects ?? []).some((o) => o.kind === 'viz' || o.kind === 'table' || o.kind === 'kpi')) errs.push('navigation slides carry no charts, tables or figures')
  } else if (d.layout?.family === 'composed') {
    if (!d.layout.composition) errs.push('a composed slide needs a composition')
    for (const o of d.objects ?? []) if (o.kind === 'viz') for (const t of [...((o as any).draw?.titles ?? []), ...((o as any).draw?.keys ?? []), ...((o as any).draw?.notes ?? []).flatMap((q: any) => [q.lead, q.text ?? ''])]) if (/\d/.test(t)) errs.push(`${o.id}: a mini title or colour key carries words only`)
    if (/\d/.test((d.layout.composition?.params as any)?.countries ?? '')) errs.push('the country line carries words only')
    for (const r of [...(d.layout.composition?.params?.axes ?? []), ...(d.layout.composition?.params?.rings ?? []), d.layout.composition?.params?.key ?? '']) if (/\d/.test(r)) errs.push('a ring name carries words only')
    if (/\d/.test((d.layout.composition?.params as any)?.topic ?? '')) errs.push('a topic name carries words only')
    if (/\d/.test(d.layout.composition?.params?.tag ?? '')) errs.push('a caveat tag carries words only')
    if (!(d.objects ?? []).some((o) => o.kind === 'text' && o.role === 'headline')) errs.push('a composed slide needs a headline')
    if (!(d.layout.composition?.kind === 'figures' && (d.objects ?? []).some((o) => o.kind === 'kpi')) && !(d.objects ?? []).some((o) => (o.kind === 'kpi' && o.variant === 'hero') || (o.kind === 'viz' && o.role === 'primary') || (o.kind === 'kpi' && o.variant === 'band') || !!(o as any).cell || !!(o as any).node || o.kind === 'map' || (o.kind === 'image' && o.role === 'photo') || (d.layout.composition?.kind === 'cover' && o.kind === 'shape' && (o as any).role === 'pattern') || !!(o as any).step || !!(o as any).spoke || !!(o as any).branch || !!(o as any).task)) errs.push('a composed slide needs a focal point: a hero figure, a primary chart, figure bands, a matrix or a diagram')
    if (d.layout.composition?.kind === 'columns') {
      const slots = new Set((d.layout.composition.params?.columns ?? []).flatMap((c) => c.slots))
      const span = (d.layout.composition.params?.columns ?? []).reduce((a, c) => a + c.span, 0)
      if (!slots.size || span > 12) errs.push('a columns composition needs columns whose spans add up to 12 at most')
      for (const o of d.objects ?? []) if ((o as any).slot && !slots.has((o as any).slot)) errs.push(`${o.id}: slot "${(o as any).slot}" is not in the composition`)
    }
  }
  for (const o of d.objects ?? []) {
    if (o.kind === 'viz') {
      for (const ds of vizDatasets(o.viz)) if (!p.datasets[ds]) errs.push(`${o.id}: dataset ${ds} is not in the project`)
      const a = assess(p, o.viz)
      if (a.invalid) errs.push(`${o.id}: ${a.invalid.reason}`)
      const unaccepted = a.warnings.filter((w) => !(o.viz.accepted_warnings ?? []).includes(w.code))
      if (unaccepted.length) errs.push(`${o.id}: ${unaccepted.map((w) => w.reason).join('; ')} (needs "Use anyway")`)
      if (o.viz.family === 'multiples' && vizDatasets(o.viz).length > 4 && o.role !== 'primary') errs.push(`${o.id}: small multiples of more than four panels must be the primary visual, or the panels become unreadable`)
    }
    if (o.kind === 'table') for (const ds of o.table.datasets) if (!p.datasets[ds]) errs.push(`${o.id}: dataset ${ds} is not in the project`)
    if (o.kind === 'kpi') {
      if (figures(o.value.text).length !== 1) errs.push(`${o.id}: a KPI shows exactly one figure`)
      if (!o.label?.trim()) errs.push(`${o.id}: a KPI needs a label saying what it measures`)
    }
  }
  for (const e of d.layout?.composition?.params?.links ?? []) if (e.label && figures(e.label).length) errs.push(`link ${e.from}→${e.to}: a link label carries words only`)
  for (const e of d.layout?.composition?.params?.diagram?.edges ?? []) if (e.label && figures(e.label).length) errs.push(`edge ${e.from}→${e.to}: an edge label carries words only`)
  // pictures and maps are decoration or identification: asset keys only, and every word on a map is a name, never a figure
  const ASSET = /^(flag:[a-z]{2}|icon:[a-z0-9-]+|art:[a-z0-9-]+|logo:[a-z0-9-]+|commons:.+|geo:[a-z0-9-]+)$/
  for (const o of d.objects ?? []) {
    const x = o as any
    if (o.kind === 'image' && !ASSET.test(o.asset)) errs.push(`${o.id}: "${o.asset}" is not an asset key (flag:, icon:, art:, logo:, commons:)`)
    if (x.mark && !/^(flag:[a-z]{2}|icon:[a-z0-9-]+|trend:(up|down|flat))$/.test(x.mark)) errs.push(`${o.id}: a mark is a flag, an icon or a trend disc ("flag:bh", "icon:ship", "trend:up")`)
    if (x.anchor && !(d.objects ?? []).some((m) => m.id === x.anchor.map && m.kind === 'map')) errs.push(`${o.id}: anchored to "${x.anchor.map}", which is not a map on this slide`)
    if (o.kind === 'map') {
      const v = o.map?.view
      if (!Array.isArray(v) || v.length !== 4 || !(v[0] < v[2] && v[1] < v[3])) errs.push(`${o.id}: a map needs a view [west, south, east, north]`)
      const words = [...(o.map.labels ?? []).map((l) => l.text), ...(o.map.points ?? []).map((p) => p.label ?? ''), ...(o.map.legend ?? []).map((l) => l.text)]
      for (const t of words) if (figures(t).length) errs.push(`${o.id}: "${t}": map labels carry names only; figures go in anchored text bound to evidence`)
    }
  }
  for (const { where, t } of designTexts(d)) if (t.lead && figures(t.lead).length) errs.push(`${where}: a lead-in carries words only, not figures`)
  // text facts (ratings, outlooks): the wording on the slide must be the evidence's, word for word
  for (const { where, t } of designTexts(d)) for (const r of t.numbers ?? []) {
    const e = r.evidence ? p.evidence[r.evidence] : undefined
    if (e && typeof e.text === 'string' && (r.text !== e.text || !t.text.includes(e.text))) errs.push(`${where}: "${r.text}" no longer matches ${r.evidence} ("${e.text}")`)
  }
  for (const { where, t } of designTexts(d)) for (const n of textNumbers(t.text, t.numbers, p)) {
    if (n.status === 'unsourced') errs.push(`${where}: "${n.text}" has no evidence behind it`)
    if (n.status === 'stale') errs.push(`${where}: "${n.text}" no longer matches the data (${n.data})`)
  }
  return errs
}

/** Ids from a counter: stable inside one design, readable in diffs. */
export const objectId = (kind: string, n: number) => `${kind}${n}`
export const newDesignId = () => 'design-' + crypto.randomUUID().slice(0, 8)
