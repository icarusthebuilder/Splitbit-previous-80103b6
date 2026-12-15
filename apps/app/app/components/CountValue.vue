<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{ value: number; format?: (value: number) => string }>()
const target = ref<HTMLElement>()
const display = ref('')
const format = (value: number) => props.format?.(value) ?? Math.round(value).toLocaleString('en-US')
const final = computed(() => format(props.value))

watch([target, () => props.value], ([element, value], _, cleanup) => {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  display.value = final.value
  if (!element || media.matches || !value || !('IntersectionObserver' in window)) return
  let frame = 0
  function finish() {
    cancelAnimationFrame(frame)
    observer.disconnect()
    media.removeEventListener('change', finish)
    display.value = final.value
  }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return
    observer.disconnect()
    const start = performance.now()
    function tick(now: number) {
      const progress = Math.max(0, (now - start) / 850)
      if (progress >= 1) return finish()
      display.value = format(value * (1 - (1 - progress) ** 3))
      frame = requestAnimationFrame(tick)
    }
    tick(start)
  })
  display.value = format(0)
  observer.observe(element)
  media.addEventListener('change', finish)
  cleanup(finish)
}, { flush: 'post' })
</script>

<template>
  <span ref="target" class="count-value">
    <span :class="{ 'opacity-0': display && display !== final }">{{ final }}</span>
    <span v-if="display && display !== final" aria-hidden="true" class="absolute inset-0 select-none">{{ display }}</span>
  </span>
</template>

<style scoped>
.count-value { position: relative; display: inline-block; white-space: nowrap; font-variant-numeric: tabular-nums; }
.count-value, .count-value span { font: inherit; color: inherit; }
</style>
