<script setup lang="ts">
import Attribution from '../components/Attribution.vue'
import type { StandExample, StandResult } from '@splitbit/shared'
import { isSolanaAddress } from '@splitbit/core'
import { computed, onMounted, ref } from 'vue'
import { api, ApiFailure, BASE } from '../utils/client.ts'
import ConnectWallet from '../components/ConnectWallet.vue'
import ShareDialog from '../components/ShareDialog.vue'
import { formatDate, formatSignedUsd, ROLE_BG, ROLE_SINGULAR } from '../utils/format.ts'

const route = useRoute()
const router = useRouter()
const address = ref((route.query.wallet as string) ?? '')
const result = ref<StandResult | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)

async function check() {
  error.value = null
  result.value = null
  const value = address.value.trim()
  if (!isSolanaAddress(value)) {
    error.value = 'That is not a Solana wallet address.'
    return
  }
  busy.value = true
  void router.replace({ query: { wallet: value } })
  try {
    result.value = await api.stand(value, 30)
  } catch (err) {
    error.value = err instanceof ApiFailure ? err.message : 'Something went wrong.'
  } finally {
    busy.value = false
  }
}
// Wallets from the latest report, so anyone without a memecoin wallet can still try it.
const examples = ref<StandExample[]>([])
onMounted(() => {
  if (address.value) void check()
  api.standExamples().then((r) => (examples.value = r.items), () => {})
})

// Share my result: the text and the card both come from the API's summary, never typed by hand.
const origin = typeof window === 'undefined' ? '' : window.location.origin
const shareUrl = computed(() => (result.value ? `${origin}/stand?wallet=${result.value.address}` : ''))
const cardUrl = computed(() => (result.value ? `${BASE}/og/stand/${result.value.address}.png` : ''))
const shareText = computed(() => (result.value?.summary ? `Who got paid on Solana launches? ${result.value.summary.text}\n\nCheck your wallet:` : ''))

function fromWallet(value: string) {
  address.value = value
  void check()
}
</script>

<template>
  <h1 class="font-display text-4xl font-bold">Where do I stand?</h1>
  <p class="mt-2 max-w-2xl text-muted">Paste a Solana wallet. If it traded any launch we sampled in the last 30 days, see its role, its PnL and how it compares with the retail wallets in the same launches.</p>
  <div class="mt-6"><ConnectWallet @address="fromWallet" /></div>
  <p class="mt-3 text-xs uppercase tracking-widest text-muted">or paste any wallet</p>
  <form class="mt-2 flex max-w-2xl gap-2" @submit.prevent="check">
    <input v-model="address" placeholder="Wallet address" spellcheck="false" class="flex-1 border border-ink bg-card px-3 py-2 font-mono text-sm" aria-label="Wallet address" />
    <button :disabled="busy" class="bg-ink px-4 py-2 font-semibold text-paper disabled:opacity-50">{{ busy ? 'Checking…' : 'Check' }}</button>
  </form>
  <p v-if="examples.length" class="mt-3 text-sm text-muted">
    No memecoin wallet? Try one from the latest report:
    <template v-for="(e, n) in examples" :key="e.address">
      <button type="button" class="underline decoration-rule underline-offset-4 hover:text-ink hover:decoration-ink" @click="fromWallet(e.address)">{{ e.label }}</button>{{ n < examples.length - 1 ? ' · ' : '' }}
    </template>
  </p>
  <p v-if="error" class="mt-4 font-semibold">{{ error }}</p>

  <div v-if="result" class="mt-8 space-y-6">
    <p v-if="result.note" class="text-muted">{{ result.note }}</p>
    <div v-if="result.summary" class="border-l-4 bg-card p-4" :class="result.summary.pnlUsd === null ? 'border-rule' : result.summary.pnlUsd >= 0 ? 'border-role-retail' : 'border-role-sniper'">
      <p class="font-display text-2xl">{{ result.summary.text }}</p>
      <p v-if="result.summary.avgEntryPercentile !== null" class="mt-1 text-sm text-muted">
        {{ result.summary.avgEntryPercentile === 0 ? 'Your average first buy came before every retail entry we captured.' : `Your average first buy came later than ${result.summary.avgEntryPercentile}% of retail entries we captured.` }}
      </p>
      <div class="mt-4">
        <ShareDialog
          label="Share my result"
          title="Share this result"
          :url="shareUrl"
          :x-text="shareText"
          :card-url="cardUrl"
          :card-alt="`Share card: ${result.summary.text}`"
        />
      </div>
    </div>
    <table v-if="result.items.length" class="w-full max-w-3xl text-left text-sm">
      <thead class="border-b border-ink text-muted">
        <tr><th class="py-2 font-normal">Token</th><th class="font-normal">Cohort</th><th class="font-normal">Role</th><th class="text-right font-normal">PnL</th></tr>
      </thead>
      <tbody class="divide-y divide-rule">
        <tr v-for="i in result.items" :key="i.mint">
          <td class="py-2"><RouterLink :to="`/t/${i.mint}`" class="underline">{{ i.symbol ?? i.mint.slice(0, 6) }}</RouterLink></td>
          <td class="text-muted">{{ formatDate(i.date) }}</td>
          <td><span class="inline-flex items-center gap-1.5"><span class="inline-block size-2.5 rounded-sm" :class="ROLE_BG[i.role]" />{{ ROLE_SINGULAR[i.role] }}</span></td>
          <td class="text-right font-mono">{{ i.pnlUsd === null ? '—' : formatSignedUsd(i.pnlUsd) }}</td>
        </tr>
      </tbody>
    </table>
    <Attribution v-if="result.items.length" compact />
  </div>
</template>
