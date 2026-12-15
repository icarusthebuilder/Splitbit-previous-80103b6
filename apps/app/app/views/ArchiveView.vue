<script setup lang="ts">
import { api } from '../utils/client.ts'
import PageState from '../components/PageState.vue'
import { formatDate } from '../utils/format.ts'
import { useApi } from '../composables/useApi.ts'

const { data, error, loading } = useApi(() => api.reports(90))
</script>

<template>
  <h1 class="font-display text-3xl">Archive</h1>
  <PageState :loading="loading" :error="error" :empty="data?.items.length === 0" empty-text="The first daily report has not been published yet.">
    <ul class="mt-6 divide-y divide-rule">
      <li v-for="r in data?.items" :key="r.date" class="py-3">
        <RouterLink :to="`/r/${r.date}`" class="hover:underline">
          <span class="font-mono text-sm text-muted">{{ formatDate(r.date) }}</span>
          <span class="ml-3">{{ r.headline }}</span>
        </RouterLink>
      </li>
    </ul>
  </PageState>
</template>
