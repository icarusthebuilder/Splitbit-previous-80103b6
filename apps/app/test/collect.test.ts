import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { runEarlyTrades } from '../server/lib/jobs/earlyTrades.ts'
import { runWatcher } from '../server/lib/jobs/watcher.ts'
import { detectLaunchpad, isLaunchVenue } from '../server/lib/pipeline/launchpad.ts'
import { parseTrades } from '../server/lib/pipeline/parse.ts'
import { hourlyQuota, shouldSample } from '../server/lib/pipeline/sampling.ts'
import { fakeCoinGecko, poolResource, testDeps, tokenIncluded, tradeResource } from './helpers.ts'

const NOW = new Date('2026-12-07T10:00:00Z')
const A = '5xpFkGq6bQ7YdBu55UNcqv75XUH3KMA5FqqtMgSupump'
const B = 'GkYHPBM7bJHVGYxscWU9ioFAD95wjGT8CFcEaqs4azcF'
const C = 'Cyxh4UcYqm5Yo5Uk5CF9W4yHg7vkDp7ZQkJ3pX1kpump'
const SOL = 'So11111111111111111111111111111111111111112'

describe('launchpad detection', () => {
  it('uses dex id and mint suffix', () => {
    expect(detectLaunchpad('pumpswap', A)).toBe('pump-fun')
    expect(detectLaunchpad('raydium', 'X'.repeat(40) + 'bonk')).toBe('bonk')
    expect(detectLaunchpad('raydium-launchlab', B)).toBe('raydium-launchlab')
    expect(detectLaunchpad('meteora-dbc', B)).toBe('meteora-dbc')
    expect(detectLaunchpad('orca', B)).toBe('orca')
    expect(detectLaunchpad('meteora-dbc', 'X'.repeat(40) + 'BAGS')).toBe('bags')
    expect(detectLaunchpad('pumpswap', 'X'.repeat(40) + 'BAGS')).toBe('bags')
    expect(detectLaunchpad('pumpswap', B)).toBe('pumpswap')
  })

  it('only takes pools on the launch venue of each launchpad', () => {
    expect(isLaunchVenue('pump-fun', 'pumpswap')).toBe(true)
    expect(isLaunchVenue('bags', 'meteora-dbc')).toBe(true)
    expect(isLaunchVenue('bags', 'pumpswap')).toBe(false)
    expect(isLaunchVenue('bonk', 'letsbonk-fun')).toBe(true)
    expect(isLaunchVenue('bonk', 'raydium')).toBe(false)
  })
})

describe('sampling', () => {
  it('spreads the daily cap per hour and per launchpad', () => {
    expect(hourlyQuota(150)).toBe(7)
    const base = { dailyCap: 150, minReserveUsd: 5000, reserveUsd: 10_000, sampledThisHour: 0, sampledThisHourForLaunchpad: 0 }
    expect(shouldSample(base)).toBe(true)
    expect(shouldSample({ ...base, reserveUsd: 4000 })).toBe(false)
    expect(shouldSample({ ...base, sampledThisHour: 7 })).toBe(false)
    expect(shouldSample({ ...base, sampledThisHour: 4, sampledThisHourForLaunchpad: 5 })).toBe(false)
    // Per-launchpad floor: the first launch of the hour is taken even when the hour is full, up to 20 a day.
    expect(shouldSample({ ...base, sampledThisHour: 7, sampledTodayForLaunchpad: 3 })).toBe(true)
    expect(shouldSample({ ...base, sampledThisHour: 7, sampledTodayForLaunchpad: 20 })).toBe(false)
    expect(shouldSample({ ...base, sampledThisHour: 7, sampledThisHourForLaunchpad: 1, sampledTodayForLaunchpad: 3 })).toBe(false)
    expect(shouldSample({ ...base, sampledThisHour: 7, sampledTodayForLaunchpad: 3, reserveUsd: 4000 })).toBe(false)
  })
})

describe('trade parsing', () => {
  it('keeps the launched token price and drops anomalous trades', () => {
    const rows = parseTrades(
      {
        data: [
          tradeResource({ tx: 't1', wallet: 'w1', kind: 'buy', mint: A, at: '2026-12-07T10:00:05Z', usd: 50, price: 0.001 }),
          tradeResource({ tx: 't2', wallet: 'w2', kind: 'sell', mint: A, at: '2026-12-07T10:01:00Z', usd: 20, price: 0.002 }),
          tradeResource({ tx: 't3', wallet: 'w3', kind: 'buy', mint: A, at: '2026-12-07T10:01:00Z', usd: 1, price: 9, anomalous: true }),
        ],
      },
      A,
    )
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ kind: 'buy', priceUsd: 0.001, volumeUsd: 50 })
    expect(rows[1]).toMatchObject({ kind: 'sell', priceUsd: 0.002 })
  })
})

