export type Face = { id: string; person: string | null; manual: boolean; box: [number, number, number, number] }
export type Photo = {
  id: string; name: string; width: number; height: number; date: string; dated: boolean; added: string
  processed: boolean; failed: boolean; favorite: boolean; faces: Face[]
}
export type Person = { id: string; number: number; name: string; cover: string; favorite: boolean; faces: string[] }
export type Status = {
  state: 'idle' | 'loading' | 'detecting' | 'embedding' | 'grouping' | 'done' | 'failed'
  done: number; total: number; faces: number; seconds: number; error: 'models' | 'unknown' | null
}
export type State = {
  photos: Photo[]; people: Person[]; review: number; unsure: number; undo: string | null; status: Status
  target?: string | null
}
export type Question = { kind: 'people' | 'ungrouped' | 'grouped'; face: string; person: string; nearest: string; other?: string; distance: number }
export type Questions = { questions: Question[]; thresholds: { strict: number; grouping: number; verification: number } }
export type Imported = 'added' | 'duplicate' | 'unsupported' | 'unreadable' | 'too_large'

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData
  const response = await fetch(url, {
    method,
    headers: body && !form ? { 'content-type': 'application/json' } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) throw new Error(String(response.status))
  return response.json()
}

export const api = {
  state: () => call<State>('GET', '/api/state'),
  status: () => call<Status>('GET', '/api/status'),
  process: () => call<Status>('POST', '/api/process'),
  add: (file: File) => {
    const form = new FormData()
    form.append('file', file, file.name)
    return call<{ status: Imported }>('POST', '/api/photos', form)
  },
  person: (id: string, edit: { name?: string; cover?: string; favorite?: boolean }) => call<State>('PATCH', `/api/people/${id}`, edit),
  photo: (id: string, edit: { favorite: boolean }) => call<State>('PATCH', `/api/photos/${id}`, edit),
  remove: (photos: string[]) => call<State>('POST', '/api/photos/delete', { photos }),
  merge: (target: string, sources: string[]) => call<State>('POST', '/api/merge', { target, sources }),
  assign: (faces: string[], to: { person?: string; new?: boolean; name?: string }) => call<State>('POST', '/api/assign', { faces, ...to }),
  questions: () => call<Questions>('GET', '/api/review'),
  answer: (body: { face: string; person: string; answer: 'same' | 'different' | 'unsure' | 'assign'; other?: string; to?: string }) => call<State>('POST', '/api/review', body),
  revisit: () => call<State>('POST', '/api/review/revisit'),
  undo: () => call<State>('POST', '/api/undo'),
}

export const media = (kind: 'thumb' | 'preview' | 'face' | 'original', id: string) => `/media/${kind}/${id}`

/* ---------- reading the state */
const newest = (key: 'date' | 'added') => (a: Photo, b: Photo) => b[key].localeCompare(a[key])
export const photosOf = (state: State, person: string) =>
  state.photos.filter(p => p.faces.some(f => f.person === person)).sort(newest('date'))

/* A group is a set of people, written as their ids joined by +. It follows from the photos, so nothing extra is saved. */
export const groupKey = (ids: string[]) => [...ids].sort().join('+')
const known = (photo: Photo) => [...new Set(photo.faces.flatMap(f => f.person ?? []))]
/** No other face in the photo, not even an ungrouped one. */
export const onlyThem = (photo: Photo, key: string) => photo.faces.every(f => f.person && key.split('+').includes(f.person))
/** Every photo with all of these people; photos of nobody else come first. */
export function photosTogether(state: State, key: string) {
  const ids = key.split('+')
  return state.photos.filter(p => { const here = known(p); return ids.every(id => here.includes(id)) })
    .sort((a, b) => Number(onlyThem(b, key)) - Number(onlyThem(a, key)) || newest('date')(a, b))
}
/** The people of a group, or null when one of them is no longer in the library. */
export function groupPeople(state: State, key: string) {
  const ids = new Set(key.split('+'))
  const people = ranked(state).filter(p => ids.has(p.id))
  return people.length === ids.size ? people : null
}
/** Each set of two or more people that makes up a photo, the most photographed first. */
export function groupsOf(state: State) {
  const keys = new Set(state.photos.map(known).filter(ids => ids.length > 1).map(groupKey))
  return [...keys].map(key => ({ key, people: groupPeople(state, key) ?? [], photos: photosTogether(state, key) }))
    .sort((a, b) => b.photos.length - a.photos.length || a.people.length - b.people.length || a.key.localeCompare(b.key))
}

/** The photos behind a page. The viewer moves through the same list. */
export function photosAt(state: State, place: string[], photo?: string): Photo[] {
  switch (place[0]) {
    case 'people': return photosOf(state, place[1])
    case 'groups': return photosTogether(state, place[1] ?? '')
    case 'favorites': return state.photos.filter(p => p.favorite).sort(newest('date'))
    case 'recent': return [...state.photos].sort(newest('added')).slice(0, 200)
    case 'review': return state.photos.filter(p => p.id === photo)
    default: return [...state.photos].sort(newest('date'))
  }
}
/** Named people first, then those with the most photos. */
export function ranked(state: State) {
  const total = new Map<string, number>()
  for (const photo of state.photos)
    for (const id of new Set(photo.faces.map(f => f.person))) if (id) total.set(id, (total.get(id) ?? 0) + 1)
  return state.people.map(p => ({ ...p, photos: total.get(p.id) ?? 0 }))
    .sort((a, b) => Number(!a.name) - Number(!b.name) || b.photos - a.photos || a.number - b.number)
}
