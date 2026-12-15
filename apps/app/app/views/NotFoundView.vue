<script setup lang="ts">
import { IconArchive, IconReportAnalytics } from '@tabler/icons-vue'

defineProps<{ context?: 'report' | 'embed' }>()
</script>

<template>
  <div v-if="context === 'embed'" class="py-16 text-center">
    <p class="font-display text-3xl">Page not found</p>
    <NuxtLink to="/" class="mt-4 inline-block underline">Back to today's report</NuxtLink>
  </div>
  <div v-else class="missing-page">
    <ReportNavigation :archive-detail="context === 'report'" />
    <div v-reveal class="missing-copy">
      <p class="missing-code">404</p>
      <h1>{{ context === 'report' ? 'Invalid report date' : 'Page not found' }}</h1>
      <p>{{ context === 'report'
        ? 'Choose a date from the archive.'
        : 'This link may be broken or out of date.' }}</p>
      <div class="missing-actions">
        <NuxtLink v-if="context === 'report'" to="/reports">
          <IconArchive aria-hidden="true" /> Back to Archive
        </NuxtLink>
        <NuxtLink to="/"><IconReportAnalytics aria-hidden="true" /> Today's report</NuxtLink>
        <NuxtLink v-if="context !== 'report'" to="/reports">
          <IconArchive aria-hidden="true" /> Browse archive
        </NuxtLink>
      </div>
    </div>
  </div>
</template>

<style scoped>
.missing-page {
  display: flex;
  flex-direction: column;
  min-height: clamp(540px, 84svh, 900px);
  padding: 24px clamp(24px, 3vw, 44px);
  border-radius: 30px;
  background: linear-gradient(90deg, #d5e8f9cc, transparent 65%),
    #accdea url('/splitbit-prism.webp') 58% center / cover no-repeat;
}
.missing-copy {
  margin-block: auto;
  padding: 48px 0 64px 3vw;
}
.missing-code {
  width: fit-content;
  font-size: clamp(120px, 14vw, 224px);
  letter-spacing: -.09em;
  line-height: 1;
  margin-left: -.045em;
  color: transparent;
  background: linear-gradient(155deg, #fff 12%, #ffffff45 57%, #ffffffed);
  background-clip: text;
  -webkit-text-stroke: 1px #ffffffda;
  filter: drop-shadow(0 9px 14px #35567952);
}
h1 {
  margin: 20px 0 10px;
  font-size: clamp(32px, 4vw, 60px);
  letter-spacing: -.055em;
  line-height: 1.06;
}
.missing-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 28px;
}
.missing-actions a {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  min-height: 46px;
  padding: 10px 18px;
  border-radius: 28px;
  background: #ffffffad;
  backdrop-filter: blur(16px);
  box-shadow: inset 0 0 0 1px #ffffffb3;
  font-size: 14px;
  font-weight: 500;
}
.missing-actions a:first-child {
  background: var(--color-ink);
  color: white;
  box-shadow: none;
}
.missing-actions svg { width: 19px; height: 19px; }
@media (max-width: 680px) {
  .missing-page {
    padding: 16px;
    background-position: center, 66% top;
    background-size: cover, auto 72%;
    background-image: linear-gradient(transparent 38%, #c4dbf3 71%), url('/splitbit-prism.webp');
  }
  .missing-copy { margin: auto 0 0; padding: 156px 4px 16px; }
  .missing-code { font-size: clamp(88px, 26vw, 120px); }
  h1 { margin-top: 12px; }
  .missing-actions a { flex: 1 0 auto; }
}
@media (forced-colors: active) {
  .missing-code { color: CanvasText; -webkit-text-stroke: 0; }
}
</style>
