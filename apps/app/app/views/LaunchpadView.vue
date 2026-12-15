<script setup lang="ts">
import { IconActivity, IconArrowLeft, IconUsers, IconWallet } from '@tabler/icons-vue'
import { tokenWeightedMean } from '@splitbit/shared'
import { api } from '../utils/client'
import { formatPct, launchpadName } from '../utils/format'

const props = defineProps<{ id: string }>()
const period = useLaunchpadPeriod()
const { data: history, loading, error } = useApi(() =>
  api.launchpad(props.id, period.value === '30d' ? 30 : 7),
)
const days = computed(() => history.value?.days ?? [])
const summary = computed(() => {
  if (loading.value || error.value || !days.value.length) return null
  const tokens = days.value.reduce((total, day) => total + day.tokens, 0)
  if (!tokens) return null
  const fairness = tokenWeightedMean(days.value, day => day.fairness)
  return {
    tokens,
    fairness: Math.round(fairness * 10) / 10,
    insider: tokenWeightedMean(days.value, day => day.insiderSharePct),
    loss: tokenWeightedMean(days.value, day => day.retailUnderwaterPct),
    survival: tokenWeightedMean(days.value, day => day.survival24hPct),
  }
})
</script>

<template>
  <article>
    <header>
      <ReportNavigation />
      <div class="pad-title">
        <NuxtLink :to="{ path: '/launchpads', query: { window: period } }">
          <IconArrowLeft aria-hidden="true" /> Launchpads
        </NuxtLink>
        <h1>{{ history?.name ?? launchpadName(id) }}</h1>
        <p v-if="summary">
          {{ summary.tokens }} {{ summary.tokens === 1 ? 'token' : 'tokens' }} measured
          <span v-if="summary.tokens < 5" class="home-warning">Small sample</span>
        </p>
      </div>
      <div class="home-profit" v-reveal>
        <LaunchpadPeriod />
        <span>Fairness score</span>
        <strong>
          <CountValue v-if="summary" :value="summary.fairness" />
          <template v-else>&mdash;</template>
          <small>/ 100</small>
        </strong>
        <meter v-if="summary" min="0" max="100" :value="summary.fairness" aria-label="Fairness score" />
      </div>
    </header>
    <PageState :loading="loading" :error="error" :empty="!summary"
      empty-text="No measured launches in this period.">
      <template v-if="summary">
        <LaunchpadTrend :days="days" />
        <section v-reveal class="home-metrics" aria-label="Period averages">
          <div><IconUsers /><span>Insider profit share</span><strong>{{ formatPct(summary.insider) }}</strong></div>
          <div><IconWallet /><span>Retail wallets in loss</span><strong>{{ formatPct(summary.loss) }}</strong></div>
          <div><IconActivity /><span>24h survival</span><strong>{{ formatPct(summary.survival) }}</strong></div>
          <LaunchpadScoring />
        </section>
        <LaunchpadBreakdown :days="days" />
      </template>
    </PageState>
  </article>
</template>
