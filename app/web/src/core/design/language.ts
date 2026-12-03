// Visual language (PD2): a complete design system for a profile, not a palette. It fixes how every role looks
// (typography pairing and scale, header treatment, motifs, chart/table/KPI treatments, footnotes, grid), so
// compositions and charts draw from one coherent source. Values are presentation only; no data lives here.
//
// Institutional: written from the description of the earlier France sovereign-debt deck (dark navy header, restrained
// gold accents, ivory paper, serif titles). The reference images themselves were not available to this build.

export interface TypeRole { font: string; pt: number; color: string; bold?: boolean; caps?: boolean; tracking?: number; lineSpacing?: number }
export interface Language {
  id: string
  name: string
  fonts: { display: string; displayStrong: string; text: string }
  color: {
    paper: string // slide background
    ink: string // body text
    navy: string // structure: masthead, focus series, headlines
    navyDeep: string // dark panels
    gold: string // accent: kicker, rules, annotations (sparingly)
    goldSoft: string // second accent tone (peer emphasis, panel rules)
    muted: string // standfirst, captions, axis text
    hair: string // hairlines and table rules
    grid: string // chart gridlines (lighter than hairlines)
    peer: string // non-focus series and bars
    peerSoft: string // second peer tone
    surface: string // tinted band behind a focus row or note
    surfaceDeep: string // a focus row on a tinted panel
    rule?: string // exhibit, matrix and conclusion rules (default: ink)
    accent?: string // the vivid second colour of charts (default: the structure colour made vivid, charts.ts vivid)
    panel?: string // implication panels and tinted last columns: neutral light grey (calibrated)
    onDark: string // text on navy
    onDarkMuted: string
  }
  type: Record<'section' | 'kicker' | 'headline' | 'headlineSmall' | 'standfirst' | 'label' | 'body' | 'bodySmall' | 'hero' | 'heroMid' | 'heroSmall' | 'caption' | 'footnote' | 'axis' | 'dataLabel' | 'chartHeading'
    | 'navNumber' | 'navItem'
    // Gate E (reference-derived): tracker above the title, exhibit titles that state a finding, their unit line,
    // commentary with bold lead-ins, the closing "so what", matrix cells, header cells and cell figures
    | 'tracker' | 'exhibit' | 'unit' | 'lead' | 'conclusion' | 'cell' | 'cellHead' | 'cellFigure'
    // a cover or section title, larger than a headline (derived from the headline when a language does not set it)
    | 'display', TypeRole>
  /** slide frame. chrome 'band': a masthead band (navy institutional); 'rule': no band, a small tracker over the title,
   *  a hairline under the title block and the source line at the foot (the reference reports' frame) */
  frame: { margin: number; top: number; bottom: number; masthead: { height: number; rule: number } | null; chrome?: 'band' | 'rule'
    /** rule chrome: a small tracker above the title (default yes); a rule under the title block (default yes); a tinted last
     *  column as a full-height panel bleeding to the edges, the title kept clear of it, a chevron marker on its border */
    tracker?: boolean; titleRule?: boolean; panel?: 'full' | 'inset'; panelMarker?: 'chevron' | 'line'
    /** a dark tone (STYLE-SPEC §1.3): the slide background is a native gradient from the deep shade to a deep blend of the
     *  focus colour in the bottom-right corner */
    backdrop?: { from: string; to: string; angleDeg: number } }
  chart: { focusWidth: number; peerWidth: number; gridWidth: number; focusDot: number; peerDot: number; barHeight: number; legend: 'direct' | 'legend' }
}

