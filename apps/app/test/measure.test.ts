import { pumpFunBondingCurve } from '@splitbit/core'
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { earliestPool, runMeasure24h, runMeasure7d, runSmartWallets } from '../server/lib/jobs/measure.ts'
import { capUnrealized, classifyWallets } from '../server/lib/pipeline/classify.ts'
import { hourlyLowsAfterFirstHour, sniperPriceBand } from '../server/lib/pipeline/measure.ts'
import { lateVolumeUsd, survived } from '../server/lib/pipeline/survival.ts'
import { fakeCoinGecko, testDeps } from './helpers.ts'

const MINT = '5xpFkGq6bQ7YdBu55UNcqv75XUH3KMA5FqqtMgSupump'
const SWAP_POOL = 'AnrsZsvGXjzjGthi9H7bWy9Xr4RELdnwHKMS5cTfqVeR'
const DEV = '7moqFjvm2MwAiMtCZoqYoTAPzRBxxMRT2ddyHThQuWjr'
const LAUNCH = Date.parse('2026-12-05T16:43:00Z') / 1000

describe('sniper price band', () => {
  it('runs from the window low to the window high, capped by later dips', () => {
    const candles = [
      [LAUNCH, 1, 2, 1, 2, 10],
      [LAUNCH + 60, 2, 5, 2, 5, 10],
      [LAUNCH + 120, 5, 6, 1.5, 3, 10],
    ]
    expect(sniperPriceBand(candles, LAUNCH, 60)).toEqual({ low: 1, high: 1.5 })
    expect(sniperPriceBand(candles.slice(0, 2), LAUNCH, 60)).toEqual({ low: 1, high: 2 })
    expect(sniperPriceBand([], LAUNCH, 60)).toBeNull()
  })

  it('is capped by every lower price in the first 24h, so a rug leaves no inferred snipers', () => {
    const firstHour = [[LAUNCH, 1, 2, 1, 2, 10], [LAUNCH + 600, 2, 3, 1.8, 2, 10]]
    const hourly = [[LAUNCH - 1200, 1, 3, 0.9, 2, 10], [LAUNCH + 3600 - 1200, 2, 2, 1.7, 1.9, 1], [LAUNCH + 7200 - 1200, 1.9, 1.9, 1.2, 1.3, 1], [LAUNCH + 30 * 3600, 1, 1, 0.1, 0.1, 1]]
    // The launch-hour candle (covered by minute candles) and candles after 24h are ignored.
    expect(hourlyLowsAfterFirstHour(hourly, LAUNCH)).toEqual([1.2])
    expect(sniperPriceBand(firstHour, LAUNCH, 60, [1.2])).toEqual({ low: 1, high: 1.2 })
    // After a rug later prices fall below every window price: no price proves an early buy.
    expect(sniperPriceBand(firstHour, LAUNCH, 60, [1.2, 1e-10])).toBeNull()
    expect(sniperPriceBand(firstHour, LAUNCH, 60, [0, Number.NaN])).toEqual({ low: 1, high: 1.8 })
  })
})

describe('unrealized PnL cap', () => {
  it('scales positive unrealized gains down to the pool liquidity, keeps losses and realized PnL', () => {
    const w = [
      { wallet: 'dev', realizedUsd: 0, unrealizedUsd: 85_000_000 },
      { wallet: 'r1', realizedUsd: 150, unrealizedUsd: 15_000_000 },
      { wallet: 'r2', realizedUsd: -40, unrealizedUsd: -20 },
      { wallet: 'r3', realizedUsd: 10, unrealizedUsd: null },
    ]
    const capped = capUnrealized(w, 2_000)
    expect(capped.factor).toBeCloseTo(2_000 / 100_000_000)
    expect(capped.wallets.map((x) => x.unrealizedUsd)).toEqual([1_700, 300, -20, null])
    expect(capped.wallets.map((x) => x.realizedUsd)).toEqual([0, 150, -40, 10])
    // Within liquidity: unchanged. Unknown liquidity: no unrealized gains count.
    const losses = w.slice(2)
    expect(capUnrealized(losses, 2_000).wallets).toBe(losses)
    expect(capUnrealized(w, 2e8).factor).toBe(1)
    expect(capUnrealized(w, null).wallets.map((x) => x.unrealizedUsd)).toEqual([0, 0, -20, null])
  })
})

describe('earliest pool', () => {
  it('prefers the launchpad venue when pools were created in the same second', () => {
    const pool = (address: string, dex: string, createdAt: string) => ({ attributes: { address, pool_created_at: createdAt }, relationships: { dex: { data: { id: dex } } } })
    const at = '2026-12-06T17:53:29Z'
    expect(earliestPool({ data: [pool('Damm', 'meteora-damm-v2', at), pool('Swap', 'pumpswap', at), pool('Dbc', 'meteora-dbc', at)] })).toMatchObject({ pool: 'Dbc', dex: 'meteora-dbc' })
    expect(earliestPool({ data: [pool('Damm', 'meteora-damm-v2', '2026-12-06T17:53:28Z'), pool('Dbc', 'meteora-dbc', at)] })).toMatchObject({ pool: 'Damm' })
  })
})

