// Shared types for the workspace: Evidence Core project, bindings sidecar, journal and bundle.
import type { VizSpec } from './viz'

export type Actor = 'user' | 'ai' | 'research'

export interface Observation { date: string; value: number | null; status?: string; evidence_id?: string }
export interface WorkingEntry { value?: number; deleted?: boolean; by: string; at: string; status: 'manual_unverified' | 'verified'; verified_by?: string; verified_at?: string }
export interface Dataset {
  id: string; title: string; entity: string; geo: string; metric: string; unit: string; frequency: string
  origin: string; verification: string; source_url: string; source_note: string
  observations: Observation[]; working: Record<string, WorkingEntry>
}
export interface DesignDNA { font: string; ink: string; accent: string; muted: string; rule: string; series: string[] }
export interface Project {
  schema: 'frr-project/1'; id: string; title: string; record_id?: string
  datasets: Record<string, Dataset>; evidence: Record<string, any>; derivations?: Record<string, Derivation>; gaps: any[]; design_dna: DesignDNA
  /** the deck identity chosen for this project (design/language.ts Identity); registered as a language when the project opens */
  identity?: import('./design/language').Identity
}
/** A number computed from evidence (schema 0.2 Derivation): formula over named inputs (evidence or derivation ids). */
export interface Derivation { id: string; statement: string; formula: string; inputs: Record<string, string>; value: number; unit: string; period?: string; rounding?: number }

/** M1-M5 chart binding payload; migrated to a VizSpec on load (core/viz.ts fromChartSpec). */
export interface ChartSpec { type: 'line' | 'bar'; title: string; series: string[] }
export interface TableSpec { title: string; datasets: string[]; dates: string[] }
/** What an element on a slide is bound to. Keys of the sidecar are GenOffice durable element ids. */
export type Binding =
  | { kind: 'text'; slide: string; role: string; numbers?: NumberRef[] }
  /** a chart realized from a renderer-independent spec (frr-viz/1); the spec is authoritative */
  | { kind: 'viz'; slide: string; spec: VizSpec; style?: ElementStyle }
  | { kind: 'table'; slide: string; table: TableSpec; style?: ElementStyle }
  | { kind: 'placeholder'; slide: string; label: string; request: any }
  /** a table of rating actions; each row is one verified evidence item (page + excerpt from an agency document) */
  | { kind: 'ratings'; slide: string; rows: string[] }
  | { kind: 'decor'; slide: string }
/** A number as written in slide text and the one evidence item or derivation it came from (schema 0.2 NumberRef). */
export interface NumberRef { text: string; evidence?: string; derivation?: string }

/** Design-layer styling of a bound chart or table (PD1): presentation only, never the data or the visual's meaning.
 *  Kept beside the spec so a data refresh redraws the element with the same styling. */
export interface ElementStyle {
  legend?: 'b' | 'r' | 'none'; gridlines?: boolean; gapWidthPct?: number; emphasis?: string; colors?: string[]; peer?: string; pt?: number; axisTitle?: string
  /** PD2: draw the chart with the design engine (core/design/charts.ts) in a visual language, instead of the native chart */
  render?: 'designed'; lang?: string; annotate?: 'change' | 'gap'; mini?: boolean; reference?: string
  /** Gate C recipes: R2 panel and rank numerals on ranked bars; R3 a shaded period and one callout on a trend */
  panel?: boolean; ranks?: boolean; band?: { from: string; to: string }; callout?: 'max' | 'min'; form?: 'rankTable' | 'delta' | 'benchList' | 'grouped' | 'treemap' | 'rings' | 'squares' | 'nested' | 'area' | 'quadrant' | 'panels' | 'opened' | 'barTable' | 'pairs' | 'gauge' | 'cross' | 'staggered' | 'halfgauge' | 'heatTable' | 'radar' | 'arrows' | 'dueBars' | 'changeBars' | 'downArrows' | 'iconBars' | 'dotRows'; titles?: string[]; keys?: string[]; /** iconBars: an icon key (ph-…) per category name */ icons?: Record<string, string>; /** downArrows: one scale shared by several charts on a page */ max?: number; /** dotRows: the line a value must cross, and whether under it counts */ threshold?: number; /** stacked columns: a trend disc beside each part, first column to last */ trends?: boolean; below?: boolean; /** row stripes / dot colours: a group name per category or series name */ groups?: Record<string, string>; notes?: { from: string; to: string; lead: string; text?: string; trend?: 'up' | 'down' | 'flat' }[]; good?: 'rise' | 'fall'; part?: 'accent' | 'dark'; spark?: boolean; flags?: boolean; order?: 'desc'; signs?: boolean
  /** a designed line: named phases over the time axis (serif titles with arrows spanning each phase, dashed boundaries) */
  phases?: { from: string; to: string; label: string }[]
}

export const SIDECAR_SCHEMA = 'frr-sidecar/1'
export interface Sidecar {
  schema: typeof SIDECAR_SCHEMA; bindings: Record<string, Binding>
  /** PD1: the design applied to each slide (by slide durable id) and the element that realizes each design object */
  designs?: Record<string, import('./design/spec').AppliedDesign>
  /** PD1: what the user set by hand on an element (position, text, chart choice); AI redesigns keep it */
  owned?: Record<string, import('./design/spec').Owned>
}

export interface JournalEntry { seq: number; at: string; kind: string; actor: Actor; summary: string; proposalId?: string; slides: string[] }

export const BUNDLE_SCHEMA = 'frr-bundle/1'
export interface Bundle {
  schema: typeof BUNDLE_SCHEMA; project: Project; sidecar: Sidecar; journal: JournalEntry[]
  threads: Record<string, any>; deck: string | null; slides?: number; meta?: any
}
