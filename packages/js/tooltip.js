import { classNamer } from './classes.js'

export function createTooltip(el, { prefix } = {}) {
  const openClass = classNamer(prefix)('tooltip-open')
  return {
    show: () => el.classList.add(openClass),
    hide: () => el.classList.remove(openClass),
    toggle: () => el.classList.toggle(openClass),
    isOpen: () => el.classList.contains(openClass),
  }
}
