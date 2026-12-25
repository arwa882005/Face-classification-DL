import type { ReactNode } from 'react'
import { media, photosAt, type Photo } from './api'
import { ChoiceBar, DeleteChosen, useChoice } from './actions'
import { link, useApp } from './context'
import { day, month } from './i18n'
import { Icon } from './icons'

export function Empty({ icon, title, text, children }: { icon?: 'photos' | 'heart' | 'people' | 'check'; title: string; text?: string; children?: ReactNode }) {
  return <div className="empty">{icon && <Icon name={icon} size={40} />}<h2>{title}</h2>{text && <p>{text}</p>}{children}</div>
}

/** Rows of equal height in which every photo keeps its own proportions. */
export function Grid({ photos, place, chosen, toggle }: { photos: Photo[]; place: string[]; chosen?: Set<string>; toggle?: (id: string) => void }) {
  const { lang } = useApp()
  return (
    <div className="grid">
      {photos.map(p => {
        const label = `${p.name}, ${day(lang, p.date)}`
        const inside = <><img src={media('thumb', p.id)} alt="" loading="lazy" draggable={false} />{p.favorite && <Icon name="heart" size={17} filled />}</>
        const style = { '--ratio': p.width / p.height } as React.CSSProperties
        return toggle
          ? <button key={p.id} className="tile" style={style} aria-pressed={chosen!.has(p.id)} aria-label={label} onClick={() => toggle(p.id)}>{inside}<span className="tick"><Icon name="check" size={16} /></span></button>
          : <a key={p.id} className="tile" style={style} href={link(...place, 'photo', p.id)} aria-label={label} draggable={false}>{inside}</a>
      })}
    </div>
  )
}

export function Photos({ place }: { place: string[] }) {
  const { state, t, lang, counted, setImporting } = useApp()
  const page = place[0]
  const choice = useChoice()
  if (!state) return <div className="grid ghosts" aria-busy="true">{Array.from({ length: 12 }, (_, i) => <span key={i} className="tile" style={{ '--ratio': [1.5, .8, 1.3][i % 3] } as React.CSSProperties} />)}</div>
  const photos = photosAt(state, place)
  if (!state.photos.length) return <Empty icon="photos" title={t('noPhotos')} text={t('noPhotosText')}><button className="primary" onClick={() => setImporting(true)}>{t('import')}</button></Empty>
  if (!photos.length) return <><div className="heading"><h1>{t('favoritePhotos')}</h1></div><Empty icon="heart" title={t('noFavorites')} text={t('noFavoritesText')} /></>

  const groups: { title: string; photos: Photo[] }[] = []
  for (const p of photos) {
    const title = page === 'recent' ? day(lang, p.added) : month(lang, p.date)
    const last = groups[groups.length - 1]
    last?.title === title ? last.photos.push(p) : groups.push({ title, photos: [p] })
  }
  return (
    <>
      <div className="heading"><h1>{t(page === 'favorites' ? 'favoritePhotos' : page === 'recent' ? 'recent' : 'allPhotos')}</h1><div className="tools"><span className="count">{counted('photo', photos.length)}</span>{!choice.on && <button className="quiet" onClick={choice.start}>{t('select')}</button>}</div></div>
      {groups.map(g => <section key={g.title} className="period"><h2>{g.title}</h2><Grid photos={g.photos} place={place} chosen={choice.ids} toggle={choice.on ? choice.toggle : undefined} /></section>)}
      {choice.on && <ChoiceBar choice={choice}><DeleteChosen choice={choice} /></ChoiceBar>}
    </>
  )
}
