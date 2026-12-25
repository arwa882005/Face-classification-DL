import { useEffect, useMemo, useRef, useState } from 'react'
import { api, media, photosAt, type Face, type Photo } from './api'
import { useActions } from './actions'
import { go, swap, useApp } from './context'
import { day } from './i18n'
import { Icon } from './icons'
import { useDialog } from './layers'

type Rect = [number, number, number, number]
const overlap = (a: Rect, b: Rect) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
const pen = document.createElement('canvas').getContext('2d')!

/** Name labels that fit: under the face, or above it, never on another face or label. The rest appear on hover. */
function placeLabels(faces: Face[], text: (f: Face) => string, w: number, h: number) {
  pen.font = '600 13px "Manrope Variable", "IBM Plex Sans Arabic", sans-serif'
  const boxes = faces.map(f => [f.box[0] * w, f.box[1] * h, f.box[2] * w, f.box[3] * h] as Rect)
  const taken: Rect[] = [], spots = new Map<string, { free: boolean; left: number; top: number }>()
  faces.forEach((f, i) => {
    const width = Math.min(pen.measureText(text(f)).width + 24, 200), [x1, y1, x2, y2] = boxes[i]
    const left = Math.max(4, Math.min((x1 + x2 - width) / 2, w - width - 4))
    const options = [y2 + 6, y1 - 32].map(top => [left, top, left + width, top + 26] as Rect).filter(r => r[1] >= 2 && r[3] <= h - 2)
    const free = options.find(r => !boxes.some((b, j) => j !== i && overlap(r, b)) && !taken.some(b => overlap(r, b)))
    if (free) taken.push(free)
    const at = free ?? options[0] ?? [left, y2 - 32]
    spots.set(f.id, { free: !!free, left: at[0], top: at[1] })
  })
  return spots
}

