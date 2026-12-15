<script setup lang="ts">
import NotFoundView from '../../views/NotFoundView.vue'
import ReportView from '../../views/ReportView.vue'

definePageMeta({ title: 'Report' })
const route = useRoute()
const date = computed(() => String(route.params.date))
const valid = computed(() => /^\d{4}-\d{2}-\d{2}$/.test(date.value))
</script>

<template>
  <ReportView v-if="valid" :key="date" :date="date" />
  <NotFoundView v-else />
</template>
