import type { Concentration, LaunchpadDay, Role, RoleShare, TokenHighlight } from '@splitbit/shared'
import { ROLES } from '@splitbit/shared'
import { pnl } from './classify.ts'

export interface CohortWallet {
  role: Role
  realizedUsd: number | null
  unrealizedUsd: number | null
}

export interface CohortToken {
  mint: string
  symbol: string | null
  launchpad: string
  survived24h: boolean
  wallets: CohortWallet[]
}

export const MIN_TOKENS = 10
const INSIDERS: Role[] = ['developer', 'sniper']
const pct1 = (x: number) => Math.round(x * 1000) / 10
const usd = (x: number) => Math.round(x)

function median(xs: number[]): number {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

/**
 * Profit split and outcomes of a set of tokens (a whole cohort, one launchpad, or one token).
 * "Who got paid": profit is positive realized PnL, money actually taken out. Unrealized gains are
 * paper value (on a bonding curve, mostly unsold supply priced at the last trade) and are not
 * counted as paid. Losses and "underwater" use total PnL (realized + unrealized): a bag that
 * dumped is a loss whether or not it was sold.
 */
export function summarize(tokens: CohortToken[]) {
  const positive = new Map<Role, number>(ROLES.map((r) => [r, 0]))
  const pnls = new Map<Role, number[]>(ROLES.map((r) => [r, []]))
  let profit = 0
  let loss = 0
  for (const token of tokens) {
    for (const w of token.wallets) {
      const p = pnl(w)
      if (p === null) continue
      pnls.get(w.role)!.push(p)
      if (p < 0) loss += -p
      const paid = Math.max(0, w.realizedUsd ?? 0)
      positive.set(w.role, positive.get(w.role)! + paid)
      profit += paid
    }
  }
  const share = (roles: Role[]) => (profit > 0 ? roles.reduce((s, r) => s + positive.get(r)!, 0) / profit : 0)
  const retail = pnls.get('retail')!
  const retailUnderwater = retail.length ? retail.filter((p) => p < 0).length / retail.length : 0
  const survival = tokens.length ? tokens.filter((t) => t.survived24h).length / tokens.length : 0
  const insiderShare = share(INSIDERS)
  return {
    tokens: tokens.length,
    wallets: [...pnls.values()].reduce((s, x) => s + x.length, 0),
    profit,
    loss,
    insiderShare,
    retailUnderwater,
    retailWallets: retail.length,
    survival,
    fairness: fairnessScore(insiderShare, retailUnderwater, survival),
    roles: ROLES.map(
      (role): RoleShare => ({
        role,
        wallets: pnls.get(role)!.length,
        profitSharePct: pct1(share([role])),
        medianPnlUsd: usd(median(pnls.get(role)!)),
        ...(role === 'retail' ? { underwater24hPct: pct1(retailUnderwater) } : {}),
      }),
    ),
  }
}

/** Launchpad Fairness Score (methodology v1), 0–100, higher = fairer to retail. */
export function fairnessScore(insiderShare: number, retailUnderwater: number, survival: number): number {
  return Math.round(1000 * (0.5 * (1 - insiderShare) + 0.3 * (1 - retailUnderwater) + 0.2 * survival)) / 10
}

export function byLaunchpad(tokens: CohortToken[]): LaunchpadDay[] {
  const groups = new Map<string, CohortToken[]>()
  for (const t of tokens) groups.set(t.launchpad, [...(groups.get(t.launchpad) ?? []), t])
  return [...groups]
    .map(([id, ts]) => {
      const s = summarize(ts)
      return { id, tokens: s.tokens, fairness: s.fairness, insiderSharePct: pct1(s.insiderShare), retailUnderwaterPct: pct1(s.retailUnderwater), survival24hPct: pct1(s.survival) }
    })
    .sort((a, b) => b.tokens - a.tokens)
}

/** The most lopsided tokens: highest insider share among tokens with real profit at stake. */
export function topTokens(tokens: CohortToken[], n = 5): TokenHighlight[] {
  return tokens
    .map((t) => ({ t, s: summarize([t]) }))
    .filter(({ s }) => s.profit >= 1_000 && s.retailWallets >= 3)
    .sort((a, b) => b.s.insiderShare - a.s.insiderShare || b.s.profit - a.s.profit)
    .slice(0, n)
    .map(({ t, s }) => ({ mint: t.mint, symbol: t.symbol ?? '?', launchpad: t.launchpad, insiderSharePct: pct1(s.insiderShare), retailUnderwaterPct: pct1(s.retailUnderwater) }))
}

/** A launch needs this much profit cashed out for its insider share to count in the typical-launch median. */
export const MIN_TOKEN_PROFIT_USD = 100

/** One or two launches that alone made at least half of the profit cashed out. */
export interface Dominant {
  symbols: string[]
  profitSharePct: number
  /** Insiders' share of those launches' profit. */
  insiderSharePct: number
  /** Insiders' share of all other launches' profit. */
  insiderShareWithoutPct: number
}

/**
 * How concentrated the profit was. Pooled shares weight every dollar equally, so one big launch can
 * set the headline; the median per launch says what a typical launch looked like.
 */
export function concentration(tokens: CohortToken[]): { concentration: Concentration; dominant: Dominant | null } {
  const per = tokens
    .map((t) => ({ t, s: summarize([t]) }))
    .sort((a, b) => b.s.profit - a.s.profit || a.t.mint.localeCompare(b.t.mint))
  const total = per.reduce((a, x) => a + x.s.profit, 0)
  const insider = per.reduce((a, x) => a + x.s.profit * x.s.insiderShare, 0)
  const withProfit = per.filter((x) => x.s.profit >= MIN_TOKEN_PROFIT_USD)
  const result: Concentration = {
    topTokens: per
      .slice(0, 3)
      .filter((x) => x.s.profit > 0)
      .map(({ t, s }) => ({ mint: t.mint, symbol: t.symbol ?? '?', profitSharePct: pct1(s.profit / total), insiderSharePct: pct1(s.insiderShare) })),
    medianInsiderSharePct: pct1(median(withProfit.map((x) => x.s.insiderShare))),
    launchesWithProfit: withProfit.length,
    minProfitUsd: MIN_TOKEN_PROFIT_USD,
  }

  let dominant: Dominant | null = null
  if (total > 0 && withProfit.length >= MIN_TOKENS) {
    for (const k of [1, 2]) {
      const top = per.slice(0, k)
      const profit = top.reduce((a, x) => a + x.s.profit, 0)
      if (profit / total < 0.5) continue
      const topInsider = top.reduce((a, x) => a + x.s.profit * x.s.insiderShare, 0)
      dominant = {
        symbols: top.map((x) => x.t.symbol ?? x.t.mint.slice(0, 6)),
        profitSharePct: pct1(profit / total),
        insiderSharePct: pct1(topInsider / profit),
        insiderShareWithoutPct: pct1(total - profit > 0 ? (insider - topInsider) / (total - profit) : 0),
      }
      break
    }
  }
  return { concentration: result, dominant }
}

export { pct1, usd }
