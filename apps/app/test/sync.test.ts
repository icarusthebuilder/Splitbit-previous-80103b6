import { describe, expect, it } from 'vitest'
import { createDatabase } from '../server/lib/db/index.ts'
import { runSync } from '../server/lib/jobs/sync.ts'
import { testDeps } from './helpers.ts'

const launch = (mint: string, sampled = true) => ({
  mint, pool: `p_${mint}`, launchpad: 'pump-fun', symbol: mint.toUpperCase(), createdAt: '2026-12-07T10:00:00Z',
  discoveredAt: '2026-12-07T10:01:00Z', cohortDate: '2026-12-07', sampled, stage: sampled ? 'measured24h' : 'seen',
})

describe('sync to the online database', () => {
  it('copies only published data, incrementally and idempotently', async () => {
    const deps = await testDeps(null)
    const target = createDatabase(':memory:')
    await target.migrate()
    const { db, t } = deps.database

    expect(await runSync(deps)).toEqual({ skipped: 'no SYNC_DATABASE_URL' })

    await db.insert(t.launches).values([launch('a'), launch('b'), launch('unsampled', false)])
    await db.insert(t.earlyTrades).values({ tx: 'tx1', mint: 'a', pool: 'p_a', wallet: 'w1', kind: 'buy', at: '2026-12-07T10:00:10Z' })
    await db.insert(t.measurements).values({ mint: 'a', horizon: '24h', at: '2026-12-08T10:00:00Z', reserveUsd: 9000, survived: true })
    await db.insert(t.walletRoles).values([
      { mint: 'a', wallet: 'w1', role: 'sniper', confidence: 1, realizedUsd: 100, unrealizedUsd: 0 },
      { mint: 'a', wallet: 'w2', role: 'retail', confidence: 1, realizedUsd: -5, unrealizedUsd: 0 },
    ])
    await db.insert(t.reports).values({ date: '2026-12-09', cohortDate: '2026-12-07', tokens: 1, headline: 'h', json: '{}', hash: 'x', generatedAt: 'g' })
    await db.insert(t.launchpadDaily).values({ date: '2026-12-07', launchpad: 'pump-fun', tokens: 1, fairness: 50, insiderShare: 0.5, retailUnderwater: 0.5, survival: 1 })

    expect(await runSync(deps, target)).toEqual({ tokens: 1, wallets: 2, reports: 1, launchpadRows: 1 })
    const r = target.db
    expect((await r.select().from(t.launches)).map((l) => l.mint)).toEqual(['a'])
    expect(await r.select().from(t.walletRoles)).toHaveLength(2)
    expect(await r.select().from(t.earlyTrades)).toHaveLength(0)
    expect(await r.select().from(t.reports)).toHaveLength(1)
    expect((await r.select().from(t.syncState)).map((x) => x.name)).toEqual(['lastSyncAt'])

    // Nothing new: no token is copied again, and nothing is duplicated.
    expect(await runSync(deps, target)).toMatchObject({ tokens: 0 })
    expect(await r.select().from(t.walletRoles)).toHaveLength(2)

    // A new measurement (b) and a newly committed report are picked up.
    await db.insert(t.measurements).values({ mint: 'b', horizon: '24h', at: '2026-12-08T11:00:00Z', reserveUsd: 100, survived: false })
    await db.update(t.reports).set({ commitTx: 'SIG' })
    expect(await runSync(deps, target)).toMatchObject({ tokens: 1 })
    expect((await r.select().from(t.launches)).map((l) => l.mint).sort()).toEqual(['a', 'b'])
    expect((await r.select().from(t.reports))[0]!.commitTx).toBe('SIG')
  })
})