describe('classification', () => {
  it('developer → sniper → smart money → retail, LP and pools excluded', () => {
    const t = (wallet: string, avgBuyUsd: number, label: string | null = null) => ({ wallet, realizedUsd: 10, unrealizedUsd: 1, avgBuyUsd, buyUsd: 100, label })
    const rows = classifyWallets({
      traders: [t(DEV, 1), t('early', 9), t('cheap', 0.5), t('gifted', 0), t('kol', 50, 'Cented7'), t('repeat', 50), t('late', 50), t(SWAP_POOL, 1)],
      holders: [
        { wallet: 'lp', label: 'LP', pct: 17, realizedUsd: null, unrealizedUsd: null, avgBuyUsd: null },
        { wallet: 'late', label: null, pct: 1, realizedUsd: null, unrealizedUsd: -40, avgBuyUsd: 50 },
        // A bot holding cents of the token: dust, not counted.
        { wallet: 'dustbot', label: null, pct: 0.001, realizedUsd: 0, unrealizedUsd: 0.02, avgBuyUsd: 0.00001 },
      ],
      developer: DEV,
      firstBuySec: new Map([['early', 12]]),
      sniperBandUsd: { low: 0.1, high: 1 },
      excluded: new Set([SWAP_POOL]),
      smartWallets: new Map([['repeat', null]]),
      sniperWindowSec: 60,
    })
    const role = Object.fromEntries(rows.map((r) => [r.wallet, [r.role, r.confidence]]))
    expect(role).toEqual({
      [DEV]: ['developer', 1],
      early: ['sniper', 1],
      cheap: ['sniper', 0.7],
      gifted: ['retail', 1],
      kol: ['smart_money', 1],
      repeat: ['smart_money', 0.8],
      late: ['retail', 1],
    })
    // Unrealized PnL comes from the holder list (current balance).
    expect(rows.find((r) => r.wallet === 'late')).toMatchObject({ realizedUsd: 10, unrealizedUsd: -40 })
  })

  it('survival rule', () => {
    expect(survived(20_000, 10_000, 5_000)).toBe(true)
    expect(survived(2_000, 10_000, 5_000)).toBe(false)
    expect(survived(900, 0, 5_000)).toBe(false)
    expect(survived(null, 0, 5_000)).toBe(false)
    // An abandoned bonding-curve token keeps its reported liquidity but nobody trades it.
    expect(survived(7_640, 7_865, 0)).toBe(false)
    expect(survived(7_640, 7_865, 999)).toBe(false)
    expect(survived(7_640, 7_865, 1_000)).toBe(true)
    expect(survived(7_640, 7_865, null)).toBe(false)
  })

  it('late volume: hours 18–24 after launch only', () => {
    const t0 = 1_000_000
    const c = (h: number, v: number) => [t0 + h * 3600, 1, 1, 1, 1, v]
    expect(lateVolumeUsd([c(17, 500), c(18, 300), c(23, 200), c(24, 900)], t0)).toBe(500)
    expect(lateVolumeUsd([], t0)).toBe(0)
  })
})

