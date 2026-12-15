<script setup lang="ts">
import type { LaunchpadHistory } from '@splitbit/shared'
import { formatDate } from '../utils/format'

const props = defineProps<{ days: LaunchpadHistory['days'] }>()
const selected = ref(props.days.at(-1))
const first = computed(() => props.days[0])
const last = computed(() => props.days.at(-1))
const dayIndex = (date: string): number => Date.parse(date) / 86400000
const span = computed(() => first.value && last.value
  ? dayIndex(last.value.date) - dayIndex(first.value.date) + 1 : 1)
</script>

<template>
  <section v-reveal class="pad-trend" aria-labelledby="trend-heading">
    <h2 id="trend-heading">Fairness over time</h2>
    <p v-if="selected" aria-live="polite">
      <strong>{{ selected.fairness.toFixed(1) }}</strong>
      {{ formatDate(selected.date) }} &middot; {{ selected.tokens }}
      {{ selected.tokens === 1 ? 'token' : 'tokens' }}
      <span v-if="selected.tokens < 5"> &middot; Small sample</span>
    </p>
    <div v-if="first && last" class="pad-plot">
      <div class="pad-axis" aria-hidden="true"><span>100</span><span>50</span><span>0</span></div>
      <div class="pad-bars" :style="{ gridTemplateColumns: `repeat(${span}, 1fr)` }">
        <button v-for="day in days" :key="day.date" type="button"
          :style="{ gridColumn: dayIndex(day.date) - dayIndex(first.date) + 1 }"
          :aria-label="`${formatDate(day.date)}, fairness ${day.fairness}, ${day.tokens} tokens`"
          :aria-pressed="selected?.date === day.date"
          @pointerenter="selected = day" @focus="selected = day" @click="selected = day">
          <i :style="{ height: day.fairness + '%' }" />
        </button>
      </div>
      <div class="pad-dates">
        <span>{{ formatDate(first.date) }}</span>
        <span v-if="span > 1">{{ formatDate(last.date) }}</span>
      </div>
    </div>
  </section>
</template>
