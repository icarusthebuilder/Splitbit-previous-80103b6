<script setup lang="ts">
import { IconWallet, IconChevronDown } from '@tabler/icons-vue'
import ReportNavigation from '../components/ReportNavigation.vue'
import type { StandExample, StandResult } from '@splitbit/shared'
import { isSolanaAddress } from '@splitbit/core'
import { computed, onMounted, ref } from 'vue'
import { api, ApiFailure, BASE } from '../utils/client.ts'
import ConnectWallet from '../components/ConnectWallet.vue'
import ShareDialog from '../components/ShareDialog.vue'
import { formatDate, formatSignedUsd, ROLE_SINGULAR } from '../utils/format.ts'

const route = useRoute()
const router = useRouter()
const address = ref(typeof route.query.wallet === 'string' ? route.query.wallet : '')
const result = ref<StandResult | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)

let lookup = 0
const reported = computed(() => result.value?.items.filter(token => token.pnlUsd !== null).length ?? 0)

async function check() {
  const request = ++lookup
  busy.value = false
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
    const response = await api.stand(value, 30)
    if (request === lookup) result.value = response
  } catch (err) {
    if (request !== lookup) return
    error.value = err instanceof ApiFailure ? err.message : 'Something went wrong.'
  } finally {
    if (request === lookup) busy.value = false
  }
}
// Wallets from the latest report, so anyone without a memecoin wallet can still try it.
const exampleMenu = ref<HTMLDetailsElement | null>(null)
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
  if (exampleMenu.value) exampleMenu.value.open = false
  address.value = value
  void check()
}
</script>

<template>
  <header class="stand-head">
    <ReportNavigation />
    <div class="stand-lookup">
      <div><h1>Where do I stand?</h1><p>See how your wallet did on Solana launches sampled in the last 30 days.</p></div>
      <div class="stand-glass">
        <form @submit.prevent="check">
          <label for="stand-wallet"><IconWallet aria-hidden="true" /> Wallet address</label>
          <div class="stand-input"><input id="stand-wallet" v-model="address" placeholder="Paste a Solana address" spellcheck="false" autocapitalize="none" /><button>Check wallet</button></div>
        </form>
        <div class="stand-options"><ConnectWallet @address="fromWallet" />
          <details v-if="examples.length" ref="exampleMenu"><summary>Try an example</summary>
            <div class="stand-examples"><button v-for="example in examples" :key="example.address" @click="fromWallet(example.address)">{{ example.label }}</button></div>
          </details>
        </div>
        <p v-if="busy" role="status">Checking wallet&hellip;</p><p v-if="error" role="alert">{{ error }}</p>
      </div>
    </div>
  </header>
  <section v-reveal v-if="result" class="stand-results" aria-label="Wallet results" aria-live="polite">
    <template v-if="result.summary">
      <div class="stand-outcome"><div><p>Reported PnL</p><h2><template v-if="result.summary.pnlUsd === null">Unavailable</template><CountValue v-else :value="result.summary.pnlUsd" :format="formatSignedUsd" /></h2>
      <small v-if="reported !== result.tokensFound">Reported for {{ reported }} of {{ result.tokensFound }} tokens</small></div>
      <div><p>Most frequent role</p><strong>{{ ROLE_SINGULAR[result.summary.role] }}</strong></div>
      <div><p>Sampled tokens</p><strong><CountValue :value="result.tokensFound" /></strong></div>
        <ShareDialog
          label="Share my result"
          title="Share this result"
          :url="shareUrl"
          :x-text="shareText"
          :card-url="cardUrl"
          :card-alt="`Share card: ${result.summary.text}`"
        />
      </div>
      <details v-if="result.summary.pnlPercentileInRetail !== null || result.summary.avgEntryPercentile !== null" class="stand-compare">
        <summary>Compare with retail</summary>
        <p v-if="result.summary.pnlPercentileInRetail !== null">Your average PnL per token beat {{ result.summary.pnlPercentileInRetail }}% of observed retail results in these launches.</p>
        <p v-if="result.summary.avgEntryPercentile !== null">{{ result.summary.avgEntryPercentile }}% of observed retail entries came before your average first buy.</p>
      </details>
    </template>
    <template v-else><h2>No sampled launches found</h2><details><summary>About the sample</summary><p>{{ result.note }}</p></details></template>
    <table v-if="result.items.length"><caption>Launches traded</caption>
      <thead><tr><th>Token</th><th class="stand-wide">Cohort</th><th class="stand-wide">Role</th><th>PnL</th></tr></thead>
      <tbody><tr v-for="token in result.items" :key="token.mint">
        <th scope="row"><NuxtLink :to="`/t/${token.mint}`">{{ token.symbol ?? token.mint.slice(0, 6) }}</NuxtLink>
        <details class="stand-mobile"><summary :aria-label="`Details for ${token.symbol ?? token.mint}`">Details <IconChevronDown aria-hidden="true" /></summary>{{ formatDate(token.date) }} &middot; {{ ROLE_SINGULAR[token.role] }}</details></th>
        <td class="stand-wide">{{ formatDate(token.date) }}</td><td class="stand-wide">{{ ROLE_SINGULAR[token.role] }}</td>
        <td>{{ token.pnlUsd === null ? 'Unavailable' : formatSignedUsd(token.pnlUsd) }}</td>
      </tr></tbody>
    </table>
  </section>
</template>
