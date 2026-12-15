<script setup lang="ts">
import AppFooter from '../components/AppFooter.vue'
import AppHeader from '../components/AppHeader.vue'
</script>

<template>
  <div class="mx-auto flex min-h-screen max-w-5xl flex-col px-4">
    <AppHeader />
    <main class="flex-1 py-8"><slot /></main>
    <AppFooter />
  </div>
</template>
