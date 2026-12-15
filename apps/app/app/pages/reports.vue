<script setup lang="ts">
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import ArchiveView from '../views/ArchiveView.vue'
import { api } from '../utils/client'
import { useApi } from '../composables/useApi'

definePageMeta({ title: 'Archive', layout: 'bare' })
const { data, error, loading } = useApi(() => api.reports(90))
</script>

<template>
  <main class="home-report archive">
    <ArchiveView :reports="data?.items ?? []" :error="error" :loading="loading" />
    <AppFooter />
  </main>
</template>

<style src="../assets/css/home.css"></style>
<style src="../assets/css/archive.css"></style>
