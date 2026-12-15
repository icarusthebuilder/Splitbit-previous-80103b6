<script setup lang="ts">
import { IconChevronDown } from '@tabler/icons-vue'
import type { TokenBreakdown } from '@splitbit/shared'
import { formatSignedUsd, ROLE_BG, ROLE_SINGULAR, shortAddr } from '../utils/format'

const props = defineProps<{ wallets: TokenBreakdown['wallets'] }>()
const expanded = ref(false)
const visibleWallets = computed(() => expanded.value ? props.wallets : props.wallets.slice(0, 10))

function entry(seconds: number | null): string {
  if (seconds === null) return '\u2014'
  if (seconds < 120) return seconds + 's'
  if (seconds < 7200) return Math.round(seconds / 60) + 'm'
  return Math.round(seconds / 3600) + 'h'
}
</script>

<template>
  <section v-reveal class="token-wide" aria-labelledby="wallets">
    <h2 id="wallets">Biggest wallets</h2>
    <p>Ranked by the size of each gain or loss</p>
    <table id="token-wallets" class="home-ranking" aria-labelledby="wallets">
      <thead>
        <tr><th>Wallet</th><th>Role</th><th>First buy</th><th>Net PnL</th></tr>
      </thead>
      <tbody>
        <tr v-for="wallet in visibleWallets" :key="wallet.address">
          <th scope="row">
            <a :href="'https://solscan.io/account/' + wallet.address" target="_blank" rel="noopener">
              {{ shortAddr(wallet.address) }}
            </a>
            <details class="home-detail">
              <summary>Details <IconChevronDown aria-hidden="true" /></summary>
              {{ ROLE_SINGULAR[wallet.role] }}<span v-if="wallet.confidence < 1"> (inferred)</span>
              <small>First buy {{ entry(wallet.entrySecAfterLaunch) }}</small>
            </details>
          </th>
          <td>
            <i :class="ROLE_BG[wallet.role]" />{{ ROLE_SINGULAR[wallet.role] }}
            <small v-if="wallet.confidence < 1">Inferred from average buy price</small>
          </td>
          <td>{{ entry(wallet.entrySecAfterLaunch) }}</td>
          <td>{{ wallet.pnlUsd === null ? '\u2014' : formatSignedUsd(wallet.pnlUsd) }}</td>
        </tr>
      </tbody>
    </table>
    <button v-if="wallets.length > 10" type="button" class="token-toggle"
      :aria-expanded="expanded" aria-controls="token-wallets" @click="expanded = !expanded">
      {{ expanded ? 'Show less' : 'Show all ' + wallets.length }}
      <IconChevronDown aria-hidden="true" />
    </button>
  </section>
</template>
