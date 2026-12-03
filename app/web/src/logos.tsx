// Company logos: search by name, or upload a picture whose plain background the server cuts off. The user always chooses.
import React, { useEffect, useState } from 'react'

const src = (key: string) => `/api/assets?key=${encodeURIComponent(key)}`
const ok = async (r: Response) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'Something went wrong. Try again.'); return j }

export function LogoPicker({ pid, company: start = '', found: given, onChosen }: { pid: string; company?: string; found?: any[]; onChosen?: (all: Record<string, string>) => void }) {
  const [company, setCompany] = useState(start), [found, setFound] = useState<any[] | null>(given ?? null), [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null), [holes, setHoles] = useState(false), [made, setMade] = useState<string | null>(null), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [done, setDone] = useState('')
  const base = `/api/projects/${pid}/logos`
  const run = async (what: string, fn: () => Promise<void>) => { setBusy(what); setErr(''); try { await fn() } catch (e: any) { setErr(String(e?.message ?? e)) } finally { setBusy('') } }
  const search = () => run('Searching…', async () => { setDone(''); const r = await ok(await fetch(`${base}/find?company=${encodeURIComponent(company)}`)); setFound(r.found); setNote(r.note ?? '') })
  const cut = (f: File, h: boolean) => run('Removing the background…', async () => { setFile(f); setMade(null); setDone(''); const r = await ok(await fetch(`${base}/upload?company=${encodeURIComponent(company)}&holes=${h ? 1 : 0}`, { method: 'POST', body: f })); setMade(r.key) })
  const use = (key: string) => run('Saving…', async () => { const all = await ok(await fetch(base, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company, key }) })); setDone(key); onChosen?.(all) })
  return (
    <div className="logo-picker" data-logo-picker>
      <form className="logo-row" onSubmit={(e) => { e.preventDefault(); search() }}>
        <input aria-label="Company name" placeholder="Company name" value={company} onChange={(e) => { setCompany(e.target.value); setMade(null); setDone('') }} />
        <button disabled={!company.trim() || !!busy}>Find logo</button>
      </form>
      {found?.map((f) => <div key={f.key} className="logo-row" data-logo-found>
        {f.usable ? <img className="logo-img" src={src(f.key)} alt={`${f.company} logo`} /> : <span className="muted small">Not free to use</span>}
        <span className="small"><b>{f.company}</b><br />{f.what}</span>
        {f.usable && <button onClick={() => use(f.key)} disabled={!!busy || !company.trim()}>Use</button>}
      </div>)}
      {found && !found.length && <p className="small">{note || 'No logo found. Please upload one.'}</p>}
      <label className="logo-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && company.trim()) cut(f, holes) }}>
        <span>{company.trim() ? 'Upload the logo: drop a picture here or choose a file' : 'Write the company name first'}</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Upload logo" disabled={!company.trim() || !!busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) cut(f, holes); e.target.value = '' }} />
      </label>
      {file && <label className="small"><input type="checkbox" checked={holes} disabled={!!busy} onChange={(e) => { setHoles(e.target.checked); cut(file, e.target.checked) }} /> Also clear the background inside letters</label>}
      {made && <><div className="logo-row">{['#ffffff', '#e8e8e8', '#14233a'].map((c) => <span key={c} className="logo-test" style={{ background: c }}><img src={src(made)} alt="Logo without background" /></span>)}</div>
        <button className="primary" onClick={() => use(made)} disabled={!!busy}>Use this logo</button></>}
      {busy && <p className="muted small">{busy}</p>}
      {err && <p className="bad small" role="alert">{err}</p>}
      {done && <p className="small" data-logo-done>Saved. Slides can now use the {company} logo.</p>}
    </div>
  )
}

export function LogoPanel({ pid }: { pid: string }) {
  const [all, setAll] = useState<Record<string, string>>({})
  useEffect(() => { fetch(`/api/projects/${pid}/logos`).then(ok).then(setAll).catch(() => {}) }, [pid])
  return (
    <details className="logos" data-logos><summary>Company logos ({Object.keys(all).length})</summary>
      {Object.entries(all).map(([c, k]) => <div key={c} className="logo-row"><img className="logo-img" src={src(k)} alt={`${c} logo`} /><span className="small">{c}</span></div>)}
      <LogoPicker pid={pid} onChosen={setAll} />
    </details>
  )
}
