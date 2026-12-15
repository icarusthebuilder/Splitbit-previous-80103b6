import { describe, expect, it } from 'vitest'
import { runWatcher } from '../server/lib/jobs/watcher.ts'
import { fakeCoinGecko, poolResource, testDeps } from './helpers.ts'

describe('hourly sample quota', () => {
  it('caps the hour at dailyCap/24 and one launchpad at 60% of it', async () => {
    const pools = Array.from({ length: 12 }, (_, i) =>
      poolResource({ pool: `P${i}`, mint: `M${i}`.padEnd(40, 'x') + 'pump', dex: 'pumpswap', createdAt: '2026-12-07T09:58:00Z', reserve: 20_000 }),
    )
    const { client } = fakeCoinGecko([
      [/megafilter/, () => ({ data: pools })],
      [/new_pools/, () => ({ data: [] })],
    ])
    const deps = await testDeps(client)
    const r = await runWatcher(deps, new Date('2026-12-07T10:00:00Z'))
    expect(r.sampled).toBe(5)
  })

  it('counts upgrades into the sample in the hour they happen', async () => {
    const mint = (i: number) => `U${i}`.padEnd(40, 'x') + 'pump'
    const tiny = Array.from({ length: 8 }, (_, i) => poolResource({ pool: `T${i}`, mint: mint(i), dex: 'pump-fun', createdAt: '2026-12-07T09:58:00Z', reserve: 2_000 }))
    const liquid = Array.from({ length: 8 }, (_, i) => poolResource({ pool: `L${i}`, mint: mint(i), dex: 'pumpswap', createdAt: '2026-12-07T10:58:00Z', reserve: 20_000 }))
    let phase = 0
    const { client } = fakeCoinGecko([
      [/megafilter/, () => ({ data: phase === 0 ? [] : liquid })],
      [/new_pools/, () => ({ data: phase === 0 ? tiny : [] })],
    ])
    const deps = await testDeps(client)
    await runWatcher(deps, new Date('2026-12-07T09:59:00Z'))
    phase = 1
    expect((await runWatcher(deps, new Date('2026-12-07T11:00:00Z'))).sampled).toBe(5)
    expect((await runWatcher(deps, new Date('2026-12-07T11:02:00Z'))).sampled).toBe(0)
  })

  it('still samples a smaller launchpad when busy ones have filled the hour', async () => {
    const pump = Array.from({ length: 12 }, (_, i) =>
      poolResource({ pool: `P${i}`, mint: `M${i}`.padEnd(40, 'x') + 'pump', dex: 'pump-fun', createdAt: '2026-12-07T09:58:00Z', reserve: 20_000 }),
    )
    const dbc = Array.from({ length: 4 }, (_, i) =>
      poolResource({ pool: `D${i}`, mint: `D${i}`.padEnd(44, 'y'), dex: 'meteora-dbc', createdAt: '2026-12-07T09:58:00Z', reserve: 20_000 }),
    )
    const lab = [0, 1].map((i) => poolResource({ pool: `R${i}`, mint: `R${i}`.padEnd(44, 'z'), dex: 'raydium-launchlab', createdAt: '2026-12-07T09:59:00Z', reserve: 20_000 }))
    const bagsOnPumpswap = poolResource({ pool: 'B0', mint: 'B0'.padEnd(40, 'w') + 'BAGS', dex: 'pumpswap', createdAt: '2026-12-07T09:59:00Z', reserve: 20_000 })
    const { client } = fakeCoinGecko([
      [/megafilter/, () => ({ data: [...pump, ...dbc, ...lab, bagsOnPumpswap] })],
      [/new_pools/, () => ({ data: [] })],
    ])
    const deps = await testDeps(client)
    await runWatcher(deps, new Date('2026-12-07T10:00:00Z'))
    const { db, t } = deps.database
    const rows = await db.select().from(t.launches)
    const sampledBy = (lp: string) => rows.filter((r) => r.sampled && r.launchpad === lp).length
    expect(sampledBy('pump-fun')).toBe(5)
    expect(sampledBy('meteora-dbc')).toBe(2)
    expect(sampledBy('raydium-launchlab')).toBe(1) // the floor: one per launchpad per hour
    expect(rows.some((r) => r.mint.endsWith('BAGS'))).toBe(false) // a later pair, not a launch
  })
})
