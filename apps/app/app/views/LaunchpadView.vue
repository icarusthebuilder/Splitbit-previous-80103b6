<script setup lang="ts">
import Attribution from '../components/Attribution.vue'
import { computed } from 'vue'
import { api } from '../utils/client.ts'
import LaunchpadTable from '../components/LaunchpadTable.vue'
import PageState from '../components/PageState.vue'
import StatTile from '../components/StatTile.vue'
import { formatPct } from '../utils/format.ts'
import { useApi } from '../composables/useApi.ts'

const props = defineProps<{ id: string }>()
const { data, error, loading } = useApi(() => api.launchpad(props.id))
const latest = computed(() => data.value?.days.at(-1))
const rows = computed(() => [...(data.value?.days ?? [])].reverse().map((d) => ({ ...d, id: d.date, name: d.date })))
</script>

<template>
  <PageState :loading="loading" :error="error">
    <template v-if="data && latest">
      <p class="text-sm uppercase tracking-widest text-muted">Launchpad</p>
      <h1 class="font-display text-4xl font-bold">{{ data.name }}</h1>
      <section class="mt-8 grid gap-6 sm:grid-cols-4">
        <StatTile label="Fairness (latest)" :value="latest.fairness.toFixed(0)" :note="`cohort ${latest.date}`" />
        <StatTile label="Insiders' share" :value="formatPct(latest.insiderSharePct)" />
        <StatTile label="Retail underwater" :value="formatPct(latest.retailUnderwaterPct)" />
        <StatTile label="Survived 24h" :value="formatPct(latest.survival24hPct)" />
      </section>
      <Attribution compact />
      <h2 class="mt-12 font-display text-2xl">By cohort day</h2>
      <div class="mt-4"><LaunchpadTable :rows="rows" :min-tokens="5" :link="false" /></div>
    </template>
  </PageState>
</template>
