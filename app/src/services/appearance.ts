import type { Theme } from '../types'

const system = matchMedia('(prefers-color-scheme: light)')
let current: Theme = 'dark'

/** Les couleurs des deux apparences sont dans index.css ; ici on choisit seulement laquelle s'applique */
export function applyTheme(theme: Theme) {
  current = theme
  const light = theme === 'light' || (theme === 'auto' && system.matches)
  const root = document.documentElement
  root.dataset.appearance = light ? 'light' : 'dark'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--color-bg').trim())
}

system.addEventListener('change', () => applyTheme(current))
