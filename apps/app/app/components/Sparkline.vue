<script setup lang="ts">
import { computed } from 'vue'

/** Tiny trend line of daily fairness (0–100 fixed scale, so rows compare). */
const props = defineProps<{ values: number[]; label: string }>()
const W = 80
const H = 24
const path = computed(() => {
  const v = props.values
  if (v.length < 2) return ''
  return v.map((y, i) => `${i ? 'L' : 'M'}${((i / (v.length - 1)) * (W - 4) + 2).toFixed(1)},${(H - 2 - (y / 100) * (H - 4)).toFixed(1)}`).join(' ')
})
const last = computed(() => props.values.at(-1))
</script>

<template>
  <svg v-if="values.length >= 2" :width="W" :height="H" :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`${label}: ${values.join(', ')}`">
    <path :d="path" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
    <circle :cx="W - 2" :cy="H - 2 - ((last ?? 0) / 100) * (H - 4)" r="2.5" fill="currentColor" />
  </svg>
  <span v-else class="text-xs text-muted">—</span>
</template>
