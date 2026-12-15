import { and, asc, eq, gte } from 'drizzle-orm'
import type { LaunchpadHistory, LaunchpadRow, Paged } from '@splitbit/shared'
import type { Deps } from '../deps.ts'
import { notFound } from '../errors.ts'
import { launchpadName } from '../methodology.ts'
import { daysAgo } from './params.ts'

const round1 = (n: number) => Math.round(n * 10) / 10
/** Fewer sampled tokens than this in the window: flagged and listed after the others. */
export const MIN_LEAGUE_TOKENS = 5

/** League table: token-weighted means over the window, best fairness first; launchpads with too few tokens last. */
export async function launchpadLeague(deps: Deps, window: 7 | 30): Promise<Paged<LaunchpadRow>> {
  const { db, t } = deps.database
  const rows = await db.select().from(t.launchpadDaily).where(gte(t.launchpadDaily.date, daysAgo(window))).orderBy(asc(t.launchpadDaily.date))
  const byId = new Map<string, typeof rows>()
  for (const row of rows) byId.set(row.launchpad, [...(byId.get(row.launchpad) ?? []), row])
  const items: LaunchpadRow[] = [...byId].map(([id, days]) => {
    const tokens = days.reduce((s, d) => s + d.tokens, 0) || 1
    const weighted = (pick: (d: (typeof days)[number]) => number) => days.reduce((s, d) => s + pick(d) * d.tokens, 0) / tokens
    return {
      id,
      name: launchpadName(id),
      fairness7d: round1(weighted((d) => d.fairness)),
      trend: days.map((d) => round1(d.fairness)),
      tokens7d: days.reduce((s, d) => s + d.tokens, 0),
      insiderSharePct: round1(weighted((d) => d.insiderShare) * 100),
      retailUnderwaterPct: round1(weighted((d) => d.retailUnderwater) * 100),
    }
  })
  const thin = (r: LaunchpadRow) => (r.tokens7d < MIN_LEAGUE_TOKENS ? 1 : 0)
  items.sort((a, b) => thin(a) - thin(b) || b.fairness7d - a.fairness7d)
  return { items }
}

/** One launchpad's daily scores over the last `days` days. */
export async function launchpadHistory(deps: Deps, id: string, days: number): Promise<LaunchpadHistory> {
  const { db, t } = deps.database
  const rows = await db
    .select()
    .from(t.launchpadDaily)
    .where(and(eq(t.launchpadDaily.launchpad, id), gte(t.launchpadDaily.date, daysAgo(days))))
    .orderBy(asc(t.launchpadDaily.date))
  if (rows.length === 0) throw notFound(`No data for launchpad "${id}" yet.`)
  return {
    id,
    name: launchpadName(id),
    days: rows.map((r) => ({
      date: r.date,
      id,
      tokens: r.tokens,
      fairness: r.fairness,
      insiderSharePct: round1(r.insiderShare * 100),
      retailUnderwaterPct: round1(r.retailUnderwater * 100),
      survival24hPct: round1(r.survival * 100),
    })),
  }
}
