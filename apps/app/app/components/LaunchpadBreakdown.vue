<script setup lang="ts">
import { IconChevronDown } from '@tabler/icons-vue'
import type { LaunchpadHistory } from '@splitbit/shared'
import { formatDate, formatPct } from '../utils/format'

const props = defineProps<{ days: LaunchpadHistory['days'] }>()
const recent = computed(() => [...props.days].reverse())
</script>

<template>
  <section class="pad-history" v-reveal>
    <details class="home-detail">
      <summary>Daily breakdown <IconChevronDown aria-hidden="true" /></summary>
      <p v-if="days.some(day => day.tokens < 5)">* Small sample of fewer than 5 tokens.</p>
      <table class="league-table" aria-label="Daily launchpad scores">
        <thead><tr>
          <th>Launch date</th><th>Fairness</th><th>Tokens</th>
          <th class="wide">Insider share</th><th class="wide">Retail in loss</th>
          <th class="wide">24h survival</th>
        </tr></thead>
        <tbody>
          <tr v-for="day in recent" :key="day.date">
            <th scope="row">
              <time :datetime="day.date">{{ formatDate(day.date) }}</time>
              <details class="league-mobile">
                <summary :aria-label="`Metrics for ${formatDate(day.date)}`"><IconChevronDown /></summary>
                <span>Insider share {{ formatPct(day.insiderSharePct) }}</span>
                <span>Retail in loss {{ formatPct(day.retailUnderwaterPct) }}</span>
                <span>24h survival {{ formatPct(day.survival24hPct) }}</span>
              </details>
            </th>
            <td>{{ day.fairness.toFixed(1) }}</td>
            <td>{{ day.tokens }}<span v-if="day.tokens < 5">*</span></td>
            <td class="wide">{{ formatPct(day.insiderSharePct) }}</td>
            <td class="wide">{{ formatPct(day.retailUnderwaterPct) }}</td>
            <td class="wide">{{ formatPct(day.survival24hPct) }}</td>
          </tr>
        </tbody>
      </table>
    </details>
  </section>
</template>
