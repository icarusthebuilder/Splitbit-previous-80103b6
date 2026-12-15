import { ref, watchEffect, type Ref } from 'vue'
import { ApiFailure } from '../utils/client.ts'

/** Loads data reactively; re-runs when reactive values read inside `load` change. */
export function useApi<T>(load: () => Promise<T>) {
  const data = ref<T | null>(null) as Ref<T | null>
  const error = ref<ApiFailure | null>(null)
  const loading = ref(true)
  watchEffect(async (onCleanup) => {
    let cancelled = false
    onCleanup(() => (cancelled = true))
    loading.value = true
    error.value = null
    try {
      const value = await load()
      if (!cancelled) data.value = value
    } catch (err) {
      if (!cancelled) error.value = err instanceof ApiFailure ? err : new ApiFailure(0, 'error', String(err))
    } finally {
      if (!cancelled) loading.value = false
    }
  })
  return { data, error, loading }
}
