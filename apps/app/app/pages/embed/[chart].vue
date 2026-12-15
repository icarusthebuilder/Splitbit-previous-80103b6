<script setup lang="ts">
import EmbedView from '../../views/EmbedView.vue'
import NotFoundView from '../../views/NotFoundView.vue'

definePageMeta({ title: 'Embed', layout: 'bare' })
const CHARTS = ['roles', 'fairness', 'underwater'] as const
type Chart = (typeof CHARTS)[number]
const route = useRoute()
const chart = computed(() => String(route.params.chart))
const isChart = (c: string): c is Chart => (CHARTS as readonly string[]).includes(c)
</script>

<template>
  <EmbedView v-if="isChart(chart)" :key="chart" :chart="chart" />
  <NotFoundView v-else context="embed" />
</template>
