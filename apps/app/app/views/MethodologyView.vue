<script setup lang="ts">
import { api } from '../utils/client.ts'
import PageState from '../components/PageState.vue'
import { ROLE_LABEL } from '../utils/format.ts'
import { useApi } from '../composables/useApi.ts'

const { data, error, loading } = useApi(() => api.methodology())
</script>

<template>
  <PageState :loading="loading" :error="error">
    <article v-if="data" class="space-y-6">
      <h1 class="font-display text-3xl">Methodology v{{ data.version }}</h1>
      <section>
        <h2 class="font-display text-xl">Roles</h2>
        <dl class="mt-2 space-y-2">
          <div v-for="r in data.roles" :key="r.role"><dt class="font-semibold">{{ ROLE_LABEL[r.role] }}</dt><dd class="text-muted">{{ r.definition }}</dd></div>
        </dl>
      </section>
      <section>
        <h2 class="font-display text-xl">Formulas</h2>
        <dl class="mt-2 space-y-2">
          <div v-for="f in data.formulas" :key="f.name"><dt class="font-semibold">{{ f.name }}</dt><dd class="font-mono text-sm">{{ f.formula }}</dd></div>
        </dl>
      </section>
      <section>
        <h2 class="font-display text-xl">Parameters</h2>
        <ul class="mt-2 font-mono text-sm"><li v-for="(v, k) in data.parameters" :key="k">{{ k }} = {{ v }}</li></ul>
      </section>
      <section>
        <h2 class="font-display text-xl">Limitations</h2>
        <ul class="mt-2 list-disc space-y-1 pl-5 text-muted"><li v-for="(l, n) in data.limitations" :key="n">{{ l }}</li></ul>
      </section>
      <section v-if="data.changes?.length">
        <h2 class="font-display text-xl">Changes</h2>
        <ul class="mt-2 space-y-1 text-muted">
          <li v-for="c in data.changes" :key="c.version"><span class="font-medium text-ink">v{{ c.version }} · {{ c.date }}:</span> {{ c.summary }}</li>
        </ul>
      </section>
    </article>
  </PageState>
</template>
