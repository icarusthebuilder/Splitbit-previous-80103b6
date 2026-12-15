<script setup lang="ts">
import { getWallets } from '@wallet-standard/app'
import type { Wallet } from '@wallet-standard/base'
import { onMounted, onUnmounted, ref, shallowRef } from 'vue'

/**
 * Connect a Solana wallet (Phantom, Solflare, Backpack… any Wallet Standard wallet) to read its
 * public address. Nothing is signed and nothing is paid: the address is only used for lookup.
 */
const emit = defineEmits<{ address: [value: string] }>()

type Connect = { connect: (input?: { silent?: boolean }) => Promise<{ accounts: readonly { address: string }[] }> }
type Disconnect = { disconnect: () => Promise<void> }

const wallets = shallowRef<Wallet[]>([])
const connected = shallowRef<{ wallet: Wallet; address: string } | null>(null)
const open = ref(false)
const error = ref<string | null>(null)

const isSolana = (w: Wallet) => w.chains.some((c) => c.startsWith('solana:')) && 'standard:connect' in w.features
let off: (() => void) | undefined

onMounted(() => {
  const registry = getWallets()
  const refresh = () => (wallets.value = registry.get().filter(isSolana))
  refresh()
  const offRegister = registry.on('register', refresh)
  const offUnregister = registry.on('unregister', refresh)
  off = () => (offRegister(), offUnregister())
})
onUnmounted(() => off?.())

async function connect(wallet: Wallet) {
  error.value = null
  open.value = false
  try {
    const { accounts } = await (wallet.features['standard:connect'] as Connect).connect()
    const address = accounts[0]?.address
    if (!address) throw new Error('The wallet shared no account.')
    connected.value = { wallet, address }
    emit('address', address)
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Connection was cancelled.'
  }
}

async function disconnect() {
  const feature = connected.value?.wallet.features['standard:disconnect'] as Disconnect | undefined
  connected.value = null
  await feature?.disconnect().catch(() => undefined)
}
</script>

<template>
  <div class="relative inline-block text-sm">
    <div v-if="connected" class="flex items-center gap-2">
      <img v-if="connected.wallet.icon" :src="connected.wallet.icon" alt="" class="size-5" />
      <span class="font-mono">{{ connected.address.slice(0, 4) }}…{{ connected.address.slice(-4) }}</span>
      <button type="button" class="text-muted underline" @click="disconnect">Disconnect</button>
    </div>
    <template v-else>
      <button type="button" class="border border-ink px-3 py-1.5 font-semibold hover:bg-ink hover:text-paper" :aria-expanded="open" @click="open = !open">
        Connect Solana wallet
      </button>
      <Transition name="wallet"><div v-if="open" class="absolute z-10 mt-1 w-64 border border-rule bg-card p-2 shadow-lg">
        <button
          v-for="w in wallets"
          :key="w.name"
          type="button"
          class="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-paper"
          @click="connect(w)"
        >
          <img :src="w.icon" alt="" class="size-5" />{{ w.name }}
        </button>
        <p v-if="!wallets.length" class="px-2 py-1.5 text-muted">
          No Solana wallet found in this browser. Install Phantom, Solflare or Backpack, or paste an address.
        </p>
        <p class="mt-1 border-t border-rule px-2 pt-1.5 text-xs text-muted">Read-only: we only read your public address. Nothing is signed.</p>
      </div></Transition>
    </template>
    <p v-if="error" class="mt-1 text-xs">{{ error }}</p>
  </div>
</template>
