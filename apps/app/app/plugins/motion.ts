import type { ObjectDirective } from 'vue'
import { setupIndicator } from '../utils/indicator'

const cleanup = new WeakMap<HTMLElement, () => void>()

function directive(setup: (element: HTMLElement) => () => void): ObjectDirective<HTMLElement> {
  return {
    mounted(element) {
      cleanup.set(element, setup(element))
    },
    unmounted(element) {
      cleanup.get(element)?.()
      cleanup.delete(element)
    },
  }
}

function reveal(element: HTMLElement) {
  if (!('IntersectionObserver' in window)) return () => {}
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return
    observer.disconnect()
    element.classList.add('revealed')
  })
  observer.observe(element)
  return () => observer.disconnect()
}

export default defineNuxtPlugin(({ vueApp }) => {
  vueApp.directive('reveal', directive(reveal))
  vueApp.directive('indicator', directive(setupIndicator))
})
