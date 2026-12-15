<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'

/**
 * One "Share" button that opens a panel of clearly labelled ways to share a report or a result:
 * the device share sheet (phones), X, the link, the image, and for reports the X thread and an embed.
 */
const props = defineProps<{
  /** Text of the button that opens the panel. */
  label: string
  /** Heading of the panel. */
  title: string
  /** Absolute link being shared. */
  url: string
  /** Text placed before the link in a post. */
  xText: string
  /** Share card (PNG); `?download=1` makes the server send it as a file. */
  cardUrl: string
  cardAlt: string
  /** Ready-made X thread (reports only). */
  thread?: string[]
  /** Report date for the embeddable charts (reports only). */
  embedDate?: string
  launchpadCount?: number
}>()

const dialog = ref<HTMLDialogElement | null>(null)
const hasOpened = ref(false)
const canShare = ref(false)
onMounted(() => (canShare.value = typeof navigator !== 'undefined' && typeof navigator.share === 'function'))

function show() {
  hasOpened.value = true
  dialog.value?.showModal()
  document.documentElement.style.overflow = 'hidden'
}
function close() {
  dialog.value?.close()
}
function onClosed() {
  document.documentElement.style.overflow = ''
}
// A click on the backdrop lands on the <dialog> itself; clicks inside land on its content.
function onDialogClick(event: MouseEvent) {
  if (event.target === dialog.value) close()
}

const xIntent = computed(() => `https://x.com/intent/post?text=${encodeURIComponent(props.xText)}&url=${encodeURIComponent(props.url)}`)
const downloadUrl = computed(() => `${props.cardUrl}${props.cardUrl.includes('?') ? '&' : '?'}download=1`)

const CHARTS = [
  { id: 'roles', label: 'Profit by role', height: 316 },
  { id: 'fairness', label: 'Launchpad fairness', height: 230 },
  { id: 'underwater', label: 'Retail underwater', height: 264 },
] as const
const chart = ref<(typeof CHARTS)[number]['id']>('roles')
const embedCode = computed(() => {
  const c = CHARTS.find((x) => x.id === chart.value)!
  const height = c.id === 'fairness' ? c.height + 48 * (props.launchpadCount ?? 5) : c.height
  const origin = new URL(props.url).origin
  return `<iframe src="${origin}/embed/${c.id}?date=${props.embedDate}" width="640" height="${height}" style="width:100%;max-width:640px;border:0" title="Splitbit: ${c.label.toLowerCase()}"></iframe>`
})

onBeforeUnmount(() => {
  if (dialog.value?.open) document.documentElement.style.overflow = ''
  clearTimeout(copyTimer)
})
let copyTimer: ReturnType<typeof setTimeout>
const copied = ref<string | null>(null)
const announce = ref('')
async function copy(what: 'link' | 'thread' | 'embed') {
  const text = what === 'link' ? props.url : what === 'thread' ? (props.thread ?? []).join('\n\n---\n\n') : embedCode.value
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // Clipboard API is unavailable on plain http: fall back to a hidden textarea.
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    dialog.value?.appendChild(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
  copied.value = what
  announce.value = what === 'link' ? 'Link copied' : what === 'thread' ? 'Thread copied' : 'Embed code copied'
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => (copied.value = null), 2000)
}
async function nativeShare() {
  try {
    await navigator.share({ title: props.title, text: props.xText, url: props.url })
  } catch {
    // Cancelled by the user: nothing to do.
  }
}
const selectAll = (event: FocusEvent) => (event.target as HTMLInputElement | HTMLTextAreaElement).select()

const btn = 'shrink-0 border border-ink px-3 py-1.5 text-sm font-medium hover:bg-ink hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2'
const field = 'w-full min-w-0 border border-rule bg-card px-2 py-1.5 font-mono text-xs text-ink'
</script>

