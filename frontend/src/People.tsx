import { useState } from 'react'
import { media, type Person, type State } from './api'
import { go, useApp } from './context'
import { Icon } from './icons'

export const photosOf = (state: State, person: string) =>
  state.photos.filter(p => p.faces.some(f => f.person === person)).sort((a, b) => b.date.localeCompare(a.date))

export function People() {
  const { state, t, nameOf, photosCount } = useApp()
  const [query, setQuery] = useState('')
  if (!state) return <div className="people" aria-busy="true">{Array.from({ length: 8 }, (_, i) => <div key={i} className="person ghost"><span className="face" /></div>)}</div>
  if (!state.people.length) return <div className="empty"><h1>{t('emptyTitle')}</h1><p>{t('emptyText')}</p></div>

  const total = new Map<string, number>()
  for (const photo of state.photos)
    for (const id of new Set(photo.faces.map(f => f.person))) if (id) total.set(id, (total.get(id) ?? 0) + 1)
  const wanted = query.trim().toLocaleLowerCase()
  const people = state.people
    .filter(p => nameOf(p).toLocaleLowerCase().includes(wanted))
    .sort((a, b) => Number(!a.name) - Number(!b.name) || total.get(b.id)! - total.get(a.id)! || a.number - b.number)
  const open = (p: Person) => go('people', p.id, photosOf(state, p.id)[0].id)

  return (
    <>
      <div className="heading">
        <h1>{t('people')}</h1>
        <label className="search"><Icon name="search" size={18} />
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('search')} aria-label={t('search')} />
        </label>
      </div>
      {!people.length && <p className="nothing">{t('noMatch')}</p>}
      <div className="people">
        {people.map(p => (
          <button key={p.id} className="person" onClick={() => open(p)}>
            <span className="face"><img src={media('face', p.cover)} alt="" loading="lazy" /></span>
            <span className={p.name ? 'name' : 'name unnamed'} dir="auto">{nameOf(p)}</span>
            <span className="count">{photosCount(total.get(p.id)!)}</span>
          </button>
        ))}
      </div>
    </>
  )
}
