<script setup lang="ts">
import type { RoleShare } from '@splitbit/shared'
import { IconTable } from '@tabler/icons-vue'
import { computed, ref } from 'vue'
import { profitSplit } from '../utils/profitSplit.ts'
import { ROLE_BG, ROLE_LABEL, formatPct, formatSignedUsd } from '../utils/format'

const props = defineProps<{ roles: RoleShare[]; wallets: number; showLossRate?: boolean }>()
const hasLossRate = computed(() =>
  props.showLossRate && props.roles.some(role => role.underwater24hPct != null),
)
const expanded = ref(false)
const split = computed(() => profitSplit(props.roles))
</script>

<template>
  <div class="home-split">
    <div v-reveal class="home-ring" :style="{ '--ring-fill': split.gradient }">
      <div><strong><CountValue :value="wallets" /></strong><span>wallets</span></div>
    </div>
    <ul class="home-legend"><li v-for="role in split.ordered" :key="role.role">
      <i :class="ROLE_BG[role.role]" />{{ ROLE_LABEL[role.role] }}<b>{{ formatPct(role.profitSharePct, 1) }}</b>
    </li></ul>
    <button type="button" aria-label="Profit table" data-tip="Profit table" :aria-expanded="expanded" aria-controls="profit-table" @click="expanded = !expanded"><IconTable /></button>
  </div>
  <ExpandPanel :open="expanded" id="profit-table"><div class="overflow-x-auto"><table class="home-ranking">
    <thead><tr><th>Role</th><th>Profit share</th><th>Wallets</th><th>Median PnL</th><th v-if="hasLossRate">In loss at 24h</th></tr></thead>
    <tbody><tr v-for="role in split.ordered" :key="role.role"><td>{{ ROLE_LABEL[role.role] }}</td><td>{{ formatPct(role.profitSharePct, 1) }}</td><td>{{ role.wallets }}</td><td>{{ formatSignedUsd(role.medianPnlUsd) }}</td>
      <td v-if="hasLossRate">{{ role.underwater24hPct == null ? '\u2014' : formatPct(role.underwater24hPct, 1) }}</td>
    </tr></tbody>
  </table></div></ExpandPanel>
</template>
