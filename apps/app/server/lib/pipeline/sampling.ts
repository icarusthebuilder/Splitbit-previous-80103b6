/**
 * Spreads the daily sample over the day and across launchpads (stratified sample):
 * - each UTC hour gets dailyCap/24 slots, and no launchpad may take more than 60% of them;
 * - every launchpad is guaranteed its first liquid launch of each hour, up to
 *   MIN_PER_LAUNCHPAD_DAY a day, even when the hour is full. Without this floor the busy
 *   launchpads (pump.fun, Meteora DBC) fill every hour and smaller ones are never measured.
 */
export const LAUNCHPAD_HOURLY_SHARE = 0.6
export const MIN_PER_LAUNCHPAD_DAY = 20

export function hourlyQuota(dailyCap: number): number {
  return Math.max(1, Math.ceil(dailyCap / 24))
}

export function shouldSample(opts: {
  dailyCap: number
  sampledThisHour: number
  sampledThisHourForLaunchpad: number
  /** Sampled today (UTC) for this launchpad; enables the per-launchpad floor. */
  sampledTodayForLaunchpad?: number
  reserveUsd: number | null
  minReserveUsd: number
}): boolean {
  const quota = hourlyQuota(opts.dailyCap)
  if ((opts.reserveUsd ?? 0) < opts.minReserveUsd) return false
  const underFloor = opts.sampledTodayForLaunchpad !== undefined && opts.sampledTodayForLaunchpad < MIN_PER_LAUNCHPAD_DAY
  if (underFloor && opts.sampledThisHourForLaunchpad === 0) return true
  if (opts.sampledThisHour >= quota) return false
  return opts.sampledThisHourForLaunchpad < Math.max(1, Math.ceil(quota * LAUNCHPAD_HOURLY_SHARE))
}

/** UTC day (YYYY-MM-DD) of an ISO time. */
export const utcDay = (iso: string) => iso.slice(0, 10)
/** UTC hour prefix (YYYY-MM-DDTHH) of an ISO time. */
export const utcHour = (iso: string) => iso.slice(0, 13)
