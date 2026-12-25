import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Icon, type IconName } from './icons'
import { useApp } from './context'

/* Only the top layer (viewer, sheet or menu) receives keys, so Escape closes one thing at a time. */
type Handler = (e: KeyboardEvent) => void
const layers: { current: Handler }[] = []
window.addEventListener('keydown', e => layers[layers.length - 1]?.current(e))

export function useKeys(handler: Handler) {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => {
    layers.push(ref)
    return () => { layers.splice(layers.indexOf(ref), 1) }
  }, [])
}

let locks = 0
/** Keeps focus inside a dialog and gives it back afterwards. */
export function useDialog(box: RefObject<HTMLElement | null>, handler: Handler) {
  useKeys(e => {
    if (e.key === 'Tab') {
      const all = [...box.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input, summary, a[href]')].filter(x => x.offsetParent && !x.closest('[inert]'))
      const at = document.activeElement
      if (!all.length) e.preventDefault()
      else if (e.shiftKey && (at === all[0] || at === box.current)) { e.preventDefault(); all[all.length - 1].focus() }
      else if (!e.shiftKey && (at === all[all.length - 1] || !box.current!.contains(at))) { e.preventDefault(); all[0].focus() }
    }
    handler(e)
  })
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const first = box.current?.querySelector<HTMLElement>('[data-focus]') ?? box.current
    first?.focus({ preventScroll: true })
    document.body.classList.toggle('locked', ++locks > 0)
    return () => {
      document.body.classList.toggle('locked', --locks > 0)
      before?.focus({ preventScroll: true })
    }
  }, [])
}

export type Item = { icon: IconName; label: string; run: () => void; filled?: boolean; gap?: boolean }
export type MenuSpec = { at: DOMRect | { x: number; y: number }; title?: string; items: Item[]; onClose?: () => void }

export function Menu({ spec, close }: { spec: MenuSpec; close: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null)
  useDialog(box, e => {
    const all = [...box.current!.querySelectorAll('button')]
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') close()
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1) + (at < 0 && e.key === 'ArrowUp' ? 1 : 0)) % all.length].focus()
    }
  })
  // Next to the thing it belongs to, without covering it when there is room
  useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = box.current!
    const { x, y } = spec.at, aw = 'width' in spec.at ? spec.at.width : 0, ah = 'height' in spec.at ? spec.at.height : 0
    const rtl = document.documentElement.dir === 'rtl', gap = aw ? 8 : 0, edge = 10
    const start = rtl ? x + aw - w : x
    const places = [[start, y + ah + gap], [start, y - h - gap], [x + aw + gap, y], [x - w - gap, y]]
    const fits = ([l, t]: number[]) => l >= edge && t >= edge && l + w <= innerWidth - edge && t + h <= innerHeight - edge
    const inside = (v: number, size: number, room: number) => Math.max(edge, Math.min(v, room - size - edge))
    const clamped = places.map(([l, t]) => [inside(l, w, innerWidth), t]).concat(places.map(([l, t]) => [l, inside(t, h, innerHeight)]))
    const [left, top] = [...places, ...clamped].find(fits) ?? [inside(start, w, innerWidth), inside(y + ah, h, innerHeight)]
    setSpot({ left, top })
  }, [spec])
  return (
    <div className="veil" onPointerDown={e => e.target === e.currentTarget && close()} onContextMenu={e => { e.preventDefault(); close() }}>
      <div className="menu" role="menu" aria-label={spec.title} ref={box} tabIndex={-1} style={spot ?? { visibility: 'hidden' }}>
        {spec.title && <p dir="auto">{spec.title}</p>}
        {spec.items.map(i => (
          <button key={i.label} role="menuitem" className={i.gap ? 'gap' : undefined} onClick={() => { close(); i.run() }}>
            <Icon name={i.icon} size={19} filled={i.filled} /><span>{i.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export function Sheet({ title, close, children, className = '' }: { title: string; close: () => void; children: ReactNode; className?: string }) {
  const { t } = useApp()
  const box = useRef<HTMLDivElement>(null)
  useDialog(box, e => { if (e.key === 'Escape') close() })
  return (
    <div className="veil dark" onPointerDown={e => e.target === e.currentTarget && close()}>
      <div className={`sheet ${className}`} role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
        <header><h2 dir="auto">{title}</h2><button className="round" onClick={close} aria-label={t('close')}><Icon name="close" size={20} /></button></header>
        {children}
      </div>
    </div>
  )
}
