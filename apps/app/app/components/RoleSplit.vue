<script setup lang="ts">
import type { RoleShare } from '@splitbit/shared'
import { computed, ref } from 'vue'
import { formatPct, formatSignedUsd, ROLE_BG, ROLE_LABEL, ROLE_ORDER } from '../utils/format.ts'

/**
 * Who got the profit: one 100% bar split by role (part-to-whole), with a legend, direct labels
 * on wide segments, a hover/focus tooltip per segment and a table view.
 */
const props = defineProps<{ roles: RoleShare[]; compact?: boolean }>()
const ordered = computed(() => ROLE_ORDER.map((r) => props.roles.find((x) => x.role === r)!).filter(Boolean))
const visible = computed(() => ordered.value.filter((r) => r.profitSharePct > 0))
const hover = ref<RoleShare | null>(null)
const showTable = ref(false)
</script>

<template>
  <figure :class="{ 'role-split': !compact }" class="relative">
    <div class="flex h-14 w-full gap-[2px]" role="img" :aria-label="ordered.map((r) => `${ROLE_LABEL[r.role]} ${formatPct(r.profitSharePct, 1)}`).join(', ')">
      <button
        v-for="(r, i) in visible"
        :key="r.role"
        type="button"
        class="relative h-full min-w-[3px] cursor-default outline-offset-2 focus-visible:outline-2"
        :class="[ROLE_BG[r.role], i === 0 ? 'rounded-l' : '', i === visible.length - 1 ? 'rounded-r' : '', hover && hover.role !== r.role ? 'opacity-40' : '']"
        :style="{ width: `${r.profitSharePct}%` }"
        :aria-label="`${ROLE_LABEL[r.role]}: ${formatPct(r.profitSharePct, 1)} of profit`"
        @mouseenter="hover = r"
        @mouseleave="hover = null"
        @focus="hover = r"
        @blur="hover = null"
      >
        <span v-if="r.profitSharePct >= 9 && !compact" class="absolute inset-0 flex items-center justify-center font-mono text-sm font-semibold text-white">
          {{ formatPct(r.profitSharePct) }}
        </span>
      </button>
    </div>

    <div
      v-if="hover"
      class="pointer-events-none absolute -top-2 left-1/2 z-10 w-60 -translate-x-1/2 -translate-y-full border border-rule bg-card p-3 text-sm shadow-lg"
      role="status"
    >
      <p class="flex items-center gap-2 font-semibold"><span class="inline-block size-3 rounded-sm" :class="ROLE_BG[hover.role]" />{{ ROLE_LABEL[hover.role] }}</p>
      <dl class="mt-1 grid grid-cols-2 gap-x-2 font-mono text-xs">
        <dt class="text-muted">Profit share</dt><dd class="text-right">{{ formatPct(hover.profitSharePct, 1) }}</dd>
        <dt class="text-muted">Wallets</dt><dd class="text-right">{{ hover.wallets }}</dd>
        <dt class="text-muted">Median PnL</dt><dd class="text-right">{{ formatSignedUsd(hover.medianPnlUsd) }}</dd>
        <template v-if="hover.underwater24hPct !== undefined">
          <dt class="text-muted">Underwater</dt><dd class="text-right">{{ formatPct(hover.underwater24hPct, 1) }}</dd>
        </template>
      </dl>
    </div>

    <figcaption class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
      <span v-for="r in ordered" :key="r.role" class="flex items-center gap-1.5">
        <span class="inline-block size-3 rounded-sm" :class="ROLE_BG[r.role]" />
        {{ ROLE_LABEL[r.role] }} <span class="font-mono text-muted">{{ formatPct(r.profitSharePct, 1) }}</span>
      </span>
      <button v-if="!compact" type="button" class="ml-auto text-xs text-muted underline" :aria-expanded="showTable" @click="showTable = !showTable">
        {{ showTable ? 'Hide table' : 'Show as table' }}
      </button>
    </figcaption>

    <ExpandPanel v-if="!compact" :open="showTable"><table class="mt-3 w-full text-left text-sm">
      <thead class="border-b border-ink text-muted">
        <tr><th class="py-1">Role</th><th class="text-right">Profit share</th><th class="text-right">Wallets</th><th class="text-right">Median PnL</th></tr>
      </thead>
      <tbody class="divide-y divide-rule font-mono">
        <tr v-for="r in ordered" :key="r.role">
          <td class="py-1 font-sans">{{ ROLE_LABEL[r.role] }}</td>
          <td class="text-right">{{ formatPct(r.profitSharePct, 1) }}</td>
          <td class="text-right">{{ r.wallets }}</td>
          <td class="text-right">{{ formatSignedUsd(r.medianPnlUsd) }}</td>
        </tr>
      </tbody>
    </table></ExpandPanel>
  </figure>
</template>
