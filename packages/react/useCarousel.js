import { useRef, useCallback, useState } from 'react'
import { classNamer } from '../js/classes.js'

export function useCarousel({ prefix } = {}) {
  const ref = useRef(null)
  const [current, setCurrent] = useState(0)
  const itemSelector = `.${classNamer(prefix)('carousel-item')}`

  const goTo = useCallback((index) => {
    if (!ref.current) return
    const items = Array.from(ref.current.querySelectorAll(itemSelector))
    if (!items.length) return
    const next = Math.max(0, Math.min(index, items.length - 1))
    setCurrent(next)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    items[next].scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest', inline: 'start' })
  }, [itemSelector])

  return {
    ref,
    current,
    goTo,
    next: useCallback(() => goTo(current + 1), [current, goTo]),
    prev: useCallback(() => goTo(current - 1), [current, goTo]),
  }
}
