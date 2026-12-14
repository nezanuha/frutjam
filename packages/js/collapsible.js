import { classNamer } from './classes.js'

export function createCollapsible(el, { prefix } = {}) {
  const openClass = classNamer(prefix)('collapsible-open')

  function syncAria() {
    const isOpen = el.classList.contains(openClass)
    const trigger = el.querySelector('[aria-expanded]')
    if (trigger) trigger.setAttribute('aria-expanded', String(isOpen))
  }

  return {
    open: () => { el.classList.add(openClass); syncAria() },
    close: () => { el.classList.remove(openClass); syncAria() },
    toggle: () => { el.classList.toggle(openClass); syncAria() },
    isOpen: () => el.classList.contains(openClass),
  }
}
