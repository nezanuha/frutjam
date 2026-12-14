import { useRef, useCallback } from 'react'
import { classNamer } from '../js/classes.js'

export function useTooltip({ prefix } = {}) {
  const ref = useRef(null)
  const openClass = classNamer(prefix)('tooltip-open')
  return {
    ref,
    show: useCallback(() => ref.current?.classList.add(openClass), [openClass]),
    hide: useCallback(() => ref.current?.classList.remove(openClass), [openClass]),
    toggle: useCallback(() => ref.current?.classList.toggle(openClass), [openClass]),
    isOpen: () => ref.current?.classList.contains(openClass) ?? false,
  }
}
