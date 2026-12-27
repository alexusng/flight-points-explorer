import { useSyncExternalStore } from 'react'

const wide = matchMedia('(min-width: 64rem)')
const subscribe = (notify: () => void) => {
  wide.addEventListener('change', notify)
  return () => wide.removeEventListener('change', notify)
}

/** True where the layout has room for a side column. Matches Tailwind's `lg`. */
export const useWide = () => useSyncExternalStore(subscribe, () => wide.matches)
