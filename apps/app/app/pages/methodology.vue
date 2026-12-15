<script setup lang="ts">
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import MethodologyView from '../views/MethodologyView.vue'
import { api } from '../utils/client'
import { useApi } from '../composables/useApi'

definePageMeta({ title: 'Methodology', layout: 'bare' })
const { data, error, loading } = useApi(() => api.methodology())
</script>

<template>
  <main class="home-report method">
    <header class="method-head">
      <ReportNavigation />
      <div class="method-intro">
        <div>
          <h1>How we measure launches</h1>
          <p>Splitbit counts profit when a wallet cashes out.</p>
          <small v-if="data">Methodology v{{ data.version }}</small>
        </div>
        <div class="method-sheet" aria-hidden="true">
          <i v-for="role in data?.roles" :key="role.role" :class="role.role" />
        </div>
      </div>
    </header>
    <PageState :loading="loading" :error="error">
      <MethodologyView v-if="data" :methodology="data" />
    </PageState>
    <AppFooter />
  </main>
</template>

<style src="../assets/css/home.css"></style>
<style src="../assets/css/methodology.css"></style>
