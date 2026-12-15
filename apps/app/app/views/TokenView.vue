<script setup lang="ts">
import Attribution from '../components/Attribution.vue'
import { api } from '../utils/client.ts'
import PageState from '../components/PageState.vue'
import RolePnlBars from '../components/RolePnlBars.vue'
import { formatSignedUsd, launchpadName, ROLE_BG, ROLE_SINGULAR, shortAddr } from '../utils/format.ts'
import { useApi } from '../composables/useApi.ts'

const props = defineProps<{ mint: string }>()
const { data, error, loading } = useApi(() => api.token(props.mint))
const entry = (s: number | null) => (s === null ? '—' : s < 120 ? `${s}s` : s < 7200 ? `${Math.round(s / 60)}m` : `${Math.round(s / 3600)}h`)
</script>

<template>
  <PageState :loading="loading" :error="error">
    <article v-if="data" class="space-y-10">
      <header>
        <p class="text-sm uppercase tracking-widest text-muted">{{ launchpadName(data.launchpad ?? '') }} · launched {{ new Date(data.launchedAt).toUTCString().slice(5, 22) }} UTC</p>
        <h1 class="font-display text-4xl font-bold">{{ data.symbol ?? 'Token' }}</h1>
        <p class="mt-1 font-mono text-xs break-all text-muted">
          {{ data.mint }} ·
          <a :href="`https://solscan.io/token/${data.mint}`" target="_blank" rel="noopener" class="underline">Solscan</a> ·
          <a :href="`https://www.geckoterminal.com/solana/tokens/${data.mint}`" target="_blank" rel="noopener" class="underline">GeckoTerminal</a>
        </p>
      </header>

      <section aria-labelledby="net">
        <h2 id="net" class="font-display text-2xl">Net PnL by role, 24h after launch</h2>
        <div class="mt-4"><RolePnlBars :roles="data.roles" /></div>
        <Attribution compact />
      </section>

      <section aria-labelledby="wallets">
        <h2 id="wallets" class="font-display text-2xl">Biggest wallets</h2>
        <div class="overflow-x-auto">
          <table class="mt-4 w-full min-w-[480px] text-left text-sm">
            <thead class="border-b border-ink text-muted">
              <tr><th class="py-2 font-normal">Wallet</th><th class="font-normal">Role</th><th class="text-right font-normal">First buy</th><th class="text-right font-normal">PnL</th></tr>
            </thead>
            <tbody class="divide-y divide-rule">
              <tr v-for="w in data.wallets" :key="w.address">
                <td class="py-2 font-mono"><a :href="`https://solscan.io/account/${w.address}`" target="_blank" rel="noopener" class="underline decoration-rule">{{ shortAddr(w.address) }}</a></td>
                <td>
                  <span class="inline-flex items-center gap-1.5"><span class="inline-block size-2.5 rounded-sm" :class="ROLE_BG[w.role]" />{{ ROLE_SINGULAR[w.role] }}</span>
                  <span v-if="w.confidence < 1" class="ml-1 text-xs text-muted" title="Inferred from average buy price">(inferred)</span>
                </td>
                <td class="text-right font-mono">{{ entry(w.entrySecAfterLaunch) }}</td>
                <td class="text-right font-mono">{{ w.pnlUsd === null ? '—' : formatSignedUsd(w.pnlUsd) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <details class="text-xs text-muted">
        <summary class="cursor-pointer">Sources ({{ data.sources.length }} CoinGecko API calls)</summary>
        <ul class="mt-2 space-y-1 font-mono break-all">
          <li v-for="s in data.sources" :key="s.endpoint">{{ s.endpoint }} · {{ s.fetchedAt }}</li>
        </ul>
      </details>
    </article>
  </PageState>
</template>
