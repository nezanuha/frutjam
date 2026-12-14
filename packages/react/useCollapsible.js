import { useRef, useCallback } from 'react'
import { classNamer } from '../js/classes.js'

export function useCollapsible({ prefix } = {}) {
  const ref = useRef(null)
  const openClass = classNamer(prefix)('collapsible-open')

  function syncAria() {
    if (!ref.current) return
    const isOpen = ref.current.classList.contains(openClass)
    const trigger = ref.current.querySelector('[aria-expanded]')
    if (trigger) trigger.setAttribute('aria-expanded', String(isOpen))
  }

  return {
    ref,
    open: useCallback(() => { ref.current?.classList.add(openClass); syncAria() }, [openClass]),
    close: useCallback(() => { ref.current?.classList.remove(openClass); syncAria() }, [openClass]),
    toggle: useCallback(() => { ref.current?.classList.toggle(openClass); syncAria() }, [openClass]),
    isOpen: () => ref.current?.classList.contains(openClass) ?? false,
  }
}
