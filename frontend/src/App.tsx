import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Confirm, NameDialog, Picker } from './actions'
import { THEMES, link, useApp, useRoute } from './context'
import { number, type Key } from './i18n'
import { Icon, type IconName } from './icons'
import { GroupPage, Groups } from './Groups'
import { Activity, DropArea, ImportSheet } from './Import'
import { Menu } from './layers'
import { People, PersonPage } from './People'
import { Empty, Photos } from './Photos'
import { Review } from './Review'
import { Viewer } from './Viewer'

const SECTIONS: [Key, [string, IconName, Key][]][] = [
  ['library', [['photos', 'photos', 'allPhotos'], ['people', 'people', 'people'], ['groups', 'groups', 'groups'], ['favorites', 'heart', 'favoritePhotos'], ['favorite-people', 'lovedPeople', 'favoritePeople'], ['recent', 'clock', 'recent']]],
  ['faces', [['review', 'review', 'review']]],
  ['other', [['settings', 'settings', 'settings']]],
]
const TITLES = Object.fromEntries(SECTIONS.flatMap(([, items]) => items.map(([page, , title]) => [page, title])))

function Sidebar({ page, open, close }: { page: string; open: boolean; close: () => void }) {
  const { t, lang, state, narrow, setNarrow, setImporting } = useApp()
  const amount: Record<string, number> = { review: state?.review ?? 0 }
  return (
    <>
      {open && <div className="shade" onClick={close} />}
      <aside className={`sidebar${narrow ? ' narrow' : ''}${open ? ' open' : ''}`}>
        <div className="side-top">
          <a className="brand" href="#/photos" aria-label="FaceOrganizer" onClick={close}><span><i /><i /></span><b>FaceOrganizer</b></a>
          <button className="round" onClick={() => setNarrow(!narrow)} aria-label={t(narrow ? 'expand' : 'collapse')} title={t(narrow ? 'expand' : 'collapse')} aria-expanded={!narrow}><Icon name="sidebar" size={20} /></button>
        </div>
        <nav>
          {SECTIONS.map(([title, items]) => (
            <div key={title} role="group" aria-label={t(title)}>
              <h2>{t(title)}</h2>
              {items.map(([to, icon, name]) => (
                <a key={to} href={link(to)} aria-current={page === to ? 'page' : undefined} title={narrow ? t(name) : undefined} onClick={close}>
                  <Icon name={icon} size={20} /><span>{t(name)}</span>{amount[to] > 0 && <small>{number(lang, amount[to])}</small>}
                </a>
              ))}
              {title === 'other' && <button onClick={() => { close(); setImporting(true) }} title={narrow ? t('import') : undefined}><Icon name="import" size={20} /><span>{t('import')}</span></button>}
            </div>
          ))}
        </nav>
        <Activity />
      </aside>
    </>
  )
}

function Settings() {
  const { t, theme, setTheme, lang, setLang } = useApp()
  return (
    <div className="settings">
      <div className="heading"><h1>{t('settings')}</h1></div>
      <h2>{t('theme')}</h2>
      <div className="swatches" role="group" aria-label={t('theme')}>
        {THEMES.map(name => <button key={name} className="swatch" aria-pressed={theme === name} onClick={() => setTheme(name)}><span data-theme={name}><i /></span>{t(name)}</button>)}
      </div>
      <h2>{t('language')}</h2>
      <div className="switch" role="group" aria-label={t('language')}>
        <button lang="en" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button>
        <button lang="ar" aria-pressed={lang === 'ar'} onClick={() => setLang('ar')}>العربية</button>
      </div>
    </div>
  )
}

function Toast() {
  const { t, toast, undo } = useApp()
  return <div className="toasts" role="status">{toast && <div className="toast" key={toast.id}><span>{t(toast.text)}</span>{toast.undo && <button onClick={undo}>{t('undo')}</button>}</div>}</div>
}

const scrolls: Record<string, number> = {}
/** Each list keeps its own scroll position; a person always opens at the top. */
function useScroll(path: string, ready: boolean) {
  const at = useRef(path)
  useEffect(() => {
    history.scrollRestoration = 'manual'
    const note = () => { scrolls[at.current] = window.scrollY }
    window.addEventListener('scroll', note, { passive: true })
    return () => window.removeEventListener('scroll', note)
  }, [])
  useLayoutEffect(() => {
    at.current = path
    window.scrollTo(0, /^(people|groups)\//.test(path) ? 0 : scrolls[path] ?? 0)
  }, [path, ready])
}

export function App() {
  const app = useApp()
  const { t, offline, reload, state, menu, openMenu, picker, pick, naming, askName, confirming, confirm, importing, undo } = app
  const { place, photo, face } = useRoute()
  const [drawer, setDrawer] = useState(false)
  const page = place[0], path = place.join('/')
  useScroll(path, !!state)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.shiftKey && (e.target as HTMLElement).tagName !== 'INPUT') { e.preventDefault(); undo() }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [undo])
  useEffect(() => { document.title = `${t(TITLES[page] ?? 'allPhotos')} · FaceOrganizer` }, [page, t])

  const content = () => {
    switch (page) {
      case 'people': return place[1] ? <PersonPage key={place[1]} id={place[1]} /> : <People key="people" />
      case 'groups': return place[1] ? <GroupPage key={place[1]} id={place[1]} /> : <Groups />
      case 'favorite-people': return <People key="loved" favorites />
      case 'review': return <Review />
      case 'settings': return <Settings />
      default: return <Photos place={page === 'favorites' || page === 'recent' ? [page] : ['photos']} />
    }
  }
  return (
    <div className="app">
      <Sidebar page={page} open={drawer} close={() => setDrawer(false)} />
      <div className="page">
        <header className="mobile"><button className="round" onClick={() => setDrawer(true)} aria-label={t('menu')}><Icon name="menu" /></button><Activity /></header>
        <main>{offline && !state ? <Empty title={t('offline')}><button className="primary" onClick={reload}>{t('retry')}</button></Empty> : content()}</main>
      </div>
      {state && photo && <Viewer key={path} place={place} id={photo} face={face} />}
      {importing && <ImportSheet />}
      {picker && <Picker key={picker.title} spec={picker} close={() => pick(null)} />}
      {naming && <NameDialog key={naming.title} spec={naming} close={() => askName(null)} />}
      {confirming && <Confirm spec={confirming} close={() => confirm(null)} />}
      {menu && <Menu spec={menu} close={() => { openMenu(null); menu.onClose?.() }} />}
      <Toast />
      <DropArea />
    </div>
  )
}
