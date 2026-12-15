<script setup lang="ts">
import type { ApiFailure } from '../utils/client.ts'

/** One place for loading / empty / error states, so every view behaves the same. */
defineProps<{ loading: boolean; error: ApiFailure | null; empty?: boolean; emptyText?: string }>()
</script>

<template>
  <p v-if="loading" class="py-12 text-center text-muted">Loading…</p>
  <div v-else-if="error && error.code === 'not_found'" class="py-12 text-center">
    <p class="font-display text-xl">Nothing here yet.</p>
    <p class="mt-2 text-muted">{{ error.message }}</p>
  </div>
  <div v-else-if="error" class="py-12 text-center">
    <p class="font-display text-xl">That didn't work.</p>
    <p class="mt-2 text-muted">{{ error.message }}</p>
  </div>
  <p v-else-if="empty" class="py-12 text-center text-muted">{{ emptyText ?? 'No data yet.' }}</p>
  <slot v-else />
</template>