const navy = '#14284B', gold = '#A8822E'
export const LANGUAGES: Record<string, Language> = {
  institutional: {
    id: 'institutional',
    name: 'Institutional report',
    fonts: { display: 'Source Serif 4', displayStrong: 'Source Serif 4 Semibold', text: 'Inter' },
    color: { paper: '#FBF8F1', ink: '#1E2533', navy, navyDeep: '#0F1F3B', gold, goldSoft: '#CDB37A', muted: '#5F6675', hair: '#D9D0BC',
      grid: '#E7E0CF', peer: '#9AA3B2', peerSoft: '#C3B48F', surface: '#F2ECDF', surfaceDeep: '#E6DCC6', onDark: '#F5F0E4', onDarkMuted: '#B9C2D3' },
    type: {
      section: { font: 'Inter', pt: 8, color: '#E9DDBF', bold: true, caps: true, tracking: 160 },
      kicker: { font: 'Inter', pt: 8.5, color: gold, bold: true, caps: true, tracking: 140 },
      headline: { font: 'Source Serif 4 Semibold', pt: 30, color: navy, lineSpacing: 92 },
      headlineSmall: { font: 'Source Serif 4 Semibold', pt: 24, color: navy, lineSpacing: 95 },
      standfirst: { font: 'Inter', pt: 12, color: '#4E5666', lineSpacing: 120 },
      label: { font: 'Inter', pt: 8.5, color: '#5F6675', bold: true, caps: true, tracking: 110 },
      body: { font: 'Inter', pt: 11, color: '#1E2533', lineSpacing: 125 },
      bodySmall: { font: 'Inter', pt: 9.5, color: '#3D4554', lineSpacing: 125 },
      hero: { font: 'Source Serif 4 Semibold', pt: 54, color: navy, lineSpacing: 90 },
      heroMid: { font: 'Source Serif 4 Semibold', pt: 38, color: navy, lineSpacing: 90 },
      heroSmall: { font: 'Source Serif 4 Semibold', pt: 26, color: navy, lineSpacing: 90 },
      caption: { font: 'Inter', pt: 9, color: '#5F6675', lineSpacing: 120 },
      footnote: { font: 'Inter', pt: 8, color: '#7A8190', lineSpacing: 115 },
      axis: { font: 'Inter', pt: 8.5, color: '#7A8190' },
      dataLabel: { font: 'Inter', pt: 9.5, color: '#1E2533', bold: true },
      chartHeading: { font: 'Inter', pt: 9, color: '#5F6675', bold: true, caps: true, tracking: 110 },
      navNumber: { font: 'Source Serif 4 Semibold', pt: 28, color: '#CDB37A', lineSpacing: 90 },
      navItem: { font: 'Inter', pt: 15, color: '#F5F0E4', lineSpacing: 115 },
      tracker: { font: 'Inter', pt: 8, color: '#5F6675', bold: true, caps: true, tracking: 140 },
      exhibit: { font: 'Inter', pt: 11.5, color: '#1E2533', bold: true, lineSpacing: 115 },
      unit: { font: 'Inter', pt: 9.5, color: '#5F6675', lineSpacing: 115 },
      lead: { font: 'Inter', pt: 11, color: '#1E2533', lineSpacing: 125 },
      conclusion: { font: 'Inter', pt: 11.5, color: '#1E2533', bold: true, lineSpacing: 120 },
      cell: { font: 'Inter', pt: 10.5, color: '#1E2533', lineSpacing: 120 },
      cellHead: { font: 'Inter', pt: 9.5, color: '#1E2533', bold: true, lineSpacing: 115 },
      cellFigure: { font: 'Source Serif 4 Semibold', pt: 19, color: navy, lineSpacing: 95 },
      display: { font: 'Source Serif 4 Semibold', pt: 40, color: '#FFFFFF', bold: true, lineSpacing: 92 },
    },
    frame: { margin: 64, top: 0, bottom: 28, masthead: { height: 40, rule: 2 } },
    chart: { focusWidth: 3, peerWidth: 1.6, gridWidth: 0.75, focusDot: 4, peerDot: 2.5, barHeight: 0.58, legend: 'direct' },
  },
}
// Burgundy institutional (Gate E, revision 3): white pages and warm-ivory fields; deep burgundy only for France's data,
// key figures and highlights; muted antique gold for hairlines, dividers and borders; near-black in small amounts (titles,
// figures); warm taupe for peer data (not grey-heavy). Large, deliberate type; no band. Provisional colour values.
const wine = '#7B1F35', ink = '#1E1A18', antique = '#B09766'
LANGUAGES.burgundy = {
  id: 'burgundy',
  name: 'Burgundy institutional',
  fonts: { display: 'Source Serif 4', displayStrong: 'Source Serif 4', text: 'Inter' },
  color: { paper: '#FFFFFF', ink, navy: wine, navyDeep: '#561327', gold: antique, goldSoft: '#D8C9A6', muted: '#6E655D', hair: '#E6DDCF',
    grid: '#EEE8DE', peer: '#B9AEA2', peerSoft: '#DCD3C7', surface: '#F7F2E9', surfaceDeep: '#F4E6E7', onDark: '#FFFFFF', onDarkMuted: '#E6D2D6', rule: antique },
  type: {
    section: { font: 'Inter', pt: 8.5, color: wine, bold: true, caps: true, tracking: 160 },
    kicker: { font: 'Inter', pt: 8.5, color: wine, bold: true, caps: true, tracking: 160 },
    headline: { font: 'Source Serif 4', pt: 30, color: ink, bold: true, lineSpacing: 93 },
    headlineSmall: { font: 'Source Serif 4', pt: 26, color: ink, bold: true, lineSpacing: 93 },
    standfirst: { font: 'Inter', pt: 14, color: '#4A433E', lineSpacing: 118 },
    label: { font: 'Inter', pt: 8.5, color: '#6E655D', bold: true, caps: true, tracking: 120 },
    body: { font: 'Inter', pt: 12.5, color: ink, lineSpacing: 122 },
    bodySmall: { font: 'Inter', pt: 11, color: '#3B3532', lineSpacing: 122 },
    hero: { font: 'Source Serif 4', pt: 48, color: wine, bold: true, lineSpacing: 88 },
    heroMid: { font: 'Source Serif 4', pt: 36, color: wine, bold: true, lineSpacing: 88 },
    heroSmall: { font: 'Source Serif 4', pt: 28, color: ink, bold: true, lineSpacing: 90 },
    caption: { font: 'Inter', pt: 11, color: '#4A433E', lineSpacing: 120 },
    footnote: { font: 'Inter', pt: 8.5, color: '#6E655D', lineSpacing: 115 },
    axis: { font: 'Inter', pt: 10.5, color: '#6E655D' },
    dataLabel: { font: 'Inter', pt: 11.5, color: ink, bold: true },
    chartHeading: { font: 'Inter', pt: 13.5, color: ink, bold: true, lineSpacing: 112 },
    navNumber: { font: 'Source Serif 4', pt: 30, color: wine, bold: true, lineSpacing: 90 },
    navItem: { font: 'Inter', pt: 16, color: ink, bold: true, lineSpacing: 115 },
    tracker: { font: 'Inter', pt: 8.5, color: wine, bold: true, caps: true, tracking: 170 },
    exhibit: { font: 'Inter', pt: 14, color: ink, bold: true, lineSpacing: 112 },
    unit: { font: 'Inter', pt: 11.5, color: '#6E655D', lineSpacing: 115 },
    lead: { font: 'Inter', pt: 12.5, color: ink, lineSpacing: 124 },
    conclusion: { font: 'Source Serif 4', pt: 15, color: ink, bold: true, lineSpacing: 115 },
    cell: { font: 'Inter', pt: 12, color: ink, lineSpacing: 120 },
    cellHead: { font: 'Inter', pt: 10.5, color: '#6E655D', bold: true, lineSpacing: 112 },
    cellFigure: { font: 'Source Serif 4', pt: 24, color: wine, bold: true, lineSpacing: 92 },
    display: { font: 'Source Serif 4', pt: 40, color: '#FFFFFF', bold: true, lineSpacing: 92 },
  },
  frame: { margin: 56, top: 0, bottom: 26, masthead: null, chrome: 'rule', tracker: true, titleRule: false, panel: 'full', panelMarker: 'line' },
  chart: { focusWidth: 2.75, peerWidth: 1.5, gridWidth: 0.75, focusDot: 4, peerDot: 2.5, barHeight: 0.6, legend: 'direct' },
}

