/**
 * Survival rule (methodology v3): still at least $1,000 of liquidity and a quarter of the liquidity
 * at discovery, and still traded: at least $1,000 of volume in the last 6 hours of the first day
 * (24h mark) or in the last 24 hours (7d mark). On a bonding curve the reported liquidity follows
 * the price, so an abandoned token keeps its "liquidity"; the volume test catches it.
 */
export const SURVIVAL_MIN_RESERVE_USD = 1_000
export const SURVIVAL_MIN_FRACTION = 0.25
export const SURVIVAL_MIN_VOLUME_USD = 1_000
/** The 24h volume window: hours 18–24 after launch. */
export const SURVIVAL_VOLUME_FROM_HOUR = 18

export function survived(reserveNow: number | null, reserveAtDiscovery: number | null, recentVolumeUsd: number | null): boolean {
  if (reserveNow === null || recentVolumeUsd === null) return false
  return reserveNow >= Math.max(SURVIVAL_MIN_RESERVE_USD, SURVIVAL_MIN_FRACTION * (reserveAtDiscovery ?? 0)) && recentVolumeUsd >= SURVIVAL_MIN_VOLUME_USD
}

/** USD volume of hourly candles ([ts, o, h, l, c, v]) in hours 18–24 after launch. */
export function lateVolumeUsd(candles: number[][], launchedSec: number): number {
  const from = launchedSec + SURVIVAL_VOLUME_FROM_HOUR * 3600
  const to = launchedSec + 24 * 3600
  return candles.filter((c) => c[0]! >= from && c[0]! < to).reduce((a, c) => a + (c[5] ?? 0), 0)
}