<template>
  <button type="button" class="bg-ink px-4 py-2 text-sm font-semibold text-paper hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2" :aria-label="label" :data-tip="$slots.trigger ? label : undefined" aria-haspopup="dialog" @click="show">
    <slot name="trigger">{{ label }}</slot>
  </button>

  <dialog
    ref="dialog"
    aria-labelledby="share-title"
    class="mx-0 mb-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto bg-paper p-0 text-ink backdrop:bg-black/50 sm:m-auto sm:w-[36rem] sm:max-w-[calc(100vw-2rem)]"
    @click="onDialogClick"
    @close="onClosed"
  >
    <div v-if="hasOpened" class="px-5 pb-6">
      <div class="sticky top-0 z-10 -mx-5 flex items-center justify-between gap-4 border-b border-rule bg-paper px-5 pb-3 pt-4">
        <h2 id="share-title" class="font-display text-xl font-semibold">{{ title }}</h2>
        <button type="button" class="-mr-2 px-2 text-2xl leading-none text-muted hover:text-ink" aria-label="Close" @click="close">×</button>
      </div>

      <figure class="mt-4">
        <img :src="cardUrl" :alt="cardAlt" width="1200" height="630" class="h-auto w-full border border-rule" />
        <figcaption class="mt-1.5 text-xs text-muted">This image shows up when the link is shared.</figcaption>
      </figure>

      <section v-if="canShare" class="mt-4 flex items-start justify-between gap-4 border-t border-rule pt-4">
        <div>
          <h3 class="font-medium">Share from this device</h3>
          <p class="text-sm text-muted">Opens your device's share menu: WhatsApp, Telegram, Messages and more.</p>
        </div>
        <button type="button" :class="btn" @click="nativeShare">Share…</button>
      </section>

      <section class="mt-4 flex items-start justify-between gap-4 border-t border-rule pt-4">
        <div>
          <h3 class="font-medium">Post on X</h3>
          <p class="text-sm text-muted">Opens X with the text and link filled in. Nothing is posted until you press Post.</p>
        </div>
        <a :href="xIntent" target="_blank" rel="noopener" :class="btn">Post on X</a>
      </section>

      <section class="mt-4 border-t border-rule pt-4">
        <h3 class="font-medium">Link</h3>
        <p class="text-sm text-muted">Paste it anywhere. X, Telegram and Discord show the image above.</p>
        <div class="mt-2 flex gap-2">
          <input :value="url" readonly aria-label="Link" :class="field" @focus="selectAll" />
          <button type="button" :class="[btn, { copied: copied === 'link' }]" @click="copy('link')">{{ copied === 'link' ? 'Copied' : 'Copy' }}</button>
        </div>
      </section>

      <section class="mt-4 flex items-start justify-between gap-4 border-t border-rule pt-4">
        <div>
          <h3 class="font-medium">Image</h3>
          <p class="text-sm text-muted">PNG, 1200 × 630. For posts, slides or group chats.</p>
        </div>
        <a :href="downloadUrl" download :class="btn">Download</a>
      </section>

      <section v-if="thread?.length" class="mt-4 border-t border-rule pt-4">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h3 class="font-medium">X thread</h3>
            <p class="text-sm text-muted">{{ thread.length }} ready-to-post tweets with the key numbers and sources.</p>
          </div>
          <button type="button" :class="[btn, { copied: copied === 'thread' }]" @click="copy('thread')">{{ copied === 'thread' ? 'Copied' : 'Copy all' }}</button>
        </div>
        <details class="mt-2 text-sm">
          <summary class="cursor-pointer text-muted underline underline-offset-4 hover:text-ink">Preview</summary>
          <ol class="mt-2 space-y-2">
            <li v-for="(tweet, i) in thread" :key="i" class="flex gap-3 border border-rule bg-card p-3">
              <span class="font-mono text-xs text-muted">{{ i + 1 }}/{{ thread.length }}</span>
              <span class="min-w-0 whitespace-pre-line break-words">{{ tweet }}</span>
            </li>
          </ol>
        </details>
      </section>

      <section v-if="embedDate" class="mt-4 border-t border-rule pt-4">
        <h3 class="font-medium">Embed on a website</h3>
        <p class="text-sm text-muted">Add a chart from this report to a blog or article. It links back here.</p>
        <div class="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Chart">
          <button
            v-for="c in CHARTS"
            :key="c.id"
            type="button"
            role="radio"
            :aria-checked="chart === c.id"
            class="border px-2.5 py-1 text-xs"
            :class="chart === c.id ? 'border-ink bg-ink text-paper' : 'border-rule text-muted hover:border-ink hover:text-ink'"
            @click="chart = c.id"
          >
            {{ c.label }}
          </button>
        </div>
        <div class="mt-2 flex items-start gap-2">
          <textarea :value="embedCode" readonly rows="5" aria-label="Embed code" :class="field" class="resize-none" @focus="selectAll" />
          <button type="button" :class="[btn, { copied: copied === 'embed' }]" @click="copy('embed')">{{ copied === 'embed' ? 'Copied' : 'Copy' }}</button>
        </div>
      </section>

      <p class="sr-only" aria-live="polite">{{ announce }}</p>
    </div>
  </dialog>
</template>