describe('watcher + early trades', () => {
  const created = '2026-12-07T09:59:00Z'
  const fake = () =>
    fakeCoinGecko([
      [
        /megafilter/,
        () => ({
          data: [
            poolResource({ pool: 'PoolA', mint: A, dex: 'pumpswap', createdAt: created, reserve: 20_000, symbol: 'AAA' }),
            poolResource({ pool: 'PoolB', mint: B, dex: 'meteora-dbc', createdAt: created, reserve: 9_000, symbol: 'BBB' }),
            poolResource({ pool: 'PoolS', mint: SOL, dex: 'orca', createdAt: created, reserve: 9_000 }),
          ],
          included: [tokenIncluded(A, 'AAA'), tokenIncluded(B, 'BBB')],
        }),
      ],
      [/new_pools/, () => ({ data: [poolResource({ pool: 'PoolC', mint: C, dex: 'pump-fun', createdAt: created, reserve: 2_000 })] })],
      [
        /pools\/PoolA\/trades/,
        () => ({ data: [tradeResource({ tx: 'tx1', wallet: 'Sniper1', kind: 'buy', mint: A, at: '2026-12-07T09:59:20Z', usd: 300, price: 0.0001 })] }),
      ],
      [/pools\/PoolB\/trades/, () => ({ data: [] })],
    ])

  it('stores launches, samples liquid ones, ignores quote tokens, and is idempotent', async () => {
    const { client } = fake()
    const deps = await testDeps(client)
    const first = await runWatcher(deps, NOW)
    expect(first).toMatchObject({ liquidPools: 3, newPools: 1, inserted: 3, sampled: 2 })
    const again = await runWatcher(deps, NOW)
    expect(again).toMatchObject({ inserted: 0, sampled: 0 })

    const { db, t } = deps.database
    const rows = await db.select().from(t.launches)
    expect(rows.map((r) => r.mint).sort()).toEqual([A, B, C].sort())
    const a = rows.find((r) => r.mint === A)!
    expect(a).toMatchObject({ launchpad: 'pump-fun', symbol: 'AAA', sampled: true, stage: 'early', cohortDate: '2026-12-07', source: 'megafilter' })
    expect(rows.find((r) => r.mint === C)).toMatchObject({ sampled: false, stage: 'seen' })
  })

  it('captures early trades three times, then waits for the 24h mark', async () => {
    const { client, calls } = fake()
    const deps = await testDeps(client)
    await runWatcher(deps, NOW)
    const { db, t } = deps.database

    // Nothing is due before +2 min.
    expect((await runEarlyTrades(deps, NOW)).due).toBe(0)
    const t1 = new Date('2026-12-07T10:01:30Z')
    let r = await runEarlyTrades(deps, t1)
    expect(r).toMatchObject({ due: 2, captured: 2, trades: 1 })
    const trades = await db.select().from(t.earlyTrades)
    expect(trades[0]).toMatchObject({ wallet: 'Sniper1', kind: 'buy', secAfterLaunch: 20, mint: A })

    // Nothing is due until +10 min.
    expect((await runEarlyTrades(deps, t1)).due).toBe(0)
    await runEarlyTrades(deps, new Date('2026-12-07T10:09:30Z'))
    r = await runEarlyTrades(deps, new Date('2026-12-07T10:29:30Z'))
    expect(r.due).toBe(2)
    const [a] = await db.select().from(t.launches).where(eq(t.launches.mint, A))
    expect(a).toMatchObject({ earlyCaptures: 3, stage: 'wait24h', dueAt: '2026-12-08T09:59:00.000Z' })
    // Same trades seen again are not duplicated.
    expect(await db.select().from(t.earlyTrades)).toHaveLength(1)
    expect(calls.filter((c) => c.includes('/trades')).length).toBe(6)
  })

  it('does nothing without a key', async () => {
    const deps = await testDeps(null)
    expect(await runWatcher(deps)).toEqual({ skipped: 'no CoinGecko key' })
  })
})