// Atlas (Stage 4 test deck, identity chosen at deck level): white page, near-black type, a deep petrol-blue ramp for focal
// data, a crimson used only for risk highlights and annotations, neutral greys for context (R2). Built on the frame and
// type sizes of the burgundy revision 2 the user preferred (larger type, chevron panel marker, black rules, no tracker).
// 'gold' is the structural accent (connectors, brackets, context figures): a lighter step of the petrol ramp, not red
const petrol = '#0D4A64', ink2 = '#141414', risk = '#3F7C95'
LANGUAGES.atlas = {
  id: 'atlas',
  name: 'Atlas analytical',
  fonts: { display: 'Source Serif 4', displayStrong: 'Source Serif 4', text: 'Inter' },
  color: { paper: '#FFFFFF', ink: ink2, navy: petrol, navyDeep: '#08324A', gold: risk, goldSoft: '#AFC9D5', muted: '#5C5C5C', hair: '#D6D6D6',
    grid: '#EBEBEB', peer: '#A9A9A9', peerSoft: '#D3D3D3', surface: '#EEF1F3', surfaceDeep: '#DCE7ED', onDark: '#FFFFFF', onDarkMuted: '#C5D6DF', rule: ink2 },
  type: {
    section: { font: 'Inter', pt: 8.5, color: petrol, bold: true, caps: true, tracking: 160 },
    kicker: { font: 'Inter', pt: 8.5, color: petrol, bold: true, caps: true, tracking: 160 },
    headline: { font: 'Source Serif 4', pt: 30, color: ink2, bold: true, lineSpacing: 93 },
    headlineSmall: { font: 'Source Serif 4', pt: 26, color: ink2, bold: true, lineSpacing: 93 },
    standfirst: { font: 'Inter', pt: 14, color: '#3F3F3F', lineSpacing: 118 },
    label: { font: 'Inter', pt: 9, color: '#5C5C5C', bold: true, caps: true, tracking: 120 },
    body: { font: 'Inter', pt: 12.5, color: ink2, lineSpacing: 122 },
    bodySmall: { font: 'Inter', pt: 11, color: '#333333', lineSpacing: 122 },
    hero: { font: 'Source Serif 4', pt: 48, color: petrol, bold: true, lineSpacing: 88 },
    heroMid: { font: 'Source Serif 4', pt: 36, color: petrol, bold: true, lineSpacing: 88 },
    heroSmall: { font: 'Source Serif 4', pt: 28, color: ink2, bold: true, lineSpacing: 90 },
    caption: { font: 'Inter', pt: 11, color: '#3F3F3F', lineSpacing: 120 },
    footnote: { font: 'Inter', pt: 8.5, color: '#5C5C5C', lineSpacing: 115 },
    axis: { font: 'Inter', pt: 10.5, color: '#5C5C5C' },
    dataLabel: { font: 'Inter', pt: 11.5, color: ink2, bold: true },
    chartHeading: { font: 'Inter', pt: 13.5, color: ink2, bold: true, lineSpacing: 112 },
    navNumber: { font: 'Source Serif 4', pt: 30, color: petrol, bold: true, lineSpacing: 90 },
    navItem: { font: 'Inter', pt: 16, color: ink2, bold: true, lineSpacing: 115 },
    tracker: { font: 'Inter', pt: 8.5, color: petrol, bold: true, caps: true, tracking: 170 },
    exhibit: { font: 'Inter', pt: 15, color: ink2, bold: true, lineSpacing: 112 },
    unit: { font: 'Inter', pt: 12.5, color: '#4A4A4A', lineSpacing: 115 },
    lead: { font: 'Inter', pt: 13, color: ink2, lineSpacing: 124 },
    conclusion: { font: 'Inter', pt: 14, color: ink2, bold: true, lineSpacing: 118 },
    cell: { font: 'Inter', pt: 12, color: ink2, lineSpacing: 120 },
    cellHead: { font: 'Inter', pt: 10.5, color: '#4A4A4A', bold: true, lineSpacing: 112 },
    cellFigure: { font: 'Source Serif 4', pt: 24, color: petrol, bold: true, lineSpacing: 92 },
    display: { font: 'Source Serif 4', pt: 40, color: '#FFFFFF', bold: true, lineSpacing: 92 },
  },
  frame: { margin: 56, top: 0, bottom: 26, masthead: null, chrome: 'rule', tracker: false, titleRule: false, panel: 'full', panelMarker: 'chevron' },
  chart: { focusWidth: 3, peerWidth: 1.6, gridWidth: 0.75, focusDot: 4.5, peerDot: 2.5, barHeight: 0.66, legend: 'direct' },
}

