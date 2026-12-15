<script setup lang="ts">
import { IconCheck, IconCopy, IconExternalLink } from '@tabler/icons-vue'
import { shortAddr } from '../utils/format'

const props = defineProps<{ mint: string }>()
const status = ref<'idle' | 'copied' | 'failed'>('idle')
let timer: ReturnType<typeof setTimeout>
onUnmounted(() => clearTimeout(timer))

async function copyMint(): Promise<void> {
  clearTimeout(timer)
  try {
    await navigator.clipboard.writeText(props.mint)
    status.value = 'copied'
    timer = setTimeout(() => { status.value = 'idle' }, 1800)
  } catch {
    status.value = 'failed'
  }
}
</script>

<template>
  <div class="token-links">
    <button type="button" aria-label="Copy token address" @click="copyMint">
      <IconCheck v-if="status === 'copied'" aria-hidden="true" />
      <IconCopy v-else aria-hidden="true" />
      <span aria-live="polite">{{ status === 'copied' ? 'Copied' : shortAddr(mint) }}</span>
    </button>
    <a :href="'https://solscan.io/token/' + mint" target="_blank" rel="noopener">
      Solscan <IconExternalLink aria-hidden="true" />
    </a>
    <a :href="'https://www.geckoterminal.com/solana/tokens/' + mint" target="_blank" rel="noopener">
      GeckoTerminal <IconExternalLink aria-hidden="true" />
    </a>
  </div>
  <p v-if="status === 'failed'" role="status">Copy manually <code>{{ mint }}</code></p>
</template>
