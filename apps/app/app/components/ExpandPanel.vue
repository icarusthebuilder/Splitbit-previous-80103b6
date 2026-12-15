<script setup lang="ts">
defineProps<{ open: boolean }>()
</script>

<template>
  <div class="expand-panel" :inert="!open" :aria-hidden="!open">
    <div><slot /></div>
  </div>
</template>
