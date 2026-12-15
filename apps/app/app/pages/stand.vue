<script setup lang="ts">
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import StandView from '../views/StandView.vue'

definePageMeta({ title: 'Where do I stand?', layout: 'bare' })
</script>

<template><main class="home-report stand"><StandView /><AppFooter /></main></template>

<style src="../assets/css/home.css"></style>
<style src="../assets/css/stand.css"></style>
