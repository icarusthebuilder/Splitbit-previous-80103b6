<script setup lang="ts">
// Page titles come from each page's meta: "Today · Splitbit".
const route = useRoute()
useHead({
  title: () => (route.meta.title as string | undefined) ?? '',
  titleTemplate: (title) => (title ? `${title} · Splitbit` : 'Splitbit'),
})
</script>

<template>
  <NuxtLayout><NuxtPage /></NuxtLayout>
</template>
