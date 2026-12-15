<script setup lang="ts">
const period = useLaunchpadPeriod()
</script>

<template>
  <div v-indicator class="league-period" role="group" aria-label="Time window">
        <button v-for="value in ['7d', '30d'] as const" :key="value" type="button"
          :aria-pressed="period === value" @click="period = value">{{ value === '7d' ? '7 days' : '30 days' }}</button>
  </div>
</template>