describe('measure24h job', () => {
  const setup = async (empty = false, opts: { launchpad?: string; tokenPools?: unknown[] } = {}) => {
    const curve = await pumpFunBondingCurve(MINT)
    const { client, calls } = fakeCoinGecko([
      [new RegExp(`tokens/${MINT}/pools`), () => ({ data: opts.tokenPools ?? [] })],
      [/\/info/, () => ({ data: { attributes: { developer_address: DEV, developer_holding_percentage: '0.0', gt_score: 68.8, holders: { count: 1446, distribution_percentage: { top_10: '35.7' } }, launchpad_details: { completed: true, migrated_destination_pool_address: SWAP_POOL } } } })],
      [
        /top_traders/,
        () => ({
          data: {
            attributes: {
              traders: empty
                ? []
                : [
                    { address: DEV, realized_pnl_usd: '500', unrealized_pnl_usd: null, average_buy_price_usd: '0.000002' },
                    { address: 'SniperWa11et', realized_pnl_usd: '14911', unrealized_pnl_usd: null, average_buy_price_usd: '0.000004' },
                    { address: 'RetailWa11et', realized_pnl_usd: '-80', unrealized_pnl_usd: '-20', average_buy_price_usd: '0.00006' },
                  ],
            },
          },
        }),
      ],
      [/top_holders/, () => ({ data: { attributes: { holders: empty ? [] : [{ address: SWAP_POOL, label: 'LP', percentage: '17' }] } } })],
      [new RegExp(`pools/${curve}/ohlcv`), () => ({ data: { attributes: { ohlcv_list: [[LAUNCH, 2e-6, 9.8e-6, 1.7e-6, 6e-6, 1], [LAUNCH + 120, 9e-6, 1.2e-5, 5e-6, 6e-6, 1]] } } })],
      [new RegExp(`pools/${curve}`), () => ({ data: { attributes: { pool_created_at: '2026-12-05T16:43:00Z', reserve_in_usd: '0' } } })],
      [new RegExp(`pools/multi/${SWAP_POOL}`), () => ({ data: [{ attributes: { address: SWAP_POOL, reserve_in_usd: '3000', base_token_price_usd: '0.00001', volume_usd: { h24: '1500' } } }] })],
      // Still traded in hours 18–24: $1,800 of volume (the hour-17 candle does not count).
      [new RegExp(`pools/${SWAP_POOL}/ohlcv`), () => ({ data: { attributes: { ohlcv_list: [[LAUNCH + 17 * 3600, 5e-5, 5e-5, 5e-5, 5e-5, 9000], [LAUNCH + 19 * 3600, 5e-5, 5e-5, 5e-5, 5e-5, 1200], [LAUNCH + 23 * 3600, 5e-5, 5e-5, 5e-5, 5e-5, 600]] } } })],
      [new RegExp(`pools/${SWAP_POOL}`), () => ({ data: { attributes: { reserve_in_usd: '17126', base_token_price_usd: '0.00005' } } })],
    ])
    const deps = await testDeps(client)
    const { db, t } = deps.database
    await db.insert(t.launches).values({
      mint: MINT, pool: SWAP_POOL, dex: 'pumpswap', launchpad: opts.launchpad ?? 'pump-fun', symbol: 'Blep', createdAt: '2026-12-05T16:51:03.000Z',
      discoveredAt: '2026-12-05T16:52:00.000Z', cohortDate: '2026-12-05', reserveAtDiscovery: 9000, source: 'megafilter', sampled: true, stage: 'wait24h', dueAt: '2026-12-06T16:51:03.000Z',
    })
    return { deps, db, t, calls, curve }
  }

  it('finds the bonding-curve launch, classifies wallets and records survival', async () => {
    const { deps, db, t, curve } = await setup()
    expect(await runMeasure24h(deps, new Date('2026-12-06T16:50:00Z'))).toMatchObject({ due: 0 })
    expect(await runMeasure24h(deps, new Date('2026-12-06T17:00:00Z'))).toMatchObject({ due: 1, measured: 1 })
    const [launch] = await db.select().from(t.launches).where(eq(t.launches.mint, MINT))
    expect(launch).toMatchObject({ stage: 'measured24h', launchPool: curve, launchedAt: '2026-12-05T16:43:00.000Z' })
    const rows = await db.select().from(t.walletRoles)
    const roles = Object.fromEntries(rows.map((r) => [r.wallet, r.role]))
    expect(roles).toEqual({ [DEV]: 'developer', SniperWa11et: 'sniper', RetailWa11et: 'retail' })
    expect(rows.find((r) => r.wallet === 'SniperWa11et')).toMatchObject({ confidence: 0.7, avgBuyUsd: 0.000004 })
    const [m] = await db.select().from(t.measurements)
    expect(m).toMatchObject({ horizon: '24h', reserveUsd: 17126, survived: true })
    expect(JSON.parse(m!.infoJson!).lateVolumeUsd).toBe(1800)
    expect(JSON.parse(m!.sourcesJson!).every((s: any) => !JSON.stringify(s).includes('test'))).toBe(true)

    // 7 days later: liquidity fell to $3k of $9k at discovery → survives (≥ $2.25k and ≥ $1k, $1.5k traded in 24h).
    expect(await runMeasure7d(deps, new Date('2026-12-12T17:00:00Z'))).toMatchObject({ measured: 1 })
    const m7 = (await db.select().from(t.measurements)).find((x) => x.horizon === '7d')
    expect(m7).toMatchObject({ reserveUsd: 3000, survived: true })
  })

  it('excludes a later pair of an older token, and relabels a launch found on its first pool', async () => {
    const pool = (address: string, dex: string, createdAt: string) => ({ id: `solana_${address}`, type: 'pool', attributes: { address, pool_created_at: createdAt }, relationships: { dex: { data: { id: dex } } } })
    const old = await setup(false, { launchpad: 'pumpswap', tokenPools: [pool(SWAP_POOL, 'pumpswap', '2026-12-05T16:51:03Z'), pool('OldPool', 'raydium', '2026-11-20T10:00:00Z')] })
    expect(await runMeasure24h(old.deps, new Date('2026-12-06T17:00:00Z'))).toMatchObject({ excluded: 1 })

    const dbc = await setup(false, { launchpad: 'pumpswap', tokenPools: [pool(SWAP_POOL, 'pumpswap', '2026-12-05T16:51:03Z'), pool('DbcPool', 'meteora-dbc', '2026-12-05T16:50:57Z')] })
    expect(await runMeasure24h(dbc.deps, new Date('2026-12-06T17:00:00Z'))).toMatchObject({ measured: 1 })
    const [launch] = await dbc.db.select().from(dbc.t.launches)
    expect(launch).toMatchObject({ launchpad: 'meteora-dbc', launchPool: 'DbcPool', launchedAt: '2026-12-05T16:50:57.000Z' })
  })

  it('retries empty lists at 30h, then excludes', async () => {
    const { deps, db, t } = await setup(true)
    expect(await runMeasure24h(deps, new Date('2026-12-06T17:00:00Z'))).toMatchObject({ retry: 1 })
    expect((await db.select().from(t.launches))[0]!.dueAt).toBe('2026-12-06T22:51:03.000Z')
    expect(await runMeasure24h(deps, new Date('2026-12-06T23:00:00Z'))).toMatchObject({ excluded: 1 })
  })

  it('smart wallets need wins in 3 tokens', async () => {
    const deps = await testDeps(null)
    const { db, t } = deps.database
    for (const mint of ['m1', 'm2', 'm3']) {
      await db.insert(t.measurements).values({ mint, horizon: '24h', at: '2026-12-06T00:00:00Z' })
      await db.insert(t.walletRoles).values([
        { mint, wallet: 'winner', role: 'retail', confidence: 1, realizedUsd: 50, unrealizedUsd: 0 },
        { mint, wallet: 'dev', role: 'developer', confidence: 1, realizedUsd: 50, unrealizedUsd: 0 },
        { mint, wallet: 'centsbot', role: 'retail', confidence: 1, realizedUsd: 2, unrealizedUsd: 0.01 },
      ])
    }
    expect(await runSmartWallets(deps, new Date('2026-12-07T00:00:00Z'))).toMatchObject({ smartWallets: 1 })
    expect((await db.select().from(t.smartWallets))[0]).toMatchObject({ wallet: 'winner', wins14d: 3 })
  })
})

