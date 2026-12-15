<script setup lang="ts">
import Attribution from '../components/Attribution.vue'
import { computed, ref } from 'vue'
import { api } from '../utils/client.ts'
import LaunchpadTable from '../components/LaunchpadTable.vue'
import PageState from '../components/PageState.vue'
import { useApi } from '../composables/useApi.ts'

const window = ref<'7d' | '30d'>('7d')
const { data, error, loading } = useApi(() => api.launchpads(window.value))
const rows = computed(() =>
  (data.value?.items ?? []).map((l) => ({ id: l.id, name: l.name, fairness: l.fairness7d, tokens: l.tokens7d, insiderSharePct: l.insiderSharePct, retailUnderwaterPct: l.retailUnderwaterPct, trend: l.trend })),
)
</script>

<template>
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 class="font-display text-4xl font-bold">Launchpad Fairness Score</h1>
      <p class="mt-2 max-w-2xl text-muted">
        How fair each launchpad was to ordinary buyers: half the score is the profit insiders did <em>not</em> take, 30% is retail wallets that are not underwater after 24h, 20% is tokens that survived.
      </p>
    </div>
    <div class="flex border border-ink text-sm" role="group" aria-label="Time window">
      <button v-for="w in ['7d', '30d'] as const" :key="w" type="button" class="px-3 py-1" :class="window === w ? 'bg-ink text-paper' : ''" :aria-pressed="window === w" @click="window = w">
        {{ w === '7d' ? 'Last 7 days' : 'Last 30 days' }}
      </button>
    </div>
  </header>
  <PageState :loading="loading" :error="error" :empty="rows.length === 0" empty-text="Scores appear after the first daily report.">
    <div class="mt-8"><LaunchpadTable :rows="rows" /></div>
    <Attribution compact />
  </PageState>
</template>