/** Calibrated to the reference slides (2026-12-01; private library, reports/style-study/STYLE-SPEC-2026-12-01.md):
 *  measured from 884 reference pages. Body text reads at 12–14 pt, axis and value labels at 12 pt in black, exhibit headers
 *  bold 14 pt; value labels regular (bold only for totals and the focus); headlines a very bold serif in near-black, never
 *  in the brand colour; big figures serif in the focus colour; implication panels neutral light grey. A floor applied to
 *  every base language (and so every identity, which starts from one): a language may be larger, never smaller. */
export const CALIBRATION = {
  type: { axis: 12, dataLabel: 12, cell: 12, cellHead: 11.5, unit: 12, caption: 10.5, bodySmall: 11, body: 12.5, lead: 13, conclusion: 14, exhibit: 14, standfirst: 14, navItem: 18 } as Partial<Record<keyof Language['type'], number>>,
  chart: { focusWidth: 3.5, peerWidth: 2.5, focusDot: 6, peerDot: 4.5, barHeight: 0.7 },
  panel: '#E8E8E8',
}
/** The near-black of a structure colour (headlines, body ink): its hue, almost no light (the references' deep navy). */
export const hueOf = (hex: string) => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, mx = Math.max(r, g, b), d = mx - Math.min(r, g, b); if (d < 12) return -1; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360 }
/** Browns and ambers turn muddy when darkened or tinted: they are paired with an ink blue for structure and kept clear. */
export const isAmber = (hex: string) => { const h = hueOf(hex); return h >= 20 && h <= 75 }
export const deepOf = (hex: string) => (isAmber(hex) ? '#14233A' : mixHex(hex, '#000000', 0.62))
function mixHex(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const A = p(a), B = p(b)
  return '#' + A.map((v, i) => Math.round(v + (B[i]! - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()
}
/** The hue of hex, saturated (calmer for red and purple hues), at a target relative luminance (0.1: an electric focus
 *  like the references' blue; 0.28: a cyan-like accent). */
export function vividAt(hex: string, target: number): string {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn
  let h = 0
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (h * 60 + 360) % 360
  const s = h >= 20 && h <= 75 ? 0.94 : h >= 290 || h < 40 ? 0.55 : 0.85
  const rgb = (l: number) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2
    const [R, G, B] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
    return [R + m, G + m, B + m] }
  const lum = (l: number) => rgb(l).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a2, v, i) => a2 + v * [0.2126, 0.7152, 0.0722][i]!, 0)
  let lo = 0.12, hi = 0.92
  for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (lum(mid) < target) lo = mid; else hi = mid }
  return '#' + rgb((lo + hi) / 2).map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()
}
/** The accent for figures and emphasis on dark backgrounds: the primary's hue, light enough to read on deep navy
 *  (relative luminance about 0.45, the references' light blue / cyan on dark pages). Rule: never the mid accent on dark. */
