<script setup lang="ts">
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '../../assets/css/home.css'
import '../../assets/css/edition.css'
import NotFoundView from '../../views/NotFoundView.vue'
import ReportView from '../../views/ReportView.vue'

definePageMeta({ title: 'Report', layout: 'bare' })
const route = useRoute()
const date = computed(() => String(route.params.date))
const valid = computed(() => /^\d{4}-\d{2}-\d{2}$/.test(date.value))
</script>

<template>
  <main class="home-report edition">
    <ReportView v-if="valid" :key="date" :date="date" />
    <NotFoundView v-else context="report" />
    <AppFooter />
  </main>
</template>
