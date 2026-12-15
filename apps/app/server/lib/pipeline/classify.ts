import type { Role } from '@splitbit/shared'
import type { Holder, PriceBand, Trader } from './measure.ts'

/**
 * Wallets with less than this at stake (|realized| + |unrealized| PnL, and bought volume when known)
 * are dust: bots that buy cents of nearly every new token. They are not counted.
 */
export const DUST_USD = 1

/** Dust test for one wallet; `boughtUsd` is its top-trader buy volume, null when it is only a holder. */
export const isDust = (w: { realizedUsd: number | null; unrealizedUsd: number | null }, boughtUsd: number | null) =>
  (w.realizedUsd !== null || w.unrealizedUsd !== null) &&
  Math.abs(w.realizedUsd ?? 0) + Math.abs(w.unrealizedUsd ?? 0) < DUST_USD &&
  (boughtUsd === null || boughtUsd < DUST_USD)

export interface ClassifiedWallet {
  wallet: string
  role: Role
  /** 1 = direct evidence (creator address, captured first buy, CoinGecko label); lower = inferred. */
  confidence: number
  realizedUsd: number | null
  unrealizedUsd: number | null
  entrySec: number | null
  /** CoinGecko average buy price (USD), the input of the price-based sniper test. */
  avgBuyUsd: number | null
  label: string | null
}

export interface ClassifyInput {
  traders: Trader[]
  holders: Holder[]
  developer: string | null
  /** First captured buy per wallet, seconds after launch (from early_trades). */
  firstBuySec: Map<string, number>
  /** Average buy price at or below which a wallet must have bought inside the sniper window. */
  sniperBandUsd: PriceBand | null
  /** Pools, LP and program accounts: not traders. */
  excluded: Set<string>
  /** Wallets profitable across several recent cohort tokens. */
  smartWallets: Map<string, string | null>
  sniperWindowSec: number
}

/**
 * Assigns one role per observed wallet (first match wins): developer → sniper → smart money →
 * retail. PnL merges both lists: realized from top traders, unrealized from top holders when
 * present (current balance), else from top traders.
 */
export function classifyWallets(input: ClassifyInput): ClassifiedWallet[] {
  const byWallet = new Map<string, { t?: Trader; h?: Holder }>()
  for (const t of input.traders) byWallet.set(t.wallet, { ...byWallet.get(t.wallet), t })
  for (const h of input.holders) byWallet.set(h.wallet, { ...byWallet.get(h.wallet), h })

  const out: ClassifiedWallet[] = []
  for (const [wallet, { t, h }] of byWallet) {
    if (input.excluded.has(wallet) || h?.label === 'LP') continue
    const realizedUsd = t?.realizedUsd ?? h?.realizedUsd ?? null
    const unrealizedUsd = h?.unrealizedUsd ?? t?.unrealizedUsd ?? null
    const avgBuy = t?.avgBuyUsd ?? h?.avgBuyUsd ?? null
    if (wallet !== input.developer && isDust({ realizedUsd, unrealizedUsd }, t?.buyUsd ?? null)) continue
    const entrySec = input.firstBuySec.get(wallet) ?? null
    const label = t?.label ?? null
    out.push({ wallet, realizedUsd, unrealizedUsd, entrySec, avgBuyUsd: avgBuy, ...assignRole({ wallet, entrySec, avgBuyUsd: avgBuy, label }, input) })
  }
  return out
}

type RoleRules = Pick<ClassifyInput, 'developer' | 'sniperBandUsd' | 'smartWallets' | 'sniperWindowSec'>

/** The role rules, first match wins: developer → sniper (captured, then price-inferred) → smart money → retail. */
export function assignRole(
  w: { wallet: string; entrySec: number | null; avgBuyUsd: number | null; label: string | null },
  rules: RoleRules,
): { role: Role; confidence: number; label: string | null } {
  if (rules.developer && w.wallet === rules.developer) return { role: 'developer', confidence: 1, label: w.label }
  if (w.entrySec !== null && w.entrySec <= rules.sniperWindowSec) return { role: 'sniper', confidence: 1, label: w.label }
  const band = rules.sniperBandUsd
  if (w.entrySec === null && w.avgBuyUsd !== null && band && w.avgBuyUsd >= band.low && w.avgBuyUsd <= band.high) {
    return { role: 'sniper', confidence: 0.7, label: w.label }
  }
  if (w.label) return { role: 'smart_money', confidence: 1, label: w.label }
  if (rules.smartWallets.has(w.wallet)) return { role: 'smart_money', confidence: 0.8, label: rules.smartWallets.get(w.wallet) ?? null }
  return { role: 'retail', confidence: 1, label: w.label }
}

/**
 * Unrealized gains can only be sold into the pool's liquidity. When a token's wallets together
 * show more unrealized profit than its liquidity at the 24h mark (CoinGecko marks balances at the
 * last price, which on an almost empty pool can be millions), positive unrealized PnL is scaled
 * down pro rata so its total equals that liquidity. Losses and realized PnL are left unchanged.
 */
export function capUnrealized<T extends { unrealizedUsd: number | null }>(
  wallets: T[],
  liquidityUsd: number | null,
): { wallets: T[]; rawGainUsd: number; capUsd: number; factor: number } {
  const capUsd = Math.max(0, liquidityUsd ?? 0)
  const rawGainUsd = wallets.reduce((s, w) => s + Math.max(0, w.unrealizedUsd ?? 0), 0)
  const factor = rawGainUsd > capUsd ? capUsd / rawGainUsd : 1
  if (factor === 1) return { wallets, rawGainUsd, capUsd, factor }
  return {
    wallets: wallets.map((w) => (w.unrealizedUsd !== null && w.unrealizedUsd > 0 ? { ...w, unrealizedUsd: (w.unrealizedUsd * capUsd) / rawGainUsd } : w)),
    rawGainUsd,
    capUsd,
    factor,
  }
}

export const pnl = (w: { realizedUsd: number | null; unrealizedUsd: number | null }) =>
  w.realizedUsd === null && w.unrealizedUsd === null ? null : (w.realizedUsd ?? 0) + (w.unrealizedUsd ?? 0)
