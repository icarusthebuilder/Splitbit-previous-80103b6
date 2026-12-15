import { and, asc, desc, eq, gte, inArray, isNotNull, or, sql } from 'drizzle-orm'
import type { Paged, Role, StandExample, StandResult } from '@splitbit/shared'
import type { Deps } from '../deps.ts'
import { daysAgo } from './params.ts'

const ROLE_TEXT: Record<Role, string> = { developer: 'the developer', sniper: 'a sniper', smart_money: 'smart money', retail: 'retail' }

/** Share (0–100) of values strictly below x. */
export function percentile(values: number[], x: number): number {
  return Math.round((values.filter((v) => v < x).length / values.length) * 100)
}

/**
 * Where do I stand? The role, PnL and percentiles of one wallet across the sampled cohorts of the
 * last `days` days. Only wallets observed in those cohorts can be matched.
 */
export async function computeStand(deps: Deps, address: string, days: number): Promise<StandResult> {
  const { db, t } = deps.database
  const rows = await db
    .select({
      mint: t.walletRoles.mint,
      role: t.walletRoles.role,
      realizedUsd: t.walletRoles.realizedUsd,
      unrealizedUsd: t.walletRoles.unrealizedUsd,
      entrySec: t.walletRoles.entrySec,
      symbol: t.launches.symbol,
      date: t.launches.cohortDate,
    })
    .from(t.walletRoles)
    .innerJoin(t.launches, eq(t.launches.mint, t.walletRoles.mint))
    .where(and(eq(t.walletRoles.wallet, address), gte(t.launches.cohortDate, daysAgo(days))))

  const body: StandResult = {
    address,
    tokensFound: rows.length,
    items: rows.map((r) => ({
      mint: r.mint,
      symbol: r.symbol,
      date: r.date,
      role: r.role as Role,
      entrySecAfterLaunch: r.entrySec,
      pnlUsd: r.realizedUsd === null && r.unrealizedUsd === null ? null : (r.realizedUsd ?? 0) + (r.unrealizedUsd ?? 0),
    })),
  }
  if (rows.length === 0) {
    body.note =
      `This wallet was not observed in the sampled launches of the last ${days} days. ` +
      `We follow about ${deps.cfg.COHORT_SAMPLE_SIZE} launches a day and see up to 50 top traders plus the top holders of each, so most wallets are not in the sample.`
    return body
  }

  // Compare with the retail wallets of the same tokens.
  const peers = await db
    .select({ mint: t.walletRoles.mint, r: t.walletRoles.realizedUsd, u: t.walletRoles.unrealizedUsd, entrySec: t.walletRoles.entrySec })
    .from(t.walletRoles)
    .where(and(inArray(t.walletRoles.mint, rows.map((r) => r.mint)), eq(t.walletRoles.role, 'retail')))
  const peerPnl = peers.filter((p) => p.r !== null || p.u !== null).map((p) => (p.r ?? 0) + (p.u ?? 0))
  const peerEntry = peers.filter((p) => p.entrySec !== null).map((p) => p.entrySec!)
  const pnls = body.items.map((i) => i.pnlUsd).filter((x): x is number => x !== null)
  const entries = body.items.map((i) => i.entrySecAfterLaunch).filter((x): x is number => x !== null)
  const total = pnls.reduce((a, b) => a + b, 0)
  const avgEntry = entries.length ? entries.reduce((a, b) => a + b, 0) / entries.length : null
  const pnlPct = pnls.length && peerPnl.length ? percentile(peerPnl, total / pnls.length) : null
  const entryPct = avgEntry !== null && peerEntry.length ? percentile(peerEntry, avgEntry) : null
  const counts = new Map<Role, number>()
  for (const i of body.items) counts.set(i.role, (counts.get(i.role) ?? 0) + 1)
  const role = [...counts].sort((a, b) => b[1] - a[1])[0]![0]
  const money = `${total >= 0 ? '+' : '−'}$${Math.abs(Math.round(total)).toLocaleString('en-US')}`
  const tokens = `${rows.length} sampled token${rows.length > 1 ? 's' : ''}`
  // Say plainly when CoinGecko reported no PnL, instead of showing a misleading "$0".
  const pnlText = !pnls.length
    ? '. CoinGecko reported no PnL for this wallet in these launches.'
    : pnls.length < body.items.length
      ? `, ${money} across the ${pnls.length} with reported PnL.`
      : `, ${money} in total.`
  body.summary = {
    role,
    pnlUsd: pnls.length ? Math.round(total) : null,
    pnlPercentileInRetail: pnlPct,
    avgEntryPercentile: entryPct,
    text:
      `Across ${tokens} you were mostly ${ROLE_TEXT[role]}${pnlText}` +
      (pnlPct !== null ? ` Per token, that beats ${pnlPct}% of observed retail wallets in the same launches.` : ''),
  }
  return body
}

/**
 * Wallets from the latest report's cohort to try "Where do I stand?" with: the best-paid sniper,
 * the best and the worst retail wallet. Developers are left out (one wallet = one token's creator).
 */
export async function standExamples(deps: Deps): Promise<Paged<StandExample>> {
  const { db, t } = deps.database
  const [latest] = await db.select({ cohortDate: t.reports.cohortDate }).from(t.reports).orderBy(desc(t.reports.date)).limit(1)
  if (!latest) return { items: [] }
  const pnl = sql<number>`coalesce(${t.walletRoles.realizedUsd}, 0) + coalesce(${t.walletRoles.unrealizedUsd}, 0)`
  const pick = async (role: Role, order: 'best' | 'worst', label: string): Promise<StandExample | null> => {
    const [row] = await db
      .select({ address: t.walletRoles.wallet, pnl })
      .from(t.walletRoles)
      .innerJoin(t.launches, eq(t.launches.mint, t.walletRoles.mint))
      .where(and(eq(t.launches.cohortDate, latest.cohortDate), eq(t.walletRoles.role, role), or(isNotNull(t.walletRoles.realizedUsd), isNotNull(t.walletRoles.unrealizedUsd))))
      .orderBy(order === 'best' ? desc(pnl) : asc(pnl))
      .limit(1)
    if (!row || (order === 'best' ? row.pnl <= 0 : row.pnl >= 0)) return null
    return { address: row.address, role, label, pnlUsd: Math.round(row.pnl) }
  }
  const items = await Promise.all([pick('sniper', 'best', 'a sniper'), pick('retail', 'best', 'a retail winner'), pick('retail', 'worst', 'a retail loser')])
  return { items: items.filter((x): x is StandExample => x !== null) }
}