export const lightAccentOf = (primary: string) => vividAt(primary, 0.45)
/** Apply the calibration to a language (also re-applied after an identity recolours it). */
export function calibrate(L: Language) {
  for (const [k, pt] of Object.entries(CALIBRATION.type)) { const r = L.type[k as keyof Language['type']]; if (r && r.pt < pt!) r.pt = pt! }
  for (const [k, v] of Object.entries(CALIBRATION.chart)) if ((L.chart as any)[k] < v) (L.chart as any)[k] = v
  L.type.axis.color = L.color.ink
  L.type.dataLabel.bold = false
  L.type.dataLabel.color = L.color.ink
  // headlines: the bold cut of the serif (or bold sans), in near-black of the structure hue
  for (const k of ['headline', 'headlineSmall'] as const) {
    const r = L.type[k]
    if (/Source Serif 4/.test(r.font)) { r.font = 'Source Serif 4'; r.bold = true }
    r.color = deepOf(L.color.navy)
  }
  ;(L.color as any).panel = CALIBRATION.panel
  // big figures (KPIs, cell figures) in the serif, in the electric focus of the structure hue
  const focus = (L.color as any).focus ?? vividAt(L.color.navy, 0.1)
  if (/Source Serif 4 Semibold/.test(L.type.display.font)) { L.type.display.font = 'Source Serif 4'; L.type.display.bold = true }
  for (const k of ['hero', 'heroMid', 'heroSmall', 'cellFigure'] as const) {
    const r = L.type[k]
    if (r.color.toUpperCase() !== '#FFFFFF') r.color = focus
    if (/Source Serif 4 Semibold/.test(r.font)) { r.font = 'Source Serif 4'; r.bold = true } // the bold cut, as the headline
  }
}
for (const L of Object.values(LANGUAGES)) calibrate(L)

