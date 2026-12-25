import { useState } from 'react'
import { api, media, photosOf, ranked, type Person } from './api'
import { Search, useActions } from './actions'
import { go, link, useApp } from './context'
import { Icon } from './icons'
import { useKeys } from './layers'
import { Empty, Grid } from './Photos'

export function useChoice() {
  const [ids, set] = useState<Set<string> | null>(null)
  return {
    on: !!ids, ids: ids ?? new Set<string>(), start: () => set(new Set()), stop: () => set(null),
    toggle: (id: string) => set(old => { const next = new Set(old); next.delete(id) || next.add(id); return next }),
  }
}
export type Choice = ReturnType<typeof useChoice>

export function ChoiceBar({ choice, children }: { choice: Choice; children: React.ReactNode }) {
  const { t } = useApp()
  useKeys(e => { if (e.key === 'Escape') choice.stop() })
  return <div className="choicebar" role="toolbar"><span aria-live="polite">{t('selected', { n: choice.ids.size })}</span>{children}<button className="round" onClick={choice.stop} aria-label={t('cancel')} title={t('cancel')}><Icon name="close" size={20} /></button></div>
}

export function People({ favorites }: { favorites?: boolean }) {
  const { state, t, nameOf, counted, openMenu, act, setImporting } = useApp()
  const { personItems } = useActions()
  const [query, setQuery] = useState('')
  const choice = useChoice()
  if (!state) return <div className="people" aria-busy="true">{Array.from({ length: 8 }, (_, i) => <div key={i} className="person ghost"><span className="face" /></div>)}</div>
  if (!state.people.length) return <Empty icon="people" title={t('noPeople')} text={t('noPeopleText')}><button className="primary" onClick={() => setImporting(true)}>{t('import')}</button></Empty>

  const wanted = query.trim().toLocaleLowerCase()
  const all = ranked(state)
  const people = all.filter(p => nameOf(p).toLocaleLowerCase().includes(wanted))
  const loved = people.filter(p => p.favorite)
  const chosen = all.filter(p => choice.ids.has(p.id))       // in display order: a named person is kept when merging
  const show = (p: Person & { photos: number }) => {
    const open = (at: DOMRect | { x: number; y: number }) => openMenu({ at, title: nameOf(p), items: personItems(p) })
    const inside = <>
      <span className="face"><img src={media('face', p.cover)} alt="" loading="lazy" draggable={false} />{choice.on && <span className="tick"><Icon name="check" size={18} /></span>}</span>
      <span className={p.name ? 'name' : 'name unnamed'} dir="auto">{nameOf(p)}</span>
      <span className="count">{counted('photo', p.photos)}</span>
    </>
    return (
      <div key={p.id} className="person" onContextMenu={e => { if (!choice.on) { e.preventDefault(); open({ x: e.clientX, y: e.clientY }) } }}>
        {choice.on ? <button className="open" aria-pressed={choice.ids.has(p.id)} onClick={() => choice.toggle(p.id)}>{inside}</button>
          : <><a className="open" href={link('people', p.id)} draggable={false}>{inside}</a>
            <button className="round dots" aria-label={`${t('more')}: ${nameOf(p)}`} aria-haspopup="menu" onClick={e => open(e.currentTarget.getBoundingClientRect())}><Icon name="more" /></button></>}
      </div>
    )
  }
  return (
    <>
      <div className="heading">
        <h1>{t(favorites ? 'favoritePeople' : 'people')}</h1>
        {!favorites && <div className="tools"><Search value={query} set={setQuery} />{!choice.on && <button className="quiet" onClick={choice.start}>{t('select')}</button>}</div>}
      </div>
      {favorites ? loved.length ? <div className="people large">{loved.map(show)}</div> : <Empty icon="heart" title={t('noFavoritePeople')} text={t('noFavoritePeopleText')} /> : <>
        {!people.length && <p className="nothing">{t('noMatch')}</p>}
        {!!loved.length && <section className="band"><h2>{t('favorites')}</h2><div className="people large">{loved.map(show)}</div></section>}
        {loved.length < people.length && <section className="band">{!!loved.length && <h2>{t('everyone')}</h2>}<div className="people">{people.filter(p => !p.favorite).map(show)}</div></section>}
      </>}
      {choice.on && <ChoiceBar choice={choice}>
        <button className="primary" disabled={chosen.length < 2} onClick={() => act(() => api.merge(chosen[0].id, chosen.slice(1).map(p => p.id)), 'didMerge').then(s => s && choice.stop())}>{t('merge')}</button>
      </ChoiceBar>}
    </>
  )
}

