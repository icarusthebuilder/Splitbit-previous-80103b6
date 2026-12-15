<script setup lang="ts">
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '../assets/css/home.css'
import NotFoundView from '../views/NotFoundView.vue'

definePageMeta({ title: 'Page not found', layout: 'bare' })
</script>

<template>
  <main class="home-report">
    <NotFoundView />
    <AppFooter />
  </main>
</template>
