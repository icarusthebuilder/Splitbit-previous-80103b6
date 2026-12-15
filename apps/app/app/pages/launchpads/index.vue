<script setup lang="ts">
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import LaunchpadsView from '../../views/LaunchpadsView.vue'

definePageMeta({ title: 'Launchpad rankings', layout: 'bare' })
</script>

<template><main class="home-report league"><LaunchpadsView /><AppFooter /></main></template>

<style src="../../assets/css/home.css"></style>
<style src="../../assets/css/league.css"></style>
