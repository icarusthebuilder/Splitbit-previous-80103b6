<script setup lang="ts">
import { ATTRIBUTION } from '@splitbit/core'

/** Source credit placed right below each data set (CoinGecko attribution guide). */
defineProps<{ compact?: boolean }>()
</script>

<template>
  <p class="text-xs text-muted" :class="compact ? 'mt-2' : ''">
    <a :href="ATTRIBUTION.url" target="_blank" rel="noopener" class="underline">{{ ATTRIBUTION.text }}</a>
    ·
    <a :href="ATTRIBUTION.onchainUrl" target="_blank" rel="noopener" class="underline">{{ ATTRIBUTION.onchainText }}</a>
  </p>
</template>
