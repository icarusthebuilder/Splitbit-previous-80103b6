<script setup lang="ts">
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '../../assets/css/home.css'
import '../../assets/css/token.css'
import TokenView from '../../views/TokenView.vue'

definePageMeta({ title: 'Token', layout: 'bare' })
const route = useRoute()
const mint = computed(() => String(route.params.mint))
</script>

<template>
  <main class="home-report token">
    <TokenView :key="mint" :mint="mint" />
    <AppFooter />
  </main>
</template>
