const paths = {
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M14.5 5.5L8 12l6.5 6.5',
  next: 'M9.5 5.5L16 12l-6.5 6.5',
  search: 'M11 4.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM15.8 15.8L20 20',
  look: 'M12 3.5a8.5 8.5 0 100 17zM12 3.5a8.5 8.5 0 110 17',
  face: 'M4.5 8.5v-2a2 2 0 012-2h2M15.500 4.500h2a2 2 0 012 2v2M19.500 15.500v2a2 2 0 01-2 2h-2M8.500 19.500h-2a2 2 0 01-2-2v-2M9.500 10v.6M14.500 10v.6M9.200 14.300c1.700 1.400 3.900 1.400 5.600 0',
}
/** Direction icons turn around in right-to-left layouts. */
export function Icon({ name, size = 22 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg className={name === 'back' || name === 'next' ? 'icon turns' : 'icon'} width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {name === 'look' && <path d="M12 3.500a8.500 8.500 0 000 17z" fill="currentColor" stroke="none" />}
      <path d={paths[name]} />
    </svg>
  )
}
