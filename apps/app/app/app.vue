<script setup lang="ts">
// Page titles come from each page's meta: "Today · Splitbit".
const route = useRoute()
const mockPreview = import.meta.env.VITE_MOCK_PREVIEW === 'true'
useHead({
  title: () => (route.meta.title as string | undefined) ?? '',
  titleTemplate: (title) => (title ? `${title} · Splitbit` : 'Splitbit'),
})
</script>

<template>
  <div v-if="mockPreview" class="bg-ink py-1 text-center text-sm text-paper">Local preview · Synthetic CoinGecko data</div>
  <div :class="{ 'app-motion': !route.path.startsWith('/embed/') }">
    <NuxtLayout><NuxtPage /></NuxtLayout>
  </div>
</template>
