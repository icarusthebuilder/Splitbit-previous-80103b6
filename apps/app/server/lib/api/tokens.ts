import { and, eq } from 'drizzle-orm'
import { ROLES, type Role, type TokenBreakdown } from '@splitbit/shared'
import type { Deps } from '../deps.ts'
import { notFound } from '../errors.ts'
import { pct1, summarize } from '../pipeline/aggregate.ts'
import { pnl } from '../pipeline/classify.ts'

/** Role breakdown of one sampled token, built only from what the pipeline stored. */
export async function tokenBreakdown(deps: Deps, mint: string): Promise<TokenBreakdown> {
  const { db, t } = deps.database
  const [launch] = await db.select().from(t.launches).where(eq(t.launches.mint, mint)).limit(1)
  if (!launch) throw notFound('This token is not in our sampled cohorts.')
  const [roles, [measurement]] = await Promise.all([
    db.select().from(t.walletRoles).where(eq(t.walletRoles.mint, mint)),
    db.select().from(t.measurements).where(
      and(eq(t.measurements.mint, mint), eq(t.measurements.horizon, '24h')),
    ).limit(1),
  ])
  const summary = summarize([{
    mint,
    symbol: launch.symbol,
    launchpad: launch.launchpad ?? 'unknown',
    survived24h: !!measurement?.survived,
    wallets: roles.map(row => ({ ...row, role: row.role as Role })),
  }])
  const byRole = ROLES.map((role) => {
    const rows = roles.filter((r) => r.role === role)
    return { role, wallets: rows.length, pnlUsd: rows.reduce((s, r) => s + (pnl(r) ?? 0), 0) }
  }).filter((r) => r.wallets > 0)
  const wallets = roles
    .map((r) => ({ address: r.wallet, role: r.role as Role, confidence: r.confidence, entrySecAfterLaunch: r.entrySec, pnlUsd: pnl(r) }))
    .sort((a, b) => Math.abs(b.pnlUsd ?? 0) - Math.abs(a.pnlUsd ?? 0))
    .slice(0, 30)
  return {
    mint,
    symbol: launch.symbol,
    launchpad: launch.launchpad,
    launchedAt: launch.launchedAt ?? launch.createdAt,
    summary: {
      wallets: summary.wallets,
      profitUsd: summary.wallets ? summary.profit : null,
      insiderSharePct: summary.profit > 0 ? pct1(summary.insiderShare) : null,
      roles: summary.roles,
    },
    roles: byRole,
    wallets,
    sources: measurement?.sourcesJson ? JSON.parse(measurement.sourcesJson) : [],
  }
}
