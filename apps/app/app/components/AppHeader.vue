<script setup lang="ts">
const links = [
  { to: '/', label: 'Today' },
  { to: '/launchpads', label: 'Launchpads' },
  { to: '/stand', label: 'Where do I stand?' },
  { to: '/reports', label: 'Archive' },
  { to: '/methodology', label: 'Methodology' },
]
</script>

<template>
  <header class="flex flex-wrap items-baseline justify-between gap-4 border-b-2 border-ink py-4">
    <RouterLink to="/">
      <img src="/brand/splitbit.svg" alt="Splitbit" width="110" height="30">
    </RouterLink>
    <nav v-indicator class="detail-nav flex flex-wrap gap-4 text-sm">
      <RouterLink v-for="link in links" :key="link.to" :to="link.to" class="hover:underline" active-class="font-semibold underline">
        {{ link.label }}
      </RouterLink>
    </nav>
  </header>
</template>