describe('measure24h unrealized cap', () => {
  it('caps a token whose holders show more unrealized profit than the pool holds', async () => {
    const POOL = 'DbcPoo1111111111111111111111111111111111111'
    const mint = 'CLfbQ2LswrXDxfGKdU5CnxuusGm5VhSkV6Yzg8g7CjKq'
    const { client } = fakeCoinGecko([
      [/\/pools$/, () => ({ data: [] })],
      [/\/info/, () => ({ data: { attributes: { developer_address: DEV } } })],
      [/top_traders/, () => ({ data: { attributes: { traders: [{ address: 'buyer', realized_pnl_usd: '150', unrealized_pnl_usd: '1000000', average_buy_price_usd: '0.01' }] } } })],
      [/top_holders/, () => ({ data: { attributes: { holders: [{ address: DEV, unrealized_pnl_usd: '85000000' }, { address: 'buyer', unrealized_pnl_usd: '15000000' }, { address: 'loser', unrealized_pnl_usd: '-30' }] } } })],
      [/ohlcv/, () => ({ data: { attributes: { ohlcv_list: [] } } })],
      [new RegExp(`pools/${POOL}`), () => ({ data: { attributes: { reserve_in_usd: '2000', base_token_price_usd: '0.000004' } } })],
    ])
    const deps = await testDeps(client)
    const { db, t } = deps.database
    await db.insert(t.launches).values({
      mint, pool: POOL, dex: 'meteora-dbc', launchpad: 'meteora-dbc', symbol: 'SCUM', createdAt: '2026-12-05T16:51:03.000Z',
      discoveredAt: '2026-12-05T16:52:00.000Z', cohortDate: '2026-12-05', reserveAtDiscovery: 9000, source: 'megafilter', sampled: true, stage: 'wait24h', dueAt: '2026-12-06T16:51:03.000Z',
    })
    expect(await runMeasure24h(deps, new Date('2026-12-06T17:00:00Z'))).toMatchObject({ measured: 1 })
    const u = Object.fromEntries((await db.select().from(t.walletRoles)).map((r) => [r.wallet, [r.realizedUsd, r.unrealizedUsd]]))
    expect(u).toEqual({ [DEV]: [null, 1700], buyer: [150, 300], loser: [null, -30] })
    const [m] = await db.select().from(t.measurements)
    expect(JSON.parse(m!.infoJson!)).toMatchObject({ unrealizedGainRawUsd: 100_000_000, unrealizedCapFactor: 0.00002 })
  })
})
