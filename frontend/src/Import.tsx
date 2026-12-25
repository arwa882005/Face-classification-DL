import { useEffect, useRef, useState } from 'react'
import { useApp } from './context'
import { number } from './i18n'
import { Icon } from './icons'
import { Sheet } from './layers'

const TYPES = '.jpg,.jpeg,.png,.webp,.bmp,.tif,.tiff,.heic,.heif'

/** What is happening now, as text and as a share of the work where that is known. */
export function useProgress() {
  const { t, uploading, status, running } = useApp()
  if (uploading) return { text: t('uploading', uploading), share: (uploading.a - 1) / uploading.b }
  if (!running || !status) return null
  switch (status.state) {
    case 'detecting': return { text: t('detecting', { a: Math.min(status.done + 1, status.total), b: status.total }), share: status.done / Math.max(1, status.total) }
    case 'embedding': return { text: t('embedding'), share: null }
    case 'grouping': return { text: t('grouping'), share: null }
    default: return { text: t('loading'), share: null }
  }
}
export function Bar({ share }: { share: number | null }) {
  return <span className={share === null ? 'progress waiting' : 'progress'} role="progressbar" aria-valuenow={share === null ? undefined : Math.round(share * 100)}><i style={{ width: share === null ? undefined : `${share * 100}%` }} /></span>
}

/** The quiet line at the foot of the sidebar. */
export function Activity() {
  const { t, state, status, running, process, setImporting } = useApp()
  const now = useProgress()
  if (now) return <button className="activity" onClick={() => setImporting(true)} title={now.text}><span>{now.text}</span><Bar share={now.share} /></button>
  if (!state || running) return null
  if (status?.state === 'failed') return <button className="activity" onClick={() => setImporting(true)}><span>{t(status.error === 'models' ? 'errorModels' : 'errorUnknown')}</span></button>
  if (state.photos.some(p => !p.processed)) return <button className="activity link" onClick={process}><span>{t('waiting')}</span></button>
  return null
}

export function ImportSheet() {
  const { t, lang, state, status, running, uploading, finished, results, setImporting, addFiles, process, counted } = useApp()
  const files = useRef<HTMLInputElement>(null), folder = useRef<HTMLInputElement>(null)
  const now = useProgress()
  const names = (list: string[]) => list.length > 3 ? t('moreNames', { names: list.slice(0, 3).join(lang === 'ar' ? '، ' : ', '), n: list.length - 3 }) : list.join(lang === 'ar' ? '، ' : ', ')
  const take = (e: React.ChangeEvent<HTMLInputElement>) => {
    // A folder also holds other kinds of files; they are left out without a message
    addFiles([...e.target.files!].filter(f => !f.webkitRelativePath || TYPES.split(',').some(x => f.name.toLowerCase().endsWith(x))))
    e.target.value = ''
  }
  const failed = !now && status?.state === 'failed'
  return (
    <Sheet title={t('import')} close={() => setImporting(false)} className="import">
      {now ? <div className="working"><strong aria-live="polite">{now.text}</strong><Bar share={now.share} /><p>{status && running && !uploading && status.faces > 0 ? counted('face', status.faces) + ' · ' : ''}{t('background')}</p></div>
        : failed ? <div className="working"><strong role="alert">{t(status!.error === 'models' ? 'errorModels' : 'errorUnknown')}</strong><button className="primary" onClick={process}>{t('retry')}</button></div>
          : finished ? <div className="working"><Icon name="check" size={34} /><strong>{t('finished')}</strong><p>{counted('photo', state!.photos.length)} · {counted('people', state!.people.length)}</p><button className="primary" data-focus onClick={() => { setImporting(false); location.hash = '#/people' }}>{t('people')}</button></div>
            : <div className="dropzone"><Icon name="import" size={34} /><strong>{t('dropHere')}</strong>
              <div className="ends"><button className="primary" data-focus onClick={() => files.current!.click()}>{t('choosePhotos')}</button><button className="quiet" onClick={() => folder.current!.click()}>{t('chooseFolder')}</button></div>
              <p>{t('local')}</p></div>}
      {(results.duplicate > 0 || results.bad.length > 0 || results.lost.length > 0) && <ul className="notes">
        {results.duplicate > 0 && <li>{t('skippedDuplicate', { n: number(lang, results.duplicate) })}</li>}
        {results.bad.length > 0 && <li dir="auto">{t('skippedBad', { names: names(results.bad) })}</li>}
        {results.lost.length > 0 && <li dir="auto">{t('skippedLost', { names: names(results.lost) })}</li>}
      </ul>}
      <input ref={files} type="file" multiple hidden accept={TYPES} onChange={take} />
      <input ref={folder} type="file" multiple hidden onChange={take} {...{ webkitdirectory: '' }} />
    </Sheet>
  )
}

/** Files can be dropped anywhere in the window. */
export function DropArea() {
  const { t, addFiles } = useApp()
  const [over, setOver] = useState(false)
  useEffect(() => {
    let depth = 0
    const files = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => { if (files(e)) { depth++; setOver(true) } }
    const leave = (e: DragEvent) => { if (files(e) && --depth <= 0) { depth = 0; setOver(false) } }
    const stay = (e: DragEvent) => { if (files(e)) e.preventDefault() }
    const drop = (e: DragEvent) => { if (files(e)) { e.preventDefault(); depth = 0; setOver(false); addFiles([...e.dataTransfer!.files]) } }
    const all = { dragenter: enter, dragleave: leave, dragover: stay, drop } as const
    for (const [name, run] of Object.entries(all)) window.addEventListener(name, run as EventListener)
    return () => { for (const [name, run] of Object.entries(all)) window.removeEventListener(name, run as EventListener) }
  }, [addFiles])
  return over ? <div className="dropping"><div><Icon name="import" size={44} /><strong>{t('drop')}</strong></div></div> : null
}
