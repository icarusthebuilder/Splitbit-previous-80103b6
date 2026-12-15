<script setup lang="ts">
import { computed } from 'vue'
import { IconArrowUpRight, IconChevronDown } from '@tabler/icons-vue'
import type { ReportSummary } from '@splitbit/shared'
import type { ApiFailure } from '../utils/client'
import { formatDate } from '../utils/format'
import PageState from '../components/PageState.vue'
import ReportNavigation from '../components/ReportNavigation.vue'

const props = defineProps<{ reports: ReportSummary[]; loading: boolean; error: ApiFailure | null }>()
const latest = computed(() => props.reports[0])
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const monthTitle = (date: string) => monthFormat.format(new Date(date + 'T00:00:00Z'))
const months = computed(() => {
  const groups = new Map<string, ReportSummary[]>()
  for (const report of props.reports.slice(1)) {
    const month = monthTitle(report.date)
    const group = groups.get(month)
    if (group) group.push(report)
    else groups.set(month, [report])
  }
  return [...groups]
})
</script>

<template>
  <header class="archive-head">
    <ReportNavigation />
    <h1>Archive</h1>
    <PageState :loading="loading" :error="error" :empty="!latest" empty-text="The first daily report has not been published yet.">
      <div v-if="latest" class="archive-feature">
        <time :datetime="latest.date" class="archive-date">
          <span>{{ monthTitle(latest.date) }}</span>
          <strong>{{ latest.date.slice(-2) }}</strong>
        </time>
        <div>
          <p>Latest report</p>
          <h2>{{ latest.headline }}</h2>
          <NuxtLink :to="'/r/' + latest.date">Read report <IconArrowUpRight aria-hidden="true" /></NuxtLink>
        </div>
      </div>
    </PageState>
  </header>
  <section v-reveal v-if="!loading && !error && months.length" class="archive-months" aria-label="Previous reports">
    <details v-for="([month, reports], index) in months" :key="month" :open="index === 0">
      <summary>{{ month }} <IconChevronDown aria-hidden="true" /></summary>
      <ul>
        <li v-for="report in reports" :key="report.date">
          <NuxtLink :to="'/r/' + report.date">
            <time :datetime="report.date">{{ formatDate(report.date) }}</time>
            <span>{{ report.headline }}</span>
            <IconArrowUpRight aria-hidden="true" />
          </NuxtLink>
        </li>
      </ul>
    </details>
  </section>
</template>
