import { useState } from 'react'
import { api, media, ranked, type Face, type Person } from './api'
import { go, useApp, type ConfirmSpec, type NameSpec, type PickSpec } from './context'
import { Icon } from './icons'
import { Sheet, useKeys, type Item } from './layers'

/** Everything a person or a face can do, in one place so that every page offers the same actions. */
export function useActions() {
  const app = useApp()
  const { act, t, nameOf, askName, pick, confirm, counted } = app
  const rename = (p: Person) => askName({ title: t('renamePerson'), value: p.name, onSave: name => act(() => api.person(p.id, { name }), 'didRename') })
  const love = (p: Person) => act(() => api.person(p.id, { favorite: !p.favorite }))
  const merge = (p: Person) => pick({ title: t('mergeTitle', { name: nameOf(p) }), without: [p.id], onPick: other => other && act(() => api.merge(p.id, [other]), 'didMerge') })
  const newPerson = (faces: string[], after?: (id: string) => void) =>
    askName({ title: t('newPerson'), value: '', onSave: name => act(() => api.assign(faces, { new: true, name }), 'didSplit').then(s => s?.target && after?.(s.target)) })
  const move = (faces: string[], without: string[], after?: () => void) => pick({
    title: t('choosePerson'), without, fresh: true,
    onPick: id => id ? act(() => api.assign(faces, { person: id }), 'didMove').then(s => s && after?.()) : newPerson(faces, after),
  })
  const notPerson = (face: string, person: string) => act(() => api.answer({ face, person, answer: 'different' }), 'didRemove')

  const remove = (photos: string[], run?: () => void) => confirm({
    title: t('deleteTitle', { photos: counted('photo', photos.length) }), text: t('deleteText'), yes: t('delete'),
    onYes: run ?? (() => act(() => api.remove(photos), 'didDelete')),
  })

  const personItems = (p: Person, more: Item[] = []): Item[] => [
    { icon: 'pen', label: t('rename'), run: () => rename(p) },
    { icon: 'heart', filled: p.favorite, label: t(p.favorite ? 'unfavorite' : 'favorite'), run: () => love(p) },
    { icon: 'merge', label: t('mergeWith'), run: () => merge(p) },
    ...more,
  ]
  const faceItems = (face: Face, p?: Person): Item[] => p ? [
    { icon: 'photos', label: t('viewAll'), run: () => go('people', p.id) },
    { icon: 'person', label: t('setCover'), run: () => act(() => api.person(p.id, { cover: face.id }), 'didCover') },
    { icon: 'pen', label: t('renamePerson'), run: () => rename(p) },
    { icon: 'heart', filled: p.favorite, label: t(p.favorite ? 'unfavPerson' : 'favPerson'), run: () => love(p) },
    { icon: 'move', gap: true, label: t('assignOther'), run: () => move([face.id], [p.id]) },
    { icon: 'notPerson', label: t('notPerson'), run: () => notPerson(face.id, p.id) },
  ] : [
    { icon: 'move', label: t('assign'), run: () => move([face.id], []) },
    { icon: 'newPerson', label: t('makePerson'), run: () => newPerson([face.id]) },
  ]
  return { rename, love, merge, newPerson, move, remove, personItems, faceItems }
}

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

export function DeleteChosen({ choice }: { choice: Choice }) {
  const { t, running, act } = useApp()
  const { remove } = useActions()
  const ids = [...choice.ids]
  return <button className="round" disabled={!ids.length || running} aria-label={t('delete')} title={t('delete')}
    onClick={() => remove(ids, () => act(() => api.remove(ids), 'didDelete').then(s => s && choice.stop()))}><Icon name="trash" size={20} /></button>
}

export function Confirm({ spec, close }: { spec: ConfirmSpec; close: () => void }) {
  const { t } = useApp()
  return (
    <Sheet title={spec.title} close={close} className="small">
      <div className="confirm"><p>{spec.text}</p>
        <div className="ends"><button className="quiet" data-focus onClick={close}>{t('cancel')}</button><button className="primary danger" onClick={() => { close(); spec.onYes() }}>{spec.yes}</button></div>
      </div>
    </Sheet>
  )
}

export function Search({ value, set, focus }: { value: string; set: (v: string) => void; focus?: boolean }) {
  const { t } = useApp()
  return (
    <label className="search"><Icon name="search" size={18} />
      <input type="search" value={value} onChange={e => set(e.target.value)} placeholder={t('search')} aria-label={t('search')} data-focus={focus || undefined} dir="auto" />
    </label>
  )
}

export function Picker({ spec, close }: { spec: PickSpec; close: () => void }) {
  const { state, t, nameOf, counted } = useApp()
  const [query, setQuery] = useState('')
  const wanted = query.trim().toLocaleLowerCase()
  const people = ranked(state!).filter(p => !spec.without.includes(p.id) && nameOf(p).toLocaleLowerCase().includes(wanted))
  const choose = (id: string | null) => { close(); spec.onPick(id) }
  return (
    <Sheet title={spec.title} close={close} className="picker">
      <Search value={query} set={setQuery} focus />
      <div className="choices">
        {spec.fresh && <button onClick={() => choose(null)}><span className="plus"><Icon name="newPerson" /></span><span className="who">{t('newPerson')}</span></button>}
        {people.map(p => (
          <button key={p.id} onClick={() => choose(p.id)}>
            <img src={media('face', p.cover)} alt="" loading="lazy" />
            <span className="who" dir="auto">{nameOf(p)}</span><small>{counted('photo', p.photos)}</small>
          </button>
        ))}
        {!people.length && <p className="nothing">{t('noMatch')}</p>}
      </div>
    </Sheet>
  )
}

export function NameDialog({ spec, close }: { spec: NameSpec; close: () => void }) {
  const { t } = useApp()
  const [name, setName] = useState(spec.value)
  return (
    <Sheet title={spec.title} close={close} className="small">
      <form onSubmit={e => { e.preventDefault(); close(); spec.onSave(name) }}>
        <input className="field" value={name} onChange={e => setName(e.target.value)} onFocus={e => e.target.select()} maxLength={80} placeholder={t('nameLabel')} aria-label={t('nameLabel')} data-focus dir="auto" />
        <div className="ends"><button type="button" className="quiet" onClick={close}>{t('cancel')}</button><button className="primary">{t('save')}</button></div>
      </form>
    </Sheet>
  )
}