/** A deck identity chosen by the design model for one project: a base language (frame, sizes, chart style), a primary
 *  colour from which the structure ramp is derived (deep panel, accents, tints), optional explicit overrides, and the
 *  type pairing. Registered as a language under its own id, so charts, layout and QA draw with it like any other. */
export interface Identity {
  id: string; name?: string; base?: string
  /** the structure colour (focus series, headings' figures, panels); the ramp is derived from it */
  primary?: string
  /** an alert colour for risk markers and disrupted routes (maps); default a muted crimson */
  alert?: string
  /** the vivid second colour of charts (rises, a focus entity, the second part of a whole); default: the primary made vivid */
  secondary?: string
  /** paper: white (default) or a warm off-white */
  paper?: string
  /** serif: Source Serif titles and figures with Inter text; sans: Inter throughout */
  type?: 'serif' | 'sans'
  color?: Partial<Language['color']>
}
const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.replace('#', '').padEnd(6, '0').slice(i - 1, i + 1), 16))
  const A = p(a), B = p(b)
  return '#' + A.map((v, i) => Math.round(v + (B[i]! - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()
}
export function registerIdentity(idn: Identity): string {
  const base = structuredClone(LANGUAGES[idn.base ?? 'atlas'] ?? LANGUAGES.atlas!)
  const L: Language = { ...base, color: { ...base.color }, id: idn.id, name: idn.name ?? idn.id }
  if (idn.primary) {
    const P = idn.primary, was = base.color.navy.toUpperCase()
    Object.assign(L.color, { navy: P, navyDeep: mix(P, '#000000', 0.38), gold: mix(P, '#FFFFFF', 0.3), goldSoft: mix(P, '#FFFFFF', 0.62),
      surface: mix(P, '#FFFFFF', 0.93), surfaceDeep: mix(P, '#FFFFFF', 0.84), onDarkMuted: mix(P, '#FFFFFF', 0.75) })
    if (isAmber(P)) Object.assign(L.color, { navy: '#1D3557', navyDeep: '#14233A', gold: vividAt(P, 0.42), goldSoft: vividAt(P, 0.6), surface: '#F3F5F8', surfaceDeep: '#E3E9F0' })
    for (const r of Object.values(L.type)) if (r.color && r.color.toUpperCase() === was) r.color = isAmber(P) ? vividAt(P, 0.2) : P
  }
  if (idn.paper) L.color.paper = idn.paper
  if (idn.type === 'sans') {
    L.fonts = { display: 'Inter', displayStrong: 'Inter', text: 'Inter' }
    for (const r of Object.values(L.type)) if (/Source Serif/.test(r.font)) { r.font = 'Inter'; r.bold = true; r.pt = Math.round(r.pt * 0.94 * 2) / 2 }
  }
  if (idn.secondary) L.color.accent = idn.secondary
  ;(L as any).primary = idn.primary ?? base.color.navy
  calibrate(L)
  if (idn.primary && isAmber(idn.primary)) for (const k of ['hero', 'heroMid', 'heroSmall', 'cellFigure'] as const) if (L.type[k]) L.type[k].color = vividAt(idn.primary, 0.2)
  delete LANGUAGES[idn.id + DARK] // a changed identity re-derives its dark tone
  Object.assign(L.color, idn.color ?? {})
  ;(L as any).alert = idn.alert ?? '#B4232F'
  LANGUAGES[idn.id] = L
  return idn.id
}

export const DEFAULT_LANGUAGE = 'institutional'
export const languageOf = (id?: string) => LANGUAGES[id ?? ''] ?? (id?.endsWith(DARK) && LANGUAGES[id.slice(0, -DARK.length)] ? LANGUAGES[darkLanguage(id.slice(0, -DARK.length))]! : LANGUAGES[DEFAULT_LANGUAGE]!)

/** The dark tone of a language: id "<language>~dark". */
export const DARK = '~dark'
const lumOf = (hex: string) => { const n = parseInt(hex.slice(1, 7), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 }
/** Register (once) the dark tone of a language, as on the references' dark pages (STYLE-SPEC §1.3): the deep shade of the
 *  structure hue as paper with a gradient towards the focus colour in the bottom-right corner; white headline and text,
 *  light blue-grey secondary text; the vivid accent for emphasis, figures and focus; hairlines a lighter shade of the paper.
 *  Charts read the language's `dark` flag (charts.ts chartPalette): white fields, an accent focus. */
export function darkLanguage(id: string): string {
  const did = id + DARK
  if (LANGUAGES[did]) return did
  const base = LANGUAGES[id] ?? LANGUAGES[DEFAULT_LANGUAGE]!
  const L: Language = structuredClone(base)
  L.id = did; L.name = `${base.name} (dark)`
  const P = (base as any).primary ?? base.color.navy, deep = deepOf(P), focus = (base.color as any).focus ?? vividAt(P, 0.1), accent = lightAccentOf(P) // light on dark (rule)
  const up = (t: number) => mixHex(deep, '#FFFFFF', t)
  ;(L as any).primary = P; (L as any).dark = true
  Object.assign(L.color, { paper: deep, ink: '#FFFFFF', navy: accent, navyDeep: up(0.06), gold: accent, goldSoft: mixHex(accent, deep, 0.35), muted: '#B7C3CF', hair: up(0.26), grid: up(0.14),
    peer: up(0.45), peerSoft: up(0.3), surface: up(0.09), surfaceDeep: up(0.15), rule: up(0.5), onDark: '#FFFFFF', onDarkMuted: '#B7C3CF', panel: mixHex(mixHex(deep, focus, 0.3), '#FFFFFF', 0.04), accent, focus })
  const soft = new Set(['standfirst', 'caption', 'footnote', 'unit', 'label', 'tracker', 'section', 'chartHeading'])
  for (const [k, r] of Object.entries(L.type)) {
    if (['hero', 'heroMid', 'heroSmall', 'cellFigure'].includes(k)) r.color = accent
    else if (soft.has(k)) r.color = '#B7C3CF'
    else if (lumOf(r.color) < 0.6) r.color = '#FFFFFF'
  }
  L.frame = { ...L.frame, backdrop: { from: deep, to: mixHex(deep, focus, 0.62), angleDeg: 40 } }
  LANGUAGES[did] = L
  return did
}

/** A run for a role (caps applied to the text; tracking given in 1/100 pt, written as letterSpacing in pt). */
export function runFor(L: Language, role: keyof Language['type'], text: string, o: { color?: string; bold?: boolean } = {}) {
  const t = L.type[role]
  return { text: t.caps ? text.toUpperCase() : text, fontSize: t.pt, color: o.color ?? t.color, bold: o.bold ?? !!t.bold, fontFamily: t.font, ...(t.tracking ? { letterSpacing: t.tracking / 100 } : {}) }
}
