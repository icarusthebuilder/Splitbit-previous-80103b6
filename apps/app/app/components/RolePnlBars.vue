<script setup lang="ts">
import type { Role } from '@splitbit/shared'
import { computed } from 'vue'
import { formatSignedUsd, ROLE_BG, ROLE_LABEL, ROLE_ORDER } from '../utils/format.ts'

/** Net PnL per role on one shared zero baseline: gains right, losses left. */
const props = defineProps<{ roles: { role: Role; wallets: number; pnlUsd: number }[] }>()
const rows = computed(() => ROLE_ORDER.map((r) => props.roles.find((x) => x.role === r)).filter((x): x is NonNullable<typeof x> => !!x))
const max = computed(() => Math.max(1, ...rows.value.map((r) => Math.abs(r.pnlUsd))))
</script>

<template>
  <ul v-reveal class="pnl-bars space-y-3">
    <li v-for="r in rows" :key="r.role" class="grid grid-cols-[8rem_1fr_6rem] items-center gap-3 text-sm" :title="`${ROLE_LABEL[r.role]}: ${formatSignedUsd(r.pnlUsd)} across ${r.wallets} wallets`">
      <span class="flex items-center gap-1.5"><span class="inline-block size-3 rounded-sm" :class="ROLE_BG[r.role]" />{{ ROLE_LABEL[r.role] }} <span class="text-muted">({{ r.wallets }})</span></span>
      <span class="relative h-5">
        <span class="absolute inset-y-0 left-1/2 w-px bg-ink" />
        <span
          class="pnl-fill absolute inset-y-0.5"
          :class="[ROLE_BG[r.role], r.pnlUsd >= 0 ? 'left-1/2 rounded-r' : 'right-1/2 rounded-l']"
          :style="{ width: `${(Math.abs(r.pnlUsd) / max) * 50}%` }"
        />
      </span>
      <span class="text-right font-mono">{{ formatSignedUsd(r.pnlUsd) }}</span>
    </li>
  </ul>
  <p class="mt-2 grid grid-cols-[8rem_1fr_6rem] gap-3 text-xs text-muted"><span /><span class="flex justify-between"><span>losses</span><span>gains</span></span><span /></p>
</template>
