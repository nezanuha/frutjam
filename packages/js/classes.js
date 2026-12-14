/**
 * Frutjam class names as the CSS spells them. With the plugin's `prefix`
 * option set to 'fj', every class is fj-<name>, so the helpers take the same
 * option: classNamer('fj')('tab-active') is 'fj-tab-active'. 'fj-' works too.
 */
export function classNamer(prefix = '') {
  const p = !prefix ? '' : prefix.endsWith('-') ? prefix : `${prefix}-`
  return (name) => p + name
}
