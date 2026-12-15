<script setup lang="ts">
import { IconArrowLeft, IconShare2, IconChevronDown, IconUsers, IconWallet, IconActivity } from '@tabler/icons-vue'
import ReportNavigation from '../components/ReportNavigation.vue'
import HomeProfitSplit from '../components/HomeProfitSplit.vue'
import { computed } from 'vue'
import { api, BASE } from '../utils/client.ts'
import LaunchpadTable from '../components/LaunchpadTable.vue'
import PageState from '../components/PageState.vue'
import ShareDialog from '../components/ShareDialog.vue'
import { formatDate, formatPct, formatUsd, launchpadName } from '../utils/format.ts'
import { useApi } from '../composables/useApi.ts'

/** `/` shows the latest report, `/r/:date` an archived one. */
const props = defineProps<{ date?: string; home?: boolean }>()
const { data: report, error, loading } = useApi(() => api.report(props.date))

const share = (role: string) => report.value?.roles.find((r) => r.role === role)?.profitSharePct ?? 0
const insiders = computed(() => share('developer') + share('sniper'))
const retail = computed(() => report.value?.roles.find((r) => r.role === 'retail'))
const spread = computed(() => report.value?.concentration)
// Share panel: the post text is built from the report itself.
const origin = typeof window === 'undefined' ? '' : window.location.origin
const shareText = computed(() => (report.value ? `Who got paid on Solana launches (${formatDate(report.value.cohortDate)})?\n\n${report.value.headline}` : ''))
const leadInsight = computed(() => report.value?.insights.find(insight => insight.kind === 'change') ?? report.value?.insights[0])
const moreInsights = computed(() => report.value?.insights.filter(insight => insight !== leadInsight.value) ?? [])
</script>

