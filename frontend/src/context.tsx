import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, type Person, type State, type Status } from './api'
import { count, listed, translate, type Key, type Lang, type Noun, type Values } from './i18n'
import type { MenuSpec } from './layers'

export const THEMES = ['porcelain', 'warm', 'midnight', 'sage'] as const
export type Theme = (typeof THEMES)[number]
export type PickSpec = { title: string; without: string[]; fresh?: boolean; onPick: (person: string | null) => void }
export type NameSpec = { title: string; value: string; onSave: (name: string) => void }
export type ConfirmSpec = { title: string; text: string; yes: string; onYes: () => void }
type Results = { added: number; duplicate: number; bad: string[]; lost: string[] }
const nothing: Results = { added: 0, duplicate: 0, bad: [], lost: [] }

type Value = {
  state: State | null; offline: boolean; reload: () => Promise<void>
  lang: Lang; setLang: (l: Lang) => void; theme: Theme; setTheme: (t: Theme) => void
  narrow: boolean; setNarrow: (v: boolean) => void
  t: (key: Key, values?: Values) => string
  counted: (noun: Noun, n: number) => string
  nameOf: (p: Person) => string
  namesOf: (people: Person[]) => string
  /** Runs one change and shows what happened, with Undo when it can be undone. */
  act: (work: () => Promise<State>, done?: Key) => Promise<State | null>
  undo: () => void
  toast: { text: Key; undo: boolean; id: number } | null; hush: () => void
  menu: MenuSpec | null; openMenu: (m: MenuSpec | null) => void
  picker: PickSpec | null; pick: (p: PickSpec | null) => void
  naming: NameSpec | null; askName: (n: NameSpec | null) => void
  confirming: ConfirmSpec | null; confirm: (c: ConfirmSpec | null) => void
  // import and processing
  status: Status | null; running: boolean; finished: boolean; importing: boolean; setImporting: (v: boolean) => void
  uploading: { a: number; b: number } | null; results: Results
  addFiles: (files: File[]) => void; process: () => void
}
const Context = createContext<Value>(null!)
export const useApp = () => useContext(Context)

type Saved = { theme?: Theme; lang?: Lang; narrow?: boolean }
function saved(): Saved {
  try { return JSON.parse(localStorage.getItem('faceorganizer') || '{}') } catch { return {} }
}
const RUNNING = ['loading', 'detecting', 'embedding', 'grouping']

