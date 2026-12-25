import { useState } from 'react'
import { groupKey, groupPeople, groupsOf, media, onlyThem, photosTogether, type Person } from './api'
import { ChoiceBar, DeleteChosen, Search, useChoice } from './actions'
import { go, link, useApp } from './context'
import { Icon } from './icons'
import { Empty, Grid } from './Photos'

const SHOWN = 4      // faces on a card; the rest become a number

export function Groups() {
  const { state, t, nameOf, namesOf, counted, setImporting } = useApp()
  const [query, setQuery] = useState('')
  if (!state) return <div className="groups" aria-busy="true">{Array.from({ length: 6 }, (_, i) => <div key={i} className="group ghost"><span className="shot" /></div>)}</div>
  const all = groupsOf(state)
  if (!all.length) return <><div className="heading"><h1>{t('groups')}</h1></div><Empty icon="people" title={t('noGroups')} text={t('noGroupsText')}>{!state.photos.length && <button className="primary" onClick={() => setImporting(true)}>{t('import')}</button>}</Empty></>
  const wanted = query.trim().toLocaleLowerCase()
  const groups = all.filter(g => g.people.some(p => nameOf(p).toLocaleLowerCase().includes(wanted)))
  return (
    <>
      <div className="heading"><h1>{t('groups')}</h1><div className="tools"><Search value={query} set={setQuery} /></div></div>
      {!groups.length && <p className="nothing">{t('noMatch')}</p>}
      <div className="groups">
        {groups.map(g => (
          <a key={g.key} className="group" href={link('groups', g.key)} draggable={false}>
            <span className="shot"><img src={media('thumb', g.photos[0].id)} alt="" loading="lazy" draggable={false} /></span>
            <Faces people={g.people} />
            <span className="name">{namesOf(g.people)}</span>
            <span className="count">{counted('photo', g.photos.length)}</span>
          </a>
        ))}
      </div>
    </>
  )
}

function Faces({ people }: { people: Person[] }) {
  const { t } = useApp()
  const shown = people.length > SHOWN ? people.slice(0, SHOWN - 1) : people
  return (
    <span className="stack" aria-hidden>
      {shown.map(p => <img key={p.id} src={media('face', p.cover)} alt="" loading="lazy" draggable={false} />)}
      {shown.length < people.length && <b>{t('plus', { n: people.length - shown.length })}</b>}
    </span>
  )
}

export function GroupPage({ id }: { id: string }) {
  const { state, t, nameOf, namesOf, counted } = useApp()
  const choice = useChoice()
  if (!state) return null
  const people = groupPeople(state, id)
  if (!people) return <Empty icon="people" title={t('goneGroup')}><button className="primary" onClick={() => go('groups')}>{t('groups')}</button></Empty>
  const photos = photosTogether(state, id)
  const only = photos.filter(p => onlyThem(p, id)), others = photos.filter(p => !onlyThem(p, id))
  const grid = (list: typeof photos) => <Grid photos={list} place={['groups', groupKey(people.map(p => p.id))]} chosen={choice.ids} toggle={choice.on ? choice.toggle : undefined} />
  return (
    <>
      <a className="up" href={link('groups')}><Icon name="back" size={18} />{t('groups')}</a>
      <div className="heading together">
        <div><h1>{namesOf(people)}</h1><span className="count">{counted('photo', photos.length)}</span></div>
        {!!photos.length && !choice.on && <div className="tools"><button className="quiet" onClick={choice.start}>{t('select')}</button></div>}
        <div className="members">{people.map(p => <a key={p.id} href={link('people', p.id)} title={nameOf(p)} aria-label={nameOf(p)}><img src={media('face', p.cover)} alt="" /></a>)}</div>
      </div>
      {!photos.length && <Empty icon="photos" title={t('notTogether')} />}
      {!!only.length && <section className="period">{!!others.length && <h2>{t('onlyThem')}</h2>}{grid(only)}</section>}
      {!!others.length && <section className="period"><h2>{t('withOthers')}</h2>{grid(others)}</section>}
      {choice.on && <ChoiceBar choice={choice}><DeleteChosen choice={choice} /></ChoiceBar>}
    </>
  )
}
