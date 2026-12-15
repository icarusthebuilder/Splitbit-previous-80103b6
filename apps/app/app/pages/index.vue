<script setup lang="ts">
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import ReportView from '../views/ReportView.vue'

definePageMeta({ title: 'Today', layout: 'bare' })
</script>

<template><main class="home-report"><ReportView home /><AppFooter /></main></template>

<style src="../assets/css/home.css"></style>
