import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, type Person, type State } from './api'
import { count, translate, type Key, type Lang } from './i18n'

export const THEMES = ['porcelain', 'warm', 'midnight', 'sage'] as const
export type Theme = (typeof THEMES)[number]

type Value = {
  state: State | null; offline: boolean; reload: () => Promise<void>; set: (s: State) => void
  lang: Lang; setLang: (l: Lang) => void; theme: Theme; setTheme: (t: Theme) => void
  t: (key: Key, values?: Record<string, string | number>) => string
  photosCount: (n: number) => string
  nameOf: (p: Person) => string
}
const Context = createContext<Value>(null!)
export const useApp = () => useContext(Context)

function saved(): { theme?: Theme; lang?: Lang } {
  try { return JSON.parse(localStorage.getItem('faceorganizer') || '{}') } catch { return {} }
}

export function Provider({ children }: { children: ReactNode }) {
  const [state, set] = useState<State | null>(null)
  const [offline, setOffline] = useState(false)
  const [theme, setTheme] = useState<Theme>(() => saved().theme ?? 'porcelain')
  const [lang, setLang] = useState<Lang>(() => saved().lang ?? 'en')

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.lang = lang
    root.dir = lang === 'ar' ? 'rtl' : 'ltr'
    localStorage.setItem('faceorganizer', JSON.stringify({ theme, lang }))
  }, [theme, lang])

  const reload = useCallback(async () => {
    try { set(await api.state()); setOffline(false) } catch { setOffline(true) }
  }, [])
  useEffect(() => { reload() }, [reload])

  const value = useMemo<Value>(() => {
    const t: Value['t'] = (key, values) => translate(lang, key, values)
    return {
      state, offline, reload, set, lang, setLang, theme, setTheme, t,
      photosCount: n => count(lang, 'photo', n),
      nameOf: p => p.name || t('person', { n: p.number }),
    }
  }, [state, offline, reload, lang, theme])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

/** The address after # is the current place, so Back and Forward work. */
export function useRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const change = () => setRoute(read())
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  return route
}
export const go = (...parts: string[]) => { window.location.hash = '/' + parts.map(encodeURIComponent).join('/') }
