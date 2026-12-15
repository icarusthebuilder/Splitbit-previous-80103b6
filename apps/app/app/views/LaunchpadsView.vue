<script setup lang="ts">
import { computed } from 'vue'
import { IconChevronDown } from '@tabler/icons-vue'
import { api } from '../utils/client'
import { formatPct } from '../utils/format'
import { useApi } from '../composables/useApi'
import ReportNavigation from '../components/ReportNavigation.vue'
import PageState from '../components/PageState.vue'
import Sparkline from '../components/Sparkline.vue'

const period = useLaunchpadPeriod()
const { data, error, loading } = useApi(() => api.launchpads(period.value))
const groups = computed(() => {
  const ranked = [...(data.value?.items ?? [])].sort((a, b) => b.fairness7d - a.fairness7d)
  return [
    { label: '', rows: ranked.filter(row => row.tokens7d >= 5) },
    { label: 'Small sample', rows: ranked.filter(row => row.tokens7d < 5) },
  ].filter(group => group.rows.length)
})
const hasTrend = computed(() => data.value?.items.some(row => row.trend.length > 1))
</script>

<template>
  <header class="league-head">
    <ReportNavigation />
    <h1>Launchpad rankings</h1>
  </header>
  <section class="league-sheet" aria-label="Launchpad rankings">
    <div class="league-tools">
      <LaunchpadPeriod />
      <LaunchpadScoring />
    </div>
    <PageState :loading="loading" :error="error" :empty="!groups.length" empty-text="Scores appear after the first daily report.">
      <table v-reveal class="league-table">
        <thead><tr><th>Launchpad</th><th>Fairness <small>/ 100</small></th><th>Tokens</th><th class="wide">Insider share</th><th class="wide">Retail in loss</th><th v-if="hasTrend" class="wide">Trend</th></tr></thead>
        <tbody v-for="group in groups" :key="group.label">
          <tr v-if="group.label"><th :colspan="hasTrend ? 6 : 5" scope="rowgroup" class="sample">{{ group.label }} <small>&middot; fewer than 5 tokens</small></th></tr>
          <tr v-for="row in group.rows" :key="row.id">
            <th scope="row"><NuxtLink :to="{ path: `/launchpads/${row.id}`, query: { window: period } }">{{ row.name }}</NuxtLink>
              <details class="league-mobile"><summary :aria-label="`Metrics for ${row.name}`"><IconChevronDown /></summary>
                <span>Insider share {{ formatPct(row.insiderSharePct) }}</span>
                <span>Retail in loss {{ formatPct(row.retailUnderwaterPct) }}</span>
                <Sparkline v-if="row.trend.length > 1" :values="row.trend" :label="`${row.name} fairness trend`" />
              </details>
            </th>
            <td><div class="league-score"><b>{{ row.fairness7d.toFixed(0) }}</b><meter min="0" max="100" :value="row.fairness7d" aria-label="Fairness score" /></div></td>
            <td>{{ row.tokens7d }}</td><td class="wide">{{ formatPct(row.insiderSharePct) }}</td><td class="wide">{{ formatPct(row.retailUnderwaterPct) }}</td>
            <td v-if="hasTrend" class="wide"><Sparkline :values="row.trend" :label="`${row.name} fairness trend`" /></td>
          </tr>
        </tbody>
      </table>
    </PageState>
  </section>
</template>
