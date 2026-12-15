<script setup lang="ts">
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '../../assets/css/home.css'
import '../../assets/css/league.css'
import '../../assets/css/launchpad.css'
import LaunchpadView from '../../views/LaunchpadView.vue'

definePageMeta({ title: 'Launchpad', layout: 'bare' })
const route = useRoute()
const id = computed(() => String(route.params.id))
</script>

<template>
  <main class="home-report league launchpad">
    <LaunchpadView :key="id" :id="id" />
    <AppFooter />
  </main>
</template>
