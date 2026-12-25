import { useEffect, useRef, useState } from 'react'
import { media } from './api'
import { go, useApp } from './context'
import { count, day } from './i18n'
import { Icon } from './icons'
import { photosOf } from './People'

export function Viewer({ person, photo: id }: { person: string; photo: string }) {
  const { state, t, lang, nameOf } = useApp()
  const [outlines, setOutlines] = useState(false)
  const [hovered, setHovered] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [ready, setReady] = useState<string | null>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const list = state ? photosOf(state, person) : []
  const index = list.findIndex(p => p.id === id)
  const photo = list[index]
  const close = () => go('people')
  const move = (step: number) => { const to = list[index + step]; if (to) go('people', person, to.id) }

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    dialog.current?.focus()
    document.body.classList.add('locked')
    return () => { document.body.classList.remove('locked'); before?.focus() }
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const forward = lang === 'ar' ? 'ArrowLeft' : 'ArrowRight', back = lang === 'ar' ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === 'Escape') close()
      else if (e.key === forward) move(1)
      else if (e.key === back) move(-1)
      else if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) setOutlines(v => !v)
      else if (e.key === 'Tab') {     // keep keyboard focus inside the viewer
        const all = dialog.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')
        const first = all[0], last = all[all.length - 1]
        if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  if (!state || !photo) return null

  const known = new Map(state.people.map(p => [p.id, p]))
  const label = (who: string) => nameOf(known.get(who)!)
  // The strip below follows the faces in the photo from left to right, in both reading directions
  const faces = [...photo.faces].sort((a, b) => (a.box[0] - b.box[0]) * (lang === 'ar' ? -1 : 1))
  const grouped = faces.filter(f => f.person)
  const others = faces.length - grouped.length
  const date = day(lang, photo.date)
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={photo.name} tabIndex={-1} ref={dialog}>
      <div className="viewer-top">
        <button className="round" onClick={close} aria-label={t('close')} title={t('close')}><Icon name="close" /></button>
        <div className="viewer-title"><span>{photo.dated ? date : t('addedOn', { date })}</span><small>{t('of', { a: index + 1, b: list.length })}</small></div>
        <button className="round" aria-pressed={outlines} disabled={!faces.length} onClick={() => setOutlines(!outlines)}
          aria-label={t(outlines ? 'hideFaces' : 'showFaces')} title={t(outlines ? 'hideFaces' : 'showFaces')}><Icon name="face" /></button>
      </div>
      <div className="stage">
        <button className="step before" onClick={() => move(-1)} disabled={index === 0} aria-label={t('previous')}><Icon name="back" size={28} /></button>
        <div className="frame" dir="ltr" style={{ '--ratio': photo.width / photo.height } as React.CSSProperties}>
          {failed === photo.id ? <p className="nothing" dir="auto">{t('missing')}</p>
            : <img key={photo.id} src={media('preview', photo.id)} alt={photo.name} onError={() => setFailed(photo.id)} onLoad={() => setReady(photo.id)}
              style={{ backgroundImage: `url(${media('thumb', photo.id)})` }} />}
          {ready === photo.id && faces.map(f => (
            <span key={f.id} className={outlines || hovered === f.id ? 'outline shown' : 'outline'}
              onMouseEnter={() => setHovered(f.id)} onMouseLeave={() => setHovered(null)}
              style={{ left: `${f.box[0] * 100}%`, top: `${f.box[1] * 100}%`, width: `${(f.box[2] - f.box[0]) * 100}%`, height: `${(f.box[3] - f.box[1]) * 100}%` }}>
              {f.person && (hovered === f.id || faces.length <= 3) && <b dir="auto">{label(f.person)}</b>}
            </span>
          ))}
        </div>
        <button className="step after" onClick={() => move(1)} disabled={index === list.length - 1} aria-label={t('next')}><Icon name="next" size={28} /></button>
      </div>
      <div className="viewer-people" aria-label={t('inPhoto')}>
        {grouped.map(f => (
          <button key={f.id} onMouseEnter={() => setHovered(f.id)} onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(f.id)} onBlur={() => setHovered(null)}
            onClick={() => go('people', f.person!, photo.id)} aria-current={f.person === person ? 'true' : undefined}>
            <img src={media('face', f.id)} alt="" /><span dir="auto">{label(f.person!)}</span>
          </button>
        ))}
        {others > 0 && <span className="others">{count(lang, 'others', others)}</span>}
        {!faces.length && <span className="nothing">{t('noFaces')}</span>}
      </div>
    </div>
  )
}
