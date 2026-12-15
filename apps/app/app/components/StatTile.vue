<script setup lang="ts">
defineProps<{ label: string; value: string; note?: string }>()
</script>

<template>
  <div class="border-t-2 border-ink pt-2">
    <p class="text-sm text-muted">{{ label }}</p>
    <p class="font-display text-4xl font-bold">{{ value }}</p>
    <p v-if="note" class="text-xs text-muted">{{ note }}</p>
  </div>
</template>
