<script setup lang="ts">
import { api } from '../utils/client.ts'
import Attribution from '../components/Attribution.vue'
import LaunchpadTable from '../components/LaunchpadTable.vue'
import PageState from '../components/PageState.vue'
import RoleSplit from '../components/RoleSplit.vue'
import { formatDate, formatPct } from '../utils/format.ts'
import { useApi } from '../composables/useApi.ts'

/** Iframe view: /embed/roles|fairness|underwater?date=YYYY-MM-DD (report date; latest if absent). */
const props = defineProps<{ chart: 'roles' | 'fairness' | 'underwater' }>()
const route = useRoute()
const { data: report, error, loading } = useApi(() => api.report(route.query.date as string | undefined))
const origin = typeof window === 'undefined' ? '' : window.location.origin
</script>

<template>
  <div class="bg-paper p-4 text-ink">
    <PageState :loading="loading" :error="error">
      <div v-if="report">
        <p class="mb-3 font-display text-lg">
          <a :href="`${origin}/r/${report.date}`" target="_blank" rel="noopener" class="font-bold hover:underline">Splitbit</a>
          <span class="text-muted"> · Solana launches of {{ formatDate(report.cohortDate) }}</span>
        </p>
        <RoleSplit v-if="props.chart === 'roles'" :roles="report.roles" compact />
        <LaunchpadTable v-else-if="props.chart === 'fairness'" :rows="report.launchpads" :min-tokens="5" />
        <p v-else class="font-display text-4xl font-bold">
          {{ formatPct(report.roles.find((r) => r.role === 'retail')?.underwater24hPct ?? 0) }}
          <span class="block text-base font-normal text-muted">of retail wallets underwater 24h after launch</span>
        </p>
      </div>
    </PageState>
    <div class="mt-3"><Attribution /></div>
  </div>
</template>
