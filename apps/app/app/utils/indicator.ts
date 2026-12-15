let previousTab: string | null = null

export function setupIndicator(container: HTMLElement): () => void {
  const tabs = Array.from(container.querySelectorAll<HTMLElement>('a,button'))
  const main = container.matches('.home-top > nav')
  const active = () => tabs.find(tab => tab.matches('[aria-current], [aria-pressed=true]'))
  const indicator = document.createElement('i')
  indicator.className = 'tab-indicator'
  indicator.ariaHidden = 'true'
  container.prepend(indicator)

  function move(tab?: HTMLElement) {
    indicator.style.opacity = tab ? '1' : '0'
    if (!tab) return
    indicator.style.width = tab.offsetWidth + 'px'
    indicator.style.height = tab.offsetHeight + 'px'
    indicator.style.transform = `translate(${tab.offsetLeft}px,${tab.offsetTop}px)`
  }

  const events = new AbortController()
  const options = { signal: events.signal }
  const reset = () => move(active())
  const update = () => {
    reset()
    if (main) previousTab = active()?.getAttribute('href') ?? null
  }
  if (main && previousTab) {
    move(tabs.find(tab => tab.getAttribute('href') === previousTab))
    indicator.getBoundingClientRect()
  }
  update()
  if (!container.matches('.league-period')) {
    for (const tab of tabs) {
      tab.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'touch') move(tab)
      }, options)
      tab.addEventListener('focus', () => move(tab), options)
    }
    container.addEventListener('pointerleave', reset, options)
    container.addEventListener('focusout', reset, options)
  }
  const resize = new ResizeObserver(reset)
  tabs.forEach(tab => resize.observe(tab))
  const selection = new MutationObserver(update)
  selection.observe(container, { subtree: true, attributeFilter: ['aria-current', 'aria-pressed'] })
  return () => {
    events.abort()
    resize.disconnect()
    selection.disconnect()
    indicator.remove()
  }
}
