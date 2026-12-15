import { num } from '@splitbit/core'

/** Fields of token `info` used by the pipeline (a derived excerpt, not the raw response). */
export interface InfoExcerpt {
  developer: string | null
  developerHoldingPct: number | null
  gtScore: number | null
  holders: number | null
  top10Pct: number | null
  mintAuthority: string | null
  freezeAuthority: string | null
  graduated: boolean | null
  migratedPool: string | null
}

export function parseInfo(body: any): InfoExcerpt {
  const a = body?.data?.attributes ?? {}
  const lp = a.launchpad_details ?? {}
  return {
    developer: a.developer_address ?? null,
    developerHoldingPct: num(a.developer_holding_percentage),
    gtScore: num(a.gt_score),
    holders: num(a.holders?.count),
    top10Pct: num(a.holders?.distribution_percentage?.top_10),
    mintAuthority: a.mint_authority ?? null,
    freezeAuthority: a.freeze_authority ?? null,
    graduated: typeof lp.completed === 'boolean' ? lp.completed : null,
    migratedPool: lp.migrated_destination_pool_address ?? null,
  }
}

export interface Trader {
  wallet: string
  realizedUsd: number | null
  unrealizedUsd: number | null
  avgBuyUsd: number | null
  buyUsd: number | null
  label: string | null
}

export function parseTraders(body: any): Trader[] {
  return (body?.data?.attributes?.traders ?? [])
    .filter((t: any) => t?.address)
    .map((t: any) => ({
      wallet: t.address,
      realizedUsd: num(t.realized_pnl_usd),
      unrealizedUsd: num(t.unrealized_pnl_usd),
      avgBuyUsd: num(t.average_buy_price_usd),
      buyUsd: num(t.total_buy_usd),
      // CoinGecko address labels: `name` is the known identity (e.g. a KOL's X handle), `label` its source.
      label: t.name ?? t.label ?? null,
    }))
}

export interface Holder {
  wallet: string
  label: string | null
  pct: number | null
  realizedUsd: number | null
  unrealizedUsd: number | null
  avgBuyUsd: number | null
}

export function parseHolders(body: any): Holder[] {
  return (body?.data?.attributes?.holders ?? [])
    .filter((h: any) => h?.address)
    .map((h: any) => ({
      wallet: h.address,
      label: h.label ?? null,
      pct: num(h.percentage),
      realizedUsd: num(h.realized_pnl_usd),
      unrealizedUsd: num(h.unrealized_pnl_usd),
      avgBuyUsd: num(h.average_buy_price_usd),
    }))
}

/** OHLCV candles as [unixSec, open, high, low, close, volume]. */
export function parseCandles(body: any): number[][] {
  return (body?.data?.attributes?.ohlcv_list ?? [])
    .map((c: unknown[]) => c.map(Number))
    .filter((c: number[]) => c.length >= 5 && c.every(Number.isFinite))
}

/** Average buy prices that could only have been paid inside the sniper window. */
export interface PriceBand {
  low: number
  high: number
}

/**
 * The band of prices only available inside the sniper window: from the window's lowest trade up
 * to its highest, capped by every lower price traded later in the first 24h (a later dip would
 * let a late buyer look early). `laterPrices` adds prices from after the first hour: hourly lows
 * and the price at the 24h mark. A wallet whose average buy price is in the band bought in the
 * window. Null when unknown, or when later prices fell below every window price (after a rug no
 * price proves an early buy). An average of 0 (tokens received, not bought) is never in the band.
 */
export function sniperPriceBand(candles: number[][], launchedSec: number, windowSec: number, laterPrices: number[] = []): PriceBand | null {
  const inWindow = candles.filter((c) => c[0]! < launchedSec + windowSec && c[0]! + 60 > launchedSec)
  if (!inWindow.length) return null
  const low = Math.min(...inWindow.map((c) => c[3]!).filter((p) => p > 0))
  const windowHigh = Math.max(...inWindow.map((c) => c[2]!))
  const later = candles.filter((c) => c[0]! >= launchedSec + windowSec).map((c) => c[3]!)
  const laterLow = Math.min(...later, ...laterPrices.filter((p) => Number.isFinite(p) && p > 0))
  const high = Math.min(windowHigh, laterLow)
  return Number.isFinite(low) && low > 0 && Number.isFinite(high) && high >= low ? { low, high } : null
}

/** Lows of hourly candles that start after the first hour and within the first 24h of a launch. */
export function hourlyLowsAfterFirstHour(candles: number[][], launchedSec: number): number[] {
  return candles.filter((c) => c[0]! >= launchedSec + 3600 && c[0]! < launchedSec + 24 * 3600).map((c) => c[3]!)
}
