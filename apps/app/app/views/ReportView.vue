<script setup lang="ts">
import Attribution from '../components/Attribution.vue'
import { computed } from 'vue'
import { api, BASE } from '../utils/client.ts'
import LaunchpadTable from '../components/LaunchpadTable.vue'
import PageState from '../components/PageState.vue'
import RoleSplit from '../components/RoleSplit.vue'
import ShareDialog from '../components/ShareDialog.vue'
import StatTile from '../components/StatTile.vue'
import { formatDate, formatPct, formatUsd, launchpadName } from '../utils/format.ts'
import { useApi } from '../composables/useApi.ts'

/** `/` shows the latest report, `/r/:date` an archived one. */
const props = defineProps<{ date?: string }>()
const { data: report, error, loading } = useApi(() => api.report(props.date))

const share = (role: string) => report.value?.roles.find((r) => r.role === role)?.profitSharePct ?? 0
const insiders = computed(() => share('developer') + share('sniper'))
const retail = computed(() => report.value?.roles.find((r) => r.role === 'retail'))
const spread = computed(() => report.value?.concentration)
// Share panel: the post text is built from the report itself.
const origin = typeof window === 'undefined' ? '' : window.location.origin
const shareText = computed(() => (report.value ? `Who got paid on Solana launches (${formatDate(report.value.cohortDate)})?\n\n${report.value.headline}` : ''))
const KIND = { change: 'Change', launchpad: 'Launchpads', lesson: 'Lesson' } as const
</script>

<template>
  <PageState :loading="loading" :error="error">
    <article v-if="report" class="space-y-12">
      <header>
        <p class="text-sm uppercase tracking-widest text-muted">Solana launches of {{ formatDate(report.cohortDate) }} · measured 24h later</p>
        <h1 class="mt-3 max-w-4xl font-display text-4xl font-bold leading-tight md:text-5xl">{{ report.headline }}</h1>
        <p v-if="report.coverage.insufficient" class="mt-4 border-l-4 border-role-sniper bg-card px-3 py-2 text-sm">
          Small sample: only {{ report.coverage.measured }} measured tokens. Treat these numbers as early signals.
        </p>
        <div class="mt-6">
          <ShareDialog
            label="Share report"
            title="Share this report"
            :url="`${origin}/r/${report.date}`"
            :x-text="shareText"
            :card-url="`${BASE}/og/${report.date}.png`"
            :card-alt="`Share card: ${report.headline}`"
            :thread="report.thread"
            :embed-date="report.date"
          />
        </div>
      </header>

      <section aria-labelledby="who">
        <h2 id="who" class="font-display text-2xl">Who got the profit</h2>
        <p class="mb-4 text-sm text-muted">Share of the profit cashed out (positive realized PnL) by {{ report.coverage.walletsObserved.toLocaleString('en-US') }} observed wallets. Paper gains are not counted as paid.</p>
        <RoleSplit :roles="report.roles" />
        <p v-if="spread?.topTokens.length" class="mt-4 max-w-3xl text-sm leading-relaxed">
          <span class="font-semibold">Concentrated:</span>{{ ' ' }}
          <template v-for="(t, n) in spread.topTokens" :key="t.mint">
            <RouterLink :to="`/t/${t.mint}`" class="underline decoration-rule underline-offset-4 hover:decoration-ink">{{ t.symbol }}</RouterLink>
            made {{ formatPct(t.profitSharePct) }} (insiders {{ formatPct(t.insiderSharePct) }}){{ n < spread.topTokens.length - 1 ? ', ' : '. ' }}
          </template>
          In the typical launch (median of {{ spread.launchesWithProfit }} with ${{ spread.minProfitUsd }}+ cashed out), insiders took
          <span class="font-semibold">{{ formatPct(spread.medianInsiderSharePct) }}</span>.
        </p>
        <Attribution compact />
      </section>

      <section class="grid gap-6 sm:grid-cols-2 lg:grid-cols-4" aria-label="Key numbers">
        <StatTile label="Insiders' share" :value="formatPct(insiders)" :note="spread ? `developers + snipers · typical launch ${formatPct(spread.medianInsiderSharePct)}` : 'developers + snipers'" />
        <StatTile label="Retail underwater" :value="formatPct(retail?.underwater24hPct ?? 0)" :note="`of ${retail?.wallets ?? 0} retail wallets, after 24h`" />
        <StatTile label="Survived 24h" :value="formatPct(report.totals.survival24hPct)" :note="`of ${report.coverage.measured} sampled launches`" />
        <StatTile label="Cashed out / lost" :value="formatUsd(report.totals.profitUsd)" :note="`profit cashed out · ${formatUsd(report.totals.lossUsd)} down for wallets in the red`" />
      </section>

      <section v-if="report.insights.length" aria-labelledby="meaning" class="border-y border-rule py-6">
        <h2 id="meaning" class="font-display text-2xl">What this means</h2>
        <ul class="mt-4 space-y-3">
          <li v-for="(i, n) in report.insights" :key="n" class="grid gap-1 sm:grid-cols-[7rem_1fr]">
            <span class="text-xs uppercase tracking-widest text-muted sm:pt-1">{{ KIND[i.kind] }}</span>
            <span class="text-lg leading-snug">{{ i.text }}</span>
          </li>
        </ul>
      </section>

      <section v-if="report.launchpads.length" aria-labelledby="lps">
        <div class="flex items-baseline justify-between">
          <h2 id="lps" class="font-display text-2xl">Launchpads, this cohort</h2>
          <RouterLink to="/launchpads" class="text-sm underline">7-day league →</RouterLink>
        </div>
        <div class="mt-4"><LaunchpadTable :rows="report.launchpads" :min-tokens="5" /></div>
        <Attribution compact />
      </section>

      <section v-if="report.topTokens.length" aria-labelledby="lopsided">
        <h2 id="lopsided" class="font-display text-2xl">Most lopsided launches</h2>
        <p class="text-sm text-muted">Tokens with $1k+ of profit cashed out where insiders took the most.</p>
        <ol class="mt-4 divide-y divide-rule">
          <li v-for="(t, n) in report.topTokens" :key="t.mint" class="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5">
            <span class="w-5 font-mono text-muted">{{ n + 1 }}</span>
            <RouterLink :to="`/t/${t.mint}`" class="font-semibold underline decoration-rule underline-offset-4 hover:decoration-ink">{{ t.symbol }}</RouterLink>
            <span class="text-sm text-muted">{{ launchpadName(t.launchpad) }}</span>
            <span class="basis-full pl-9 font-mono text-sm sm:ml-auto sm:basis-auto sm:pl-0">insiders {{ formatPct(t.insiderSharePct) }} · retail underwater {{ formatPct(t.retailUnderwaterPct) }}</span>
          </li>
        </ol>
      </section>

      <footer class="space-y-1 text-xs text-muted">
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
      </footer>
    </article>
  </PageState>
</template>
