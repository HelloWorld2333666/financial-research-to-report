// Choosing the look: every drawn version of every page, one row per page; a person clicks one per page and saves.
import React, { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import type { Store } from './core/store'
import { slideIndex, slideList } from './core/deck'
import { planAssets, resolvePlan } from './core/design/plans'
import { prepareAssets } from './core/design/assets'

interface Page { page: string; claim: string; picked: string | null; versions: { letter: string; name: string; layout?: string }[] }
const ok = async (r: Response) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'Something went wrong. Try again.'); return j }

/** The slide that already shows a chosen page, if any. */
export const slideOfPage = (store: Store, page: string) => Object.entries(store.sidecar.designs ?? {}).find(([s, a]) => (a.design as any).page === page && slideIndex(store.deck, s) >= 0)?.[0]

/** Put chosen pages into the editor as ordinary editable slides: a page already there is replaced, the others stay as they are. */
export async function placePages(store: Store, pages: string[], order: string[]): Promise<string[]> {
  const problems: string[] = [], empty = !Object.keys(store.sidecar.bindings).length && !Object.keys(store.sidecar.designs ?? {}).length ? slideList(store.deck).map((s) => s.id) : []
  const plans = await Promise.all(pages.map(async (n) => ok(await fetch(`/api/projects/${store.project.id}/plans/${n}`))))
  problems.push(...(await prepareAssets(plans.flatMap((p) => planAssets(store.project, p)))).map((m) => `A picture did not load: ${m}`))
  let placed = 0
  plans.forEach((p, i) => {
    const page = pages[i]!
    try {
      const c = resolvePlan(store.project, { ...p, page: order.indexOf(page) + 1 })
      if (c.problems.length) throw new Error(c.problems.join('; '))
      ;(c.design as any).page = page
      const at = slideOfPage(store, page), r = store.exec({ kind: 'design.apply', design: c.design, ...(at ? { slide: at } : {}) }, { actor: 'user' })
      if (!r.ok) throw new Error(r.error)
      placed++
    } catch (e: any) { problems.push(`${page.toUpperCase()} could not be added: ${e?.message ?? e}`) }
  })
  if (placed) for (const s of empty) if (!store.sidecar.designs?.[s]) store.exec({ kind: 'slide.delete', slide: s }, { actor: 'user' }) // the blank slide a new project starts with
  const saved = await store.save()
  if (!saved.ok) problems.push(saved.error ?? 'The project could not be saved.')
  return problems
}

export function ChoicesPanel({ store }: { store: Store }) {
  const pid = store.project.id
  const [pages, setPages] = useState<Page[]>([]), [sel, setSel] = useState<Record<string, string>>({}), [by, setBy] = useState(''), [err, setErr] = useState(''), [saved, setSaved] = useState(false), [busy, setBusy] = useState(false), [big, setBig] = useState<string | null>(null)
  const take = (p: Page[]) => { setPages(p); setSel(Object.fromEntries(p.filter((x) => x.picked).map((x) => [x.page, x.picked!]))) }
  const load = () => fetch(`/api/projects/${pid}/choices`).then(ok).then(take).catch(() => {})
  useEffect(() => { load() }, [pid])
  const left = pages.filter((p) => !sel[p.page]).length
  const changed = Object.fromEntries(pages.filter((p) => sel[p.page] && sel[p.page] !== p.picked).map((p) => [p.page, sel[p.page]!]))
  const waiting = pages.filter((p) => p.picked && sel[p.page] === p.picked && !slideOfPage(store, p.page)).length
  const save = async () => {
    setBusy(true); setErr(''); setSaved(false)
    try {
      if (Object.keys(changed).length) take(await ok(await fetch(`/api/projects/${pid}/choices`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ choices: changed, by }) })))
      const chosen = pages.filter((p) => sel[p.page]).map((p) => p.page), todo = chosen.filter((n) => changed[n] || !slideOfPage(store, n))
      const bad = await placePages(store, todo, pages.map((p) => p.page))
      if (bad.length) setErr(bad.join(' ')); else setSaved(true)
    } catch (e: any) { setErr(String(e?.message ?? e)) } finally { setBusy(false) }
  }
  if (!pages.length) return null
  const todo = pages.length - pages.filter((p) => p.picked && slideOfPage(store, p.page)).length
  const src = (n: string) => `/api/projects/${pid}/choices/${n}.png`
  return (
    <Dialog.Root onOpenChange={(o) => { if (o) load(); setSaved(false); setBig(null) }}>
      <Dialog.Trigger asChild><button className={todo ? 'primary choices-open' : 'ghost choices-open'} data-choices-open title="See every version of each page and pick one">{todo ? `Choose page designs (${todo} to do)` : 'Page designs'}</button></Dialog.Trigger>
      <Dialog.Portal><Dialog.Overlay className="choices-overlay" /><Dialog.Content className="choices" data-choices aria-describedby={undefined}>
        <div className="choices-head"><Dialog.Title>Choose a design for each page</Dialog.Title><Dialog.Close asChild><button aria-label="Close">Close</button></Dialog.Close></div>
        {big ? <div className="choices-big"><button onClick={() => setBig(null)}>Back to all pages</button><img src={src(big)} alt={`Large view of ${big}`} /></div> : pages.map((p) => <section key={p.page} data-choice-page={p.page}>
          <h3>{p.page.toUpperCase()} <span>{p.claim.replace(/\{\{[^}]*\}\}/g, '…')}</span></h3>
          <div className="choices-row" role="radiogroup" aria-label={`Design for ${p.page}`}>{p.versions.map((v) => <div key={v.name} className="choice">
            <button role="radio" aria-checked={sel[p.page] === v.letter} className={sel[p.page] === v.letter ? 'on' : ''} onClick={() => { setSel((z) => ({ ...z, [p.page]: v.letter })); setSaved(false) }}>
              <img loading="lazy" src={src(v.name)} alt={`${p.page} version ${v.letter.toUpperCase()}`} /><b>{v.letter.toUpperCase()}{sel[p.page] === v.letter ? ' ✓' : ''}</b></button>
            <button className="link" onClick={() => setBig(v.name)}>Enlarge</button></div>)}</div>
        </section>)}
        {!big && <div className="choices-foot">
          <input aria-label="Your name" placeholder="Your name" value={by} onChange={(e) => setBy(e.target.value)} />
          <button className="primary" disabled={busy || (Object.keys(changed).length ? !by.trim() : !waiting)} onClick={save}>{busy ? 'Adding pages…' : Object.keys(changed).length || !waiting ? 'Save and add to editor' : `Add ${waiting} chosen page${waiting > 1 ? 's' : ''} to editor`}</button>
          <span className="small">{saved ? 'Saved. Close this window to see and edit the pages.' : left ? `${left} page${left > 1 ? 's' : ''} still to choose` : Object.keys(changed).length ? 'Ready to save' : waiting ? 'Chosen, not in the editor yet' : 'All pages are in the editor'}</span>
          {err && <span className="bad small" role="alert">{err}</span>}
        </div>}
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  )
}
