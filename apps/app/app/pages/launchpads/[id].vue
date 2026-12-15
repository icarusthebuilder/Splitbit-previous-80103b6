<script setup lang="ts">
import LaunchpadView from '../../views/LaunchpadView.vue'

definePageMeta({ title: 'Launchpad' })
const route = useRoute()
const id = computed(() => String(route.params.id))
</script>

<template><LaunchpadView :key="id" :id="id" /></template>
