<script setup lang="ts">
import { IconMenu2 } from '@tabler/icons-vue'

const props = defineProps<{ archiveDetail?: boolean }>()
const route = useRoute()
const activeParent = computed(() => props.archiveDetail ? '/reports'
  : route.path.startsWith('/launchpads/') ? '/launchpads' : undefined)

const menu = ref<HTMLDetailsElement>()
function dismiss(event: Event) {
  if (!menu.value?.open) return
  if (event instanceof KeyboardEvent) {
    if (event.key !== 'Escape') return
    menu.value.querySelector('summary')?.focus()
  } else if (menu.value.contains(event.target as Node) && !(event.target as Element).closest('a')) return
  menu.value.open = false
}
onMounted(() => {
  document.addEventListener('click', dismiss)
  document.addEventListener('keydown', dismiss)
})
onUnmounted(() => {
  document.removeEventListener('click', dismiss)
  document.removeEventListener('keydown', dismiss)
})

const links = [
  ['/', 'Today'], ['/launchpads', 'Launchpads'], ['/stand', 'Where do I stand?'],
  ['/reports', 'Archive'], ['/methodology', 'Methodology'],
] as const
</script>

<template>
  <div class="home-top">
    <NuxtLink to="/">
      <img src="/brand/splitbit.svg" alt="Splitbit" width="110" height="30">
    </NuxtLink>
    <nav v-indicator aria-label="Main navigation">
      <NuxtLink v-for="[url, label] in links" :key="url" :to="url"
        :aria-current="url === activeParent ? 'location' : undefined">{{ label }}</NuxtLink>
    </nav>
    <details ref="menu" class="home-menu">
      <summary aria-label="Menu" data-tip="Menu"><IconMenu2 aria-hidden="true" /></summary>
      <nav aria-label="Mobile navigation">
        <NuxtLink v-for="[url, label] in links" :key="url" :to="url"
        :aria-current="url === activeParent ? 'location' : undefined">{{ label }}</NuxtLink>
      </nav>
    </details>
  </div>
</template>
