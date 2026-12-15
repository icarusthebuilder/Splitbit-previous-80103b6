<script setup lang="ts">
import TokenView from '../../views/TokenView.vue'

definePageMeta({ title: 'Token' })
const route = useRoute()
const mint = computed(() => String(route.params.mint))
</script>

<template><TokenView :key="mint" :mint="mint" /></template>