export function Viewer({ place, id, face: wanted }: { place: string[]; id: string; face?: string }) {
  const { state, t, lang, nameOf, act, openMenu, menu, running } = useApp()
  const { faceItems, remove } = useActions()
  const [faces, setFaces] = useState(false)
  const [panel, setPanel] = useState(false)
  const [hovered, setHovered] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [ready, setReady] = useState<string | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const dialog = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null)
  // The list stays as it was when the viewer opened, so correcting a face does not make its photo jump away
  const [order] = useState(() => photosAt(state!, place, id).map(p => p.id))
  const known = new Map(state!.photos.map(p => [p.id, p]))
  const list = (order.includes(id) ? order : [id]).filter(x => known.has(x))
  const index = list.indexOf(id)
  const photo: Photo | undefined = known.get(id)
  const close = () => go(...place)
  const move = (step: number) => { const to = list[index + step]; if (to) { setHovered(null); swap(...place, 'photo', to) } }
  const erase = () => !running && remove([id], () => {      // go to the neighbour first, so the viewer stays open
    const to = list[index + 1] ?? list[index - 1]
    to ? swap(...place, 'photo', to) : close()
    act(() => api.remove([id]), 'didDelete').then(s => { if (!s && to) swap(...place, 'photo', id) })
  })

  useDialog(dialog, e => {
    const typing = e.ctrlKey || e.metaKey || e.altKey
    if (e.key === 'Escape') panel ? setPanel(false) : close()
    else if (e.key === 'ArrowLeft') move(lang === 'ar' ? 1 : -1)
    else if (e.key === 'ArrowRight') move(lang === 'ar' ? -1 : 1)
    else if (e.key === 'Delete') erase()
    else if (!typing && e.code === 'KeyF') setFaces(v => !v)
    else if (!typing && e.code === 'KeyI') setPanel(v => !v)
  })
  useEffect(() => {
    if (!frame.current) return
    const watch = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    watch.observe(frame.current)
    return () => watch.disconnect()
  }, [!!photo])
  useEffect(() => {     // the neighbours are ready before they are asked for
    for (const step of [1, -1]) if (list[index + step]) new Image().src = media('preview', list[index + step])
  }, [id])
  useEffect(() => { if (!photo) close() }, [!photo])

  const start = useRef<{ x: number; y: number } | null>(null)
  const swipe = (e: React.TouchEvent) => {
    const from = start.current, to = e.changedTouches[0]
    start.current = null
    if (!from) return
    const dx = to.clientX - from.x, dy = to.clientY - from.y
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) move((dx < 0 ? 1 : -1) * (lang === 'ar' ? -1 : 1))
    else if (dy < -50 && -dy > 1.5 * Math.abs(dx)) setPanel(true)
    else if (dy > 50 && dy > 1.5 * Math.abs(dx)) panel ? setPanel(false) : close()
  }
  const touch = {
    onTouchStart: (e: React.TouchEvent) => { start.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null },
    onTouchEnd: swipe,
  }

  const people = new Map(state!.people.map(p => [p.id, p]))
  const label = (f: Face) => f.person ? nameOf(people.get(f.person)!) : t('notGrouped')
  // Thumbnails follow the photo from its reading side; people come before faces without a group
  const sorted = useMemo(() => photo ? [...photo.faces].sort((a, b) => Number(!a.person) - Number(!b.person) || (a.box[0] - b.box[0]) * (lang === 'ar' ? -1 : 1)) : [], [photo, lang])
  const spots = useMemo(() => placeLabels(sorted.filter(f => f.person && people.get(f.person)!.name).concat(sorted.filter(f => !f.person || !people.get(f.person)!.name)), label, size.w, size.h), [sorted, size, lang, state])
  if (!photo) return null

  const active = selected ?? hovered ?? (photo.faces.some(f => f.id === wanted) && !faces ? wanted! : null)
  const lit = photo.faces.find(f => f.id === (selected ?? hovered))
  const open = (f: Face, at: DOMRect) => {
    setSelected(f.id)
    openMenu({ at, title: label(f), items: faceItems(f, f.person ? people.get(f.person) : undefined), onClose: () => { setSelected(null); setHovered(null) } })
  }
  const date = day(lang, photo.date)
  const plain = (n: number) => n.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en', { useGrouping: false })
  const box = (f: Face) => ({ left: `${f.box[0] * 100}%`, top: `${f.box[1] * 100}%`, width: `${(f.box[2] - f.box[0]) * 100}%`, height: `${(f.box[3] - f.box[1]) * 100}%` })
  const shown = failed !== photo.id && ready === photo.id
  return (
    <div className={panel ? 'viewer with-panel' : 'viewer'} role="dialog" aria-modal="true" aria-label={photo.name} tabIndex={-1} ref={dialog}>
      <div className="viewer-top">
        <button className="round" onClick={close} aria-label={t('back')} title={t('back')}><Icon name="back" /></button>
        <div className="viewer-title"><span>{photo.dated ? date : t('addedOn', { date })}</span>{list.length > 1 && <small>{t('of', { a: index + 1, b: list.length })}</small>}</div>
        <div className="tools">
          <button className={photo.favorite ? 'round loved' : 'round'} aria-pressed={photo.favorite} aria-label={t(photo.favorite ? 'unfavorite' : 'favorite')} title={t(photo.favorite ? 'unfavorite' : 'favorite')}
            onClick={() => act(() => api.photo(photo.id, { favorite: !photo.favorite }))}><Icon name="heart" filled={photo.favorite} /></button>
          <button className="round" aria-pressed={faces} disabled={!photo.faces.length} onClick={() => setFaces(!faces)} aria-label={t(faces ? 'hideFaces' : 'showFaces')} title={t(faces ? 'hideFaces' : 'showFaces')}><Icon name="face" /></button>
          <button className="round" aria-pressed={panel} aria-expanded={panel} onClick={() => setPanel(!panel)} aria-label={t('info')} title={t('info')}><Icon name="info" /></button>
          <button className="round" disabled={running} onClick={erase} aria-label={t('delete')} title={t('delete')}><Icon name="trash" /></button>
        </div>
      </div>
      <div className="stage" {...touch}>
        {index > 0 && <button className="step before" onClick={() => move(-1)} aria-label={t('previous')}><Icon name="back" size={28} /></button>}
        <div className="frame" dir="ltr" ref={frame} style={{ '--ratio': photo.width / photo.height } as React.CSSProperties}>
          {failed === photo.id ? <p className="nothing" dir="auto">{t('missing')}</p>
            : <img key={photo.id} src={media('preview', photo.id)} alt={photo.name} draggable={false} onError={() => setFailed(photo.id)} onLoad={() => setReady(photo.id)}
              style={{ backgroundImage: `url(${media('thumb', photo.id)})` }} />}
          {shown && <>
            <div className={lit ? 'dim on' : 'dim'}>{lit && <i style={box(lit)} />}</div>
            {photo.faces.map(f => (
              <button key={f.id} className={`outline${active === f.id || (faces && !lit) ? ' shown' : ''}${f.person ? '' : ' loose-face'}`} style={box(f)} aria-label={label(f)} aria-haspopup="menu"
                onMouseEnter={() => !menu && setHovered(f.id)} onMouseLeave={() => setHovered(null)} onFocus={e => e.target.matches(':focus-visible') && setHovered(f.id)} onBlur={() => setHovered(null)}
                onClick={e => open(f, e.currentTarget.getBoundingClientRect())} />
            ))}
            {size.w > 0 && photo.faces.map(f => {
              const spot = spots.get(f.id)!
              const visible = active === f.id || (faces && !lit && spot.free && f.person && people.get(f.person)!.name)
              return visible && <b key={f.id} className="tag" dir="auto" style={{ left: spot.left, top: spot.top }}>{label(f)}</b>
            })}
          </>}
        </div>
        {index < list.length - 1 && <button className="step after" onClick={() => move(1)} aria-label={t('next')}><Icon name="next" size={28} /></button>}
      </div>
      <aside className="panel" aria-label={t('info')} inert={!panel}>
        <div className="grab" {...touch}><i /></div>
        <div className="panel-body">
          {!!sorted.length && <h2>{t('people')}</h2>}
          <div className="here">
            {sorted.map(f => (
              <button key={f.id} className={active === f.id ? 'lit' : undefined} aria-haspopup="menu" onMouseEnter={() => !menu && setHovered(f.id)} onMouseLeave={() => setHovered(null)}
                onFocus={e => e.target.matches(':focus-visible') && setHovered(f.id)} onBlur={() => setHovered(null)} onClick={e => open(f, e.currentTarget.getBoundingClientRect())}>
                <span className="face"><img src={media('face', f.id)} alt="" /></span>
                <span className={f.person && people.get(f.person)!.name ? 'who' : 'who unnamed'} dir="auto">{label(f)}</span>
              </button>
            ))}
          </div>
          {!sorted.length && <p className="nothing">{t(photo.failed ? 'notReadable' : photo.processed ? 'noFaces' : 'notAnalysed')}</p>}
          <dl><dt>{t('file')}</dt><dd dir="auto">{photo.name}</dd><dt>{t('size')}</dt><dd dir="ltr">{plain(photo.width)} × {plain(photo.height)}</dd></dl>
        </div>
      </aside>
    </div>
  )
}
