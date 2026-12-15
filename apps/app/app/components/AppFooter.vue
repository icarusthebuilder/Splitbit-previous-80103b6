<script setup lang="ts">
import Attribution from './Attribution.vue'
</script>

<template>
  <footer class="flex flex-wrap items-center justify-between gap-2 border-t border-rule py-6">
    <Attribution />
    <p class="text-xs text-muted">Not financial advice. Methodology is open: <RouterLink to="/methodology" class="underline">read it</RouterLink>.</p>
  </footer>
</template>
