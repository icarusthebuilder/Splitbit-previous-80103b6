<script setup lang="ts">
import { computed } from 'vue'
import { formatPct, launchpadName } from '../utils/format.ts'
import Sparkline from './Sparkline.vue'

export interface LeagueRow {
  id: string
  name?: string
  fairness: number
  tokens: number
  insiderSharePct: number
  retailUnderwaterPct: number
  survival24hPct?: number
  trend?: number[]
}

/** League table: fairness as a bar on a fixed 0–100 scale; rows with fewer than minTokens (default 5) tokens are flagged and listed last. */
const props = withDefaults(defineProps<{ rows: LeagueRow[]; minTokens?: number; link?: boolean }>(), { link: true })
const min = computed(() => props.minTokens ?? 5)
// Too few tokens to compare: listed after the others, so a one-token launchpad never tops the league.
const sorted = computed(() => [...props.rows].sort((a, b) => Number(a.tokens < min.value) - Number(b.tokens < min.value) || b.fairness - a.fairness))
const hasTrend = computed(() => props.rows.some((r) => r.trend && r.trend.length > 1))
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full min-w-[560px] text-left text-sm">
      <thead class="border-b border-ink text-muted">
        <tr>
          <th class="py-2 font-normal">Launchpad</th>
          <th class="w-[34%] font-normal">Fairness score <span class="text-xs">(0–100)</span></th>
          <th class="text-right font-normal">Insiders' share</th>
          <th class="text-right font-normal">Retail underwater</th>
          <th v-if="rows.some((r) => r.survival24hPct !== undefined)" class="text-right font-normal">Survived 24h</th>
          <th class="text-right font-normal">Tokens</th>
          <th v-if="hasTrend" class="pl-4 font-normal">Trend</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-rule">
        <tr v-for="r in sorted" :key="r.id" :class="r.tokens < min ? 'text-muted' : ''">
          <td class="py-2.5 pr-3">
            <RouterLink v-if="link" :to="`/launchpads/${r.id}`" class="font-semibold underline decoration-rule underline-offset-4 hover:decoration-ink">{{ r.name ?? launchpadName(r.id) }}</RouterLink>
            <span v-else class="font-mono">{{ r.name ?? r.id }}</span>
          </td>
          <td class="pr-3">
            <div class="flex items-center gap-2" :title="`Fairness ${r.fairness}`">
              <div class="h-3 flex-1 bg-rule/50">
                <div class="h-full rounded-r bg-bar" :class="r.tokens < min ? 'opacity-40' : ''" :style="{ width: `${Math.max(0, Math.min(100, r.fairness))}%` }" />
              </div>
              <span class="w-10 text-right font-mono font-semibold">{{ r.fairness.toFixed(0) }}</span>
            </div>
          </td>
          <td class="text-right font-mono">{{ formatPct(r.insiderSharePct) }}</td>
          <td class="text-right font-mono">{{ formatPct(r.retailUnderwaterPct) }}</td>
          <td v-if="r.survival24hPct !== undefined" class="text-right font-mono">{{ formatPct(r.survival24hPct) }}</td>
          <td class="text-right font-mono">
            {{ r.tokens }}<span v-if="r.tokens < min" class="ml-1 text-xs" :title="`Fewer than ${min} sampled tokens: treat with caution`">*</span>
          </td>
          <td v-if="hasTrend" class="pl-4"><Sparkline :values="r.trend ?? []" :label="`${r.name ?? r.id} fairness trend`" /></td>
        </tr>
      </tbody>
    </table>
    <p v-if="sorted.some((r) => r.tokens < min)" class="mt-2 text-xs text-muted">* Fewer than {{ min }} sampled tokens: too few to compare reliably.</p>
  </div>
</template>