<template>
  <div v-if="!home && (loading || error)" class="edition-status">
    <ReportNavigation archive-detail />
    <PageState :loading="loading" :error="error" />
    <NuxtLink to="/reports">Back to Archive</NuxtLink>
  </div>
  <PageState v-else :loading="loading" :error="error">
    <article v-if="report" class="space-y-12">
      <header>
        <ReportNavigation :archive-detail="!home" />
        <div v-if="home" class="home-title">
          <p>{{ formatDate(report.cohortDate) }} &middot; First 24 hours</p>
          <h1>Solana launch report</h1>
        </div>
        <div v-else class="edition-title">
          <NuxtLink to="/reports"><IconArrowLeft aria-hidden="true" /> Archive</NuxtLink>
          <h1>{{ report.headline }}</h1>
        </div>
        <p v-if="report.coverage.insufficient" class="home-warning">
          Small sample &middot; {{ report.coverage.measured }} tokens measured
        </p>
        <div v-reveal class="home-profit">
          <div v-if="!home" class="edition-dates">
            <span>Published <time :datetime="report.date">{{ formatDate(report.date) }}</time></span>
            <span>Solana launches <time :datetime="report.cohortDate">{{ formatDate(report.cohortDate) }}</time></span>
          </div>
          <span>Profit cashed out</span>
          <strong><CountValue :value="report.totals.profitUsd" :format="formatUsd" /></strong>
          <small>Wallets in the red lost {{ formatUsd(report.totals.lossUsd) }}</small>
        </div>
        <div class="home-share">
          <ShareDialog
            label="Share report"
            title="Share this report"
            :url="`${origin}/r/${report.date}`"
            :x-text="shareText"
            :card-url="`${BASE}/og/${report.date}.png`"
            :card-alt="`Share card: ${report.headline}`"
            :thread="report.thread"
            :embed-date="report.date"
            :launchpad-count="report.launchpads.length"
          ><template #trigger><IconShare2 aria-hidden="true" /></template></ShareDialog>
        </div>
      </header>

      <section v-reveal aria-labelledby="who">
        <h2 id="who" class="font-display text-2xl">Who cashed out?</h2>
        <HomeProfitSplit :show-loss-rate="!home" :roles="report.roles" :wallets="report.coverage.walletsObserved" />
        <details v-if="spread?.topTokens.length" class="home-detail">
          <summary>Profit by token <IconChevronDown /></summary>
          <ul><li v-for="token in spread.topTokens" :key="token.mint">
            <RouterLink :to="`/t/${token.mint}`">{{ token.symbol }}</RouterLink>
            <span>{{ formatPct(token.profitSharePct) }} of profit &middot; insiders took {{ formatPct(token.insiderSharePct) }}</span>
          </li></ul>
          <p>Median insider share: {{ formatPct(spread.medianInsiderSharePct) }} across {{ spread.launchesWithProfit }} launches with at least {{ formatUsd(spread.minProfitUsd) }} in realized profit.</p>
        </details>
      </section>

      <section v-reveal class="home-metrics" aria-label="Key metrics">
        <div><IconUsers /><span>Insider profit share</span><strong><CountValue :value="insiders" :format="formatPct" /></strong></div>
        <div><IconWallet /><span>Retail wallets in loss</span><strong><CountValue :value="retail?.underwater24hPct ?? 0" :format="formatPct" /></strong></div>
        <div><IconActivity /><span>24h survival</span><strong><CountValue :value="report.totals.survival24hPct" :format="formatPct" /></strong></div>
        <details class="home-detail"><summary>Metric details <IconChevronDown /></summary>
          <p>Insiders include developers and snipers. Losses cover {{ retail?.wallets ?? 0 }} retail wallets. Survival is measured across {{ report.coverage.measured }} launches after 24 hours.</p>
        </details>
      </section>
      <section v-reveal v-if="leadInsight" class="home-insights">
        <details class="home-detail"><summary>Insights <IconChevronDown /></summary>
          <p>{{ leadInsight.text }}</p><p v-for="insight in moreInsights" :key="insight.text">{{ insight.text }}</p>
        </details>
      </section>
      <section v-reveal v-if="report.launchpads.length" aria-labelledby="lps">
        <div class="flex items-baseline justify-between">
          <h2 id="lps" class="font-display text-2xl">Launchpads</h2>
          <RouterLink to="/launchpads" class="text-sm underline">7-day league →</RouterLink>
        </div>
        <div class="mt-4"><LaunchpadTable :rows="report.launchpads" :min-tokens="5" /></div>
      </section>

      <section v-reveal v-if="report.topTokens.length" aria-labelledby="lopsided">
        <h2 id="lopsided" class="font-display text-2xl">Highest insider share</h2>
        <p class="text-sm text-muted">Tokens with $1k+ of profit cashed out where insiders took the most.</p>
        <table class="home-ranking"><caption class="sr-only">Highest insider share by token</caption>
          <thead><tr><th>Token</th><th>Insider share</th><th>Retail in loss</th></tr></thead>
          <tbody><tr v-for="token in report.topTokens" :key="token.mint"><td><RouterLink :to="`/t/${token.mint}`">{{ token.symbol }}</RouterLink><small>{{ launchpadName(token.launchpad) }}</small></td><td>{{ formatPct(token.insiderSharePct) }}</td><td>{{ formatPct(token.retailUnderwaterPct) }}</td></tr></tbody>
        </table>
      </section>

      <footer class="space-y-1 text-xs text-muted">
        <details class="home-detail">
          <summary>Report details <IconChevronDown /></summary>
        <p>
          {{ report.coverage.launchesSeen.toLocaleString('en-US') }} launches seen · {{ report.coverage.sampled }} sampled · {{ report.coverage.measured }} measured at 24h ·
          methodology v{{ report.methodologyVersion }} · <RouterLink to="/methodology" class="underline">how this is measured</RouterLink>
        </p>
        <p class="font-mono break-all">
          Report hash {{ report.commit.hash }}
          <template v-if="report.commit.tx">
            ·
            <a :href="`https://solscan.io/tx/${report.commit.tx}${report.commit.cluster === 'mainnet' ? '' : '?cluster=devnet'}`" target="_blank" rel="noopener" class="underline">
              committed on Solana{{ report.commit.cluster === 'mainnet' ? '' : ' devnet' }} (Memo)
            </a>
          </template>
        </p>
        </details>
      </footer>
    </article>
  </PageState>
</template>
