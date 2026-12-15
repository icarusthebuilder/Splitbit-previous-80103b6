<script setup lang="ts">
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import { IconArrowUpRight } from '@tabler/icons-vue'
import { api } from '../utils/client.ts'
import Attribution from '../components/Attribution.vue'
import PageState from '../components/PageState.vue'
import { formatDate, formatPct, launchpadName, ROLE_BG, ROLE_LABEL } from '../utils/format.ts'
import { profitSplit } from '../utils/profitSplit.ts'
import { rankLaunchpads } from '../utils/rankLaunchpads.ts'
import { useApi } from '../composables/useApi.ts'

const props = defineProps<{ chart: 'roles' | 'fairness' | 'underwater' }>()
const route = useRoute()
const { data: report, error, loading } = useApi(() => api.report(route.query.date as string | undefined))
const minTokens = 5
const split = computed(() => profitSplit(report.value?.roles ?? []))
const ranked = computed(() => rankLaunchpads(report.value?.launchpads ?? [], minTokens))
const lossRate = computed(() => report.value?.roles.find(role => role.role === 'retail')?.underwater24hPct)
const titles = {
  roles: 'Profit by role',
  fairness: 'Launchpad fairness',
  underwater: 'Retail wallets in loss',
}
</script>

<template>
  <main class="embed">
    <article>
      <PageState :loading="loading" :error="error">
        <template v-if="report">
          <header>
            <a :href="`/r/${report.date}`" target="_blank" rel="noopener" aria-label="Open full report on Splitbit">
              <img src="/brand/splitbit.svg" alt="Splitbit" width="80" height="22">
              <IconArrowUpRight aria-hidden="true" />
            </a>
            <time :datetime="report.cohortDate">Solana &middot; {{ formatDate(report.cohortDate) }}</time>
          </header>
          <section>
            <h1>{{ titles[props.chart] }}</h1>
            <template v-if="chart === 'roles'">
              <div v-if="split.ordered.length && report.totals.profitUsd > 0" class="distribution">
                <div class="ring" :style="{ background: split.gradient }">
                  <div><strong>{{ report.coverage.walletsObserved.toLocaleString('en-US') }}</strong>wallets</div>
                </div>
                <ul>
                  <li v-for="role in split.ordered" :key="role.role">
                    <i :class="ROLE_BG[role.role]" aria-hidden="true" />
                    {{ ROLE_LABEL[role.role] }}
                    <b>{{ formatPct(role.profitSharePct, 1) }}</b>
                  </li>
                </ul>
              </div>
              <p v-else>No profit recorded for these launches.</p>
            </template>
            <template v-else-if="chart === 'fairness'">
              <template v-if="ranked.length">
                <ol>
                  <li v-for="row in ranked" :key="row.id" :class="{ limited: row.tokens < minTokens }">
                    <div>
                      <a :href="`/launchpads/${row.id}`" target="_blank" rel="noopener">{{ launchpadName(row.id) }}</a>
                      <small>{{ row.tokens }} {{ row.tokens === 1 ? 'token' : 'tokens' }}{{ row.tokens < minTokens ? '*' : '' }}</small>
                    </div>
                    <div class="track" aria-hidden="true"><i :style="{ width: row.fairness + '%' }" /></div>
                    <b>{{ row.fairness.toFixed(0) }}<small>/100</small></b>
                  </li>
                </ol>
                <p v-if="ranked.some(row => row.tokens < minTokens)">* Fewer than {{ minTokens }} tokens. Too few to compare reliably.</p>
              </template>
              <p v-else>No launchpads measured for this report.</p>
            </template>
            <div v-else-if="lossRate != null" class="loss">
              <strong>{{ formatPct(lossRate) }}</strong>
              <span>24 hours after launch</span>
              <div class="track" aria-hidden="true"><i :style="{ width: lossRate + '%' }" /></div>
            </div>
            <p v-else>No retail loss data for this report.</p>
          </section>
        </template>
      </PageState>
      <footer><Attribution /></footer>
    </article>
  </main>
</template>

<style scoped src="../assets/css/embed.css"></style>
