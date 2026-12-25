export type Face = { id: string; person: string | null; manual: boolean; box: [number, number, number, number] }
export type Photo = {
  id: string; name: string; width: number; height: number; date: string; dated: boolean; added: string
  processed: boolean; failed: boolean; faces: Face[]
}
export type Person = { id: string; number: number; name: string; cover: string; faces: string[] }
export type Status = {
  state: 'idle' | 'loading' | 'detecting' | 'embedding' | 'grouping' | 'done' | 'failed'
  done: number; total: number; faces: number; seconds: number; error: 'models' | 'unknown' | null
}
export type State = {
  photos: Photo[]; people: Person[]; review: number; unsure: number; undo: string | null; status: Status
}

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
  person: (id: string, edit: { name?: string; cover?: string }) => call<State>('PATCH', `/api/people/${id}`, edit),
}

export const media = (kind: 'thumb' | 'preview' | 'face' | 'original', id: string) => `/media/${kind}/${id}`
