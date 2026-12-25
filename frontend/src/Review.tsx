import { useCallback, useEffect, useRef, useState } from 'react'
import { api, media, type Question, type Questions } from './api'
import { go, useApp } from './context'
import { number } from './i18n'
import { useKeys } from './layers'
import { Empty } from './Photos'

type Answer = 'same' | 'different' | 'unsure'

export function Review() {
  const { state, t, lang, nameOf, act, pick, counted, running } = useApp()
  const [data, setData] = useState<Questions | null>(null)
  const busy = useRef(false)
  const load = useCallback(() => api.questions().then(setData).catch(() => {}), [])
  useEffect(() => { load() }, [state, load])        // also after Undo or a finished import
  const people = new Map(state?.people.map(p => [p.id, p]))
  const photoOf = new Map(state?.photos.flatMap(p => p.faces.map(f => [f.id, p.id] as const)))
  // An answer can remove people that the old list still mentions
  const questions = (data?.questions ?? []).filter(q => people.has(q.person) && (!q.other || people.has(q.other)) && photoOf.has(q.face) && photoOf.has(q.nearest))
  const q: Question | undefined = questions[0]

  const send = async (q: Question, answer: Answer | 'assign', to?: string) => {
    if (busy.current) return
    busy.current = true
    if (await act(() => api.answer({ face: q.face, person: q.person, other: answer === 'assign' ? undefined : q.other, answer, to }), 'didAnswer')) await load()
    busy.current = false
  }
  useKeys(e => {
    if (!q || running || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).tagName === 'INPUT') return
    const answer = ({ KeyS: 'same', KeyD: 'different', KeyN: 'unsure' } as Record<string, Answer>)[e.code]
    if (answer) send(q, answer)
  })
  if (!data || !state) return null
  if (!q) return (
    <Empty icon="check" title={t('caughtUp')} text={state.unsure ? t('setAside', { n: state.unsure }) : t('caughtUpText')}>
      {state.unsure > 0 && <button className="quiet" onClick={() => act(api.revisit)}>{t('again')}</button>}
    </Empty>
  )
  const person = people.get(q.person)!, other = q.other ? people.get(q.other)! : null
  const show = (id: string) => go('review', 'photo', photoOf.get(id)!, id)
  const side = (face: string, faces: string[], name: string, unnamed: boolean, note: string) => (
    <figure>
      <button className="face" onClick={() => show(face)} aria-label={`${t('showPhoto')}: ${name}`} title={t('showPhoto')}><img src={media('face', face)} alt="" /></button>
      <figcaption><span className={unnamed ? 'name unnamed' : 'name'} dir="auto">{name}</span><span className="count">{note}</span></figcaption>
      <div className="more-faces">{faces.filter(f => f !== face).slice(0, 4).map(f => <button key={f} className="face" onClick={() => show(f)} aria-label={t('showPhoto')}><img src={media('face', f)} alt="" /></button>)}</div>
    </figure>
  )
  const { strict: s, grouping: g, verification: v } = data.thresholds
  const n = (x: number) => number(lang, x)
  return (
    <div className="review">
      <h1>{t('question')}</h1>
      <span className="count">{t('left', { n: questions.length })}</span>
      <div className="pair" key={q.face + q.person}>
        {other ? side(q.face, other.faces, nameOf(other), !other.name, counted('photo', new Set(other.faces.map(f => photoOf.get(f))).size))
          : side(q.face, [], q.kind === 'grouped' ? nameOf(person) : t('notGrouped'), true, counted('face', 1))}
        {side(q.nearest, person.faces.filter(f => f !== q.face), nameOf(person), !person.name, counted('photo', new Set(person.faces.map(f => photoOf.get(f))).size))}
      </div>
      <div className="answers">
        <button className="quiet" disabled={running} onClick={() => send(q, 'different')} title="D">{t('different')}</button>
        <button className="primary" disabled={running} onClick={() => send(q, 'same')} title="S">{t('same')}</button>
        <button className="plain" disabled={running} onClick={() => send(q, 'unsure')} title="N">{t('unsure')}</button>
        {!other && <button className="plain" disabled={running} onClick={() => pick({ title: t('choosePerson'), without: [q.person], fresh: true, onPick: id => id ? send(q, 'assign', id) : act(() => api.assign([q.face], { new: true }), 'didSplit') })}>{t('assignElse')}</button>}
      </div>
      <details>
        <summary>{t('details')}</summary>
        <p>{t('distance', { d: n(q.distance) })} {q.kind === 'grouped' ? t('scaleGrouped', { s: n(s), g: n(g) }) : t('scale', { g: n(g), v: n(v) })}</p>
      </details>
    </div>
  )
}
