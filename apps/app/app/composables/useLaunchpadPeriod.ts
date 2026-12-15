import type { WritableComputedRef } from 'vue'

type LaunchpadPeriod = '7d' | '30d'

export function useLaunchpadPeriod(): WritableComputedRef<LaunchpadPeriod> {
  const route = useRoute()
  const router = useRouter()
  return computed<LaunchpadPeriod>({
    get: () => route.query.window === '30d' ? '30d' : '7d',
    set: period => {
      void router.replace({ query: { ...route.query, window: period } })
    },
  })
}