export function Provider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [offline, setOffline] = useState(false)
  const [theme, setTheme] = useState<Theme>(() => saved().theme ?? 'porcelain')
  const [lang, setLang] = useState<Lang>(() => saved().lang ?? 'en')
  const [narrow, setNarrow] = useState(() => saved().narrow ?? false)
  const [toast, setToast] = useState<Value['toast']>(null)
  const [menu, openMenu] = useState<MenuSpec | null>(null)
  const [picker, pick] = useState<PickSpec | null>(null)
  const [naming, askName] = useState<NameSpec | null>(null)
  const [confirming, confirm] = useState<ConfirmSpec | null>(null)
  const [importing, setImporting] = useState(false)
  const [finished, setFinished] = useState(false)
  const [uploading, setUploading] = useState<Value['uploading']>(null)
  const [results, setResults] = useState(nothing)
  const queue = useRef<File[]>([]), busy = useRef(false), again = useRef(false), current = useRef<State | null>(null)
  const running = !!status && RUNNING.includes(status.state)

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.lang = lang
    root.dir = lang === 'ar' ? 'rtl' : 'ltr'
    localStorage.setItem('faceorganizer', JSON.stringify({ theme, lang, narrow }))
  }, [theme, lang, narrow])

  const set = useCallback((s: State) => { current.current = s; setState(s); setStatus(s.status) }, [])
  const reload = useCallback(async () => {
    try { set(await api.state()); setOffline(false) } catch { setOffline(true) }
  }, [set])
  useEffect(() => { reload() }, [reload])

  const say = useCallback((text: Key, undo = false) => setToast({ text, undo, id: Date.now() }), [])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), toast.undo ? 8000 : 4000)
    return () => clearTimeout(timer)
  }, [toast])

  const act = useCallback<Value['act']>(async (work, done) => {
    try {
      const next = await work()
      set(next)
      if (done) say(done, !!next.undo)
      return next
    } catch { say('failed'); return null }
  }, [set, say])
  const undo = useCallback(() => { if (current.current?.undo) act(api.undo, 'undone').then(s => s && say('undone')) }, [act, say])

  const process = useCallback(async () => {
    setFinished(false)
    try { setStatus(await api.process()) }
    catch (e) { if ((e as Error).message === '409') again.current = true; else say('failed') }
  }, [say])

  useEffect(() => {
    if (!running) return
    let live = true
    const timer = setInterval(async () => {
      try {
        const now = await api.status()
        if (!live) return
        if (RUNNING.includes(now.state)) return setStatus(now)
        const next = await api.state()
        const more = again.current
        again.current = false
        if (now.state === 'done' && !more) setFinished(true)
        set(next)
        if (more) process()
        else if (now.state === 'done') { setImporting(open => { if (!open) say('finished'); return open }) }
      } catch { /* the next tick tries again */ }
    }, 700)
    return () => { live = false; clearInterval(timer) }
  }, [running, set, process, say])

  const addFiles = useCallback(async (files: File[]) => {
    if (!files.length) return
    queue.current.push(...files)
    setImporting(true); setFinished(false)
    setUploading(u => ({ a: u?.a ?? 1, b: (u?.b ?? 0) + files.length }))
    if (busy.current) return
    busy.current = true
    let sum = nothing, a = 0
    setResults(sum)
    while (queue.current.length) {
      const file = queue.current.shift()!
      a++
      setUploading(u => ({ a, b: u?.b ?? a }))
      try {
        const { status } = await api.add(file)
        sum = status === 'added' ? { ...sum, added: sum.added + 1 } : status === 'duplicate' ? { ...sum, duplicate: sum.duplicate + 1 } : { ...sum, bad: [...sum.bad, file.name] }
      } catch { sum = { ...sum, lost: [...sum.lost, file.name] } }
      setResults(sum)
    }
    busy.current = false
    setUploading(null)
    if (sum.added) { await reload(); process() }
  }, [reload, process])

  const value = useMemo<Value>(() => {
    const t: Value['t'] = (key, values) => translate(lang, key, values)
    return {
      state, offline, reload, lang, setLang, theme, setTheme, narrow, setNarrow, t,
      counted: (noun, n) => count(lang, noun, n),
      nameOf: p => p.name || t('person', { n: p.number }),
      namesOf: people => listed(lang, people.map(p => p.name || t('person', { n: p.number }))),
      act, undo, toast, hush: () => setToast(null), menu, openMenu, picker, pick, naming, askName, confirming, confirm,
      status, running, finished, importing, uploading, results, addFiles, process,
      setImporting: open => { setImporting(open); if (!open) { setFinished(false); setResults(nothing) } },
    }
  }, [state, offline, reload, lang, theme, narrow, act, undo, toast, menu, picker, naming, confirming, status, running, finished, importing, uploading, results, addFiles, process])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

/** The address after # is the current place, so Back and Forward work.
    #/people/p1 is a page; #/people/p1/photo/<id> is the same page with the viewer open on top. */
export function useRoute() {
  const read = () => window.location.hash
  const [hash, setHash] = useState(read)
  useEffect(() => {
    const change = () => setHash(read())
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  return useMemo(() => {
    const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p) } catch { return p } })
    const at = parts.indexOf('photo')
    const place = at < 0 ? parts : parts.slice(0, at)
    return { place: place.length ? place : ['photos'], photo: at < 0 ? undefined : parts[at + 1], face: at < 0 ? undefined : parts[at + 2] }
  }, [hash])
}
export const link = (...parts: string[]) => '#/' + parts.map(encodeURIComponent).join('/')
export const go = (...parts: string[]) => { window.location.hash = link(...parts) }
/** Stepping through photos should not fill the Back history. */
export const swap = (...parts: string[]) => {
  history.replaceState(null, '', link(...parts))
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}