export function PersonPage({ id }: { id: string }) {
  const { state, t, nameOf, counted, openMenu, act } = useApp()
  const { personItems, love, rename, move, newPerson } = useActions()
  const choice = useChoice()
  if (!state) return null
  const person = state.people.find(p => p.id === id)
  if (!person) return <Empty icon="people" title={t('gone')}><button className="primary" onClick={() => go('people')}>{t('people')}</button></Empty>
  const photos = photosOf(state, id)
  const faces = photos.filter(p => choice.ids.has(p.id)).flatMap(p => p.faces.filter(f => f.person === id).map(f => f.id))
  return (
    <>
      <a className="up" href={link('people')}><Icon name="back" size={18} />{t('people')}</a>
      <div className="profile">
        <span className="face"><img src={media('face', person.cover)} alt="" /></span>
        <div>
          <h1><button dir="auto" className={person.name ? '' : 'unnamed'} onClick={() => rename(person)} title={t('rename')}>{nameOf(person)}</button></h1>
          <span className="count">{counted('photo', photos.length)}</span>
        </div>
        <div className="tools">
          <button className={person.favorite ? 'round loved' : 'round'} aria-pressed={person.favorite} aria-label={t(person.favorite ? 'unfavorite' : 'favorite')} title={t(person.favorite ? 'unfavorite' : 'favorite')} onClick={() => love(person)}><Icon name="heart" filled={person.favorite} /></button>
          <button className="round" aria-label={t('more')} title={t('more')} aria-haspopup="menu" onClick={e => openMenu({
            at: e.currentTarget.getBoundingClientRect(),
            items: [...personItems(person).filter(i => i.icon !== 'heart'), { icon: 'check', label: t('select'), gap: true, run: choice.start }],
          })}><Icon name="more" /></button>
        </div>
      </div>
      <Grid photos={photos} place={['people', id]} chosen={choice.ids} toggle={choice.on ? choice.toggle : undefined} />
      {choice.on && <ChoiceBar choice={choice}>
        <button className="quiet" disabled={!faces.length} onClick={() => move(faces, [id], choice.stop)}>{t('moveTo')}</button>
        <button className="quiet" disabled={!faces.length} onClick={() => newPerson(faces, choice.stop)}>{t('newPerson')}</button>
        <button className="quiet" disabled={!faces.length} onClick={() => act(() => api.assign(faces, {}), 'didRemove').then(s => s && choice.stop())}>{t('notHere')}</button>
      </ChoiceBar>}
    </>
  )
}

export function Ungrouped() {
  const { state, t, counted, openMenu } = useApp()
  const { faceItems, move, newPerson } = useActions()
  const choice = useChoice()
  if (!state) return null
  const faces = photosWithFaces(state.photos)
  const ids = faces.filter(f => choice.ids.has(f.face.id)).map(f => f.face.id)
  return (
    <>
      <div className="heading"><h1>{t('ungrouped')}</h1>
        {!!faces.length && <div className="tools"><span className="count">{counted('face', faces.length)}</span>{!choice.on && <button className="quiet" onClick={choice.start}>{t('select')}</button>}</div>}</div>
      {!faces.length && <Empty icon="check" title={t('noUngrouped')} text={t('noUngroupedText')} />}
      <div className="loose">
        {faces.map(({ face, photo }) => (
          <button key={face.id} className="face" aria-label={photo.name} aria-pressed={choice.on ? choice.ids.has(face.id) : undefined} aria-haspopup={choice.on ? undefined : 'menu'}
            onClick={e => choice.on ? choice.toggle(face.id) : openMenu({
              at: e.currentTarget.getBoundingClientRect(),
              items: [{ icon: 'photos', label: t('showPhoto'), run: () => go('ungrouped', 'photo', photo.id, face.id) }, ...faceItems(face)],
            })}>
            <img src={media('face', face.id)} alt="" loading="lazy" draggable={false} />{choice.on && <span className="tick"><Icon name="check" size={16} /></span>}
          </button>
        ))}
      </div>
      {choice.on && <ChoiceBar choice={choice}>
        <button className="quiet" disabled={!ids.length} onClick={() => move(ids, [], choice.stop)}>{t('moveTo')}</button>
        <button className="quiet" disabled={!ids.length} onClick={() => newPerson(ids, choice.stop)}>{t('newPerson')}</button>
      </ChoiceBar>}
    </>
  )
}
const photosWithFaces = (photos: import('./api').Photo[]) => photos.flatMap(photo => photo.faces.filter(f => !f.person).map(face => ({ face, photo })))
