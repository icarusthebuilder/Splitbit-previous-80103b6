<script setup lang="ts">
import { IconArrowLeft, IconChevronDown } from '@tabler/icons-vue'
import { api } from '../utils/client'
import { formatPct, formatUsd, launchpadName, shortAddr } from '../utils/format'

const props = defineProps<{ mint: string }>()
const { data: token, error, loading } = useApi(() => api.token(props.mint))
const summary = computed(() => token.value?.summary)
const measuredRoles = computed(() => token.value?.roles.flatMap(role => {
  if (!summary.value) return [role]
  const measured = summary.value.roles.find(group => group.role === role.role)
  return measured?.wallets ? [{ ...role, wallets: measured.wallets }] : []
}) ?? [])
const previous = ref('/')
onMounted(() => {
  const back = window.history.state?.back
  if (typeof back === 'string' && /^\/(stand|r\/\d{4}-\d{2}-\d{2})?(?:[?#]|$)/.test(back)) {
    previous.value = back
  }
})
const backLabel = computed(() => previous.value.startsWith('/stand') ? 'Wallet results'
  : previous.value.startsWith('/r/') ? 'Daily report' : 'Today')
const launchTime = computed(() => token.value
  ? new Date(token.value.launchedAt).toUTCString().slice(5, 22) + ' UTC' : '')
const percent = (value: number) => formatPct(value, 1)
</script>

<template>
  <article>
    <header>
      <ReportNavigation :archive-detail="previous.startsWith('/r/')" />
      <div class="token-title">
        <NuxtLink :to="previous"><IconArrowLeft aria-hidden="true" /> {{ backLabel }}</NuxtLink>
        <h1>{{ token?.symbol || shortAddr(mint) }}</h1>
        <template v-if="token">
          <p>
            <NuxtLink v-if="token.launchpad" :to="'/launchpads/' + encodeURIComponent(token.launchpad)">
              {{ launchpadName(token.launchpad) }}
            </NuxtLink>
            <time :datetime="token.launchedAt">{{ launchTime }}</time>
          </p>
          <TokenLinks :mint="token.mint" />
        </template>
      </div>
      <div v-if="summary" v-reveal class="home-profit">
        <span>Insider profit share &middot; First 24h</span>
        <strong>
          <CountValue v-if="summary.insiderSharePct != null" :value="summary.insiderSharePct" :format="percent" />
          <template v-else>&mdash;</template>
        </strong>
        <small v-if="summary.profitUsd == null">No reported PnL</small>
        <small v-else-if="!summary.profitUsd">No realized profit</small>
        <small v-else>{{ formatUsd(summary.profitUsd) }} cashed out across all roles</small>
      </div>
    </header>
    <PageState :loading="loading" :error="error">
      <template v-if="token">
        <section v-if="summary?.profitUsd" v-reveal aria-labelledby="who">
          <h2 id="who">Who cashed out?</h2>
          <HomeProfitSplit :roles="summary.roles" :wallets="summary.wallets" />
        </section>
        <section v-reveal :class="{ 'token-wide': !summary?.profitUsd }" aria-labelledby="net">
          <h2 id="net">Net PnL by role</h2>
          <p v-if="measuredRoles.length">Realized and unrealized gains and losses at 24h</p>
          <RolePnlBars v-if="measuredRoles.length" :roles="measuredRoles" />
          <p v-else>No wallet PnL reported yet.</p>
        </section>
        <TokenWallets v-if="token.wallets.length" :wallets="token.wallets" />
        <footer v-if="token.sources.length">
          <details class="home-detail">
            <summary>Sources ({{ token.sources.length }}) <IconChevronDown aria-hidden="true" /></summary>
            <ul>
              <li v-for="(source, index) in token.sources" :key="index">
                <code>{{ source.endpoint }}</code>
                <time :datetime="source.fetchedAt">{{ source.fetchedAt }}</time>
              </li>
            </ul>
          </details>
        </footer>
      </template>
    </PageState>
  </article>
</template>
