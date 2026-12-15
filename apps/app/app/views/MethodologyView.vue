<script setup lang="ts">
import type { Methodology } from '@splitbit/shared'
import { IconCode, IconCrosshair, IconChartBar, IconWallet } from '@tabler/icons-vue'
import { formatDate, ROLE_LABEL } from '../utils/format'

defineProps<{ methodology: Methodology }>()
const roleIcons = { developer: IconCode, sniper: IconCrosshair, smart_money: IconChartBar, retail: IconWallet }
const parameterLabels: Record<string, string> = {
  cohortSampleSize: 'Launches per sample',
  minReserveUsd: 'Minimum pool reserve (USD)',
  sniperWindowSec: 'Early buy window (seconds)',
  measurementHorizon: 'Measurement period',
  smartMoneyMinWins: 'Minimum qualifying wins',
  smartMoneyMinWinUsd: 'Minimum profit per win (USD)',
  dustUsd: 'Minimum wallet stake (USD)',
  smartMoneyWindowDays: 'Win lookback (days)',
}
</script>

<template>
  <div class="method-grid">
    <section v-reveal class="method-panel">
      <h2>Wallet groups</h2>
      <details v-for="group in methodology.roles" :key="group.role">
        <summary><span class="method-icon" :class="group.role"><component :is="roleIcons[group.role]" aria-hidden="true" /></span>{{ ROLE_LABEL[group.role] }}</summary>
        <p>{{ group.definition }}</p>
      </details>
    </section>
    <section v-reveal class="method-panel method-metrics">
      <h2>How the numbers work</h2>
      <details v-for="metric in methodology.formulas" :key="metric.name">
        <summary>{{ metric.name }}</summary>
        <p>{{ metric.formula }}</p>
      </details>
    </section>
    <section v-reveal class="method-panel method-notes" aria-label="Methodology details">
      <details>
        <summary>Measurement settings</summary>
        <dl>
          <div v-for="(value, key) in methodology.parameters" :key="key">
            <dt>{{ parameterLabels[key] ?? key }}</dt><dd>{{ value }}</dd>
          </div>
        </dl>
      </details>
      <details>
        <summary><span>Data limits<small>CoinGecko shows top traders and holders, so larger wallets appear more often.</small></span></summary>
        <ul><li v-for="limit in methodology.limitations" :key="limit">{{ limit }}</li></ul>
      </details>
      <details v-if="methodology.changes?.length">
        <summary>Version history</summary>
        <div v-for="change in methodology.changes" :key="change.version">
          <h3>v{{ change.version }} · {{ formatDate(change.date) }}</h3>
          <p>{{ change.summary }}</p>
        </div>
      </details>
    </section>
  </div>
</template>
