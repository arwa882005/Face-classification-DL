import { useEffect, useRef, useState } from 'react'
import { THEMES, go, useApp, useRoute } from './context'
import { Icon } from './icons'
import { People } from './People'
import { Viewer } from './Viewer'

function Appearance() {
  const { t, theme, setTheme, lang, setLang } = useApp()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', away)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', away) }
  }, [open])
  return (
    <div className="appearance" ref={box}>
      <button className="round" aria-label={t('settings')} title={t('settings')} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="look" />
      </button>
      {open && (
        <div className="popover">
          <div className="swatches" role="group" aria-label={t('theme')}>
            {THEMES.map(name => (
              <button key={name} data-theme={name} className="swatch" aria-pressed={theme === name} onClick={() => setTheme(name)}>
                <span><i /></span>{t(name)}
              </button>
            ))}
          </div>
          <div className="switch" role="group" aria-label={t('language')}>
            <button lang="en" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button>
            <button lang="ar" aria-pressed={lang === 'ar'} onClick={() => setLang('ar')}>العربية</button>
          </div>
        </div>
      )}
    </div>
  )
}

export function App() {
  const { t, offline, reload, state } = useApp()
  const [page, id, photo] = useRoute()
  const viewing = page === 'people' && id && photo
  return (
    <>
      <header className="bar">
        <a className="brand" href="#/people" aria-label="FaceOrganizer"><i /><i /></a>
        <nav>
          <button aria-current={page !== 'photos' && page !== 'review' ? 'page' : undefined} onClick={() => go('people')}>{t('people')}</button>
        </nav>
        <Appearance />
      </header>
      <main>
        {offline && !state
          ? <div className="empty"><p>{t('offline')}</p><button className="primary" onClick={reload}>{t('retry')}</button></div>
          : <People />}
      </main>
      {viewing && <Viewer person={id} photo={photo} />}
    </>
  )
}
