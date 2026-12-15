import { CoinGeckoClient } from '@splitbit/core'
import { createDatabase } from '../server/lib/db/index.ts'
import type { Deps } from '../server/lib/deps.ts'
import { loadEnv } from '../server/lib/env.ts'

/** Routes fake CoinGecko responses by URL substring; records every requested path. */
export function fakeCoinGecko(routes: [RegExp, (url: string) => unknown][]) {
  const calls: string[] = []
  const fetchImpl = (async (url: string) => {
    calls.push(url)
    const route = routes.find(([re]) => re.test(url))
    if (!route) return new Response('{}', { status: 404 })
    return new Response(JSON.stringify(route[1](url)), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
  const client = new CoinGeckoClient({ apiKey: 'test', fetchImpl, rpm: 60_000, sleep: async () => {} })
  return { client, calls }
}

export async function testDeps(coingecko: CoinGeckoClient | null, env: Record<string, string> = {}): Promise<Deps> {
  const database = createDatabase(':memory:')
  await database.migrate()
  const cfg = loadEnv({ APP_ENV: 'test', DATABASE_URL: ':memory:', ...env })
  return { cfg, database, coingecko, usage: { calls: 0 }, version: 'test' }
}

/** Synthetic GeckoTerminal pool resource (shape from `npm run probe`). */
export function poolResource(p: { pool: string; mint: string; dex: string; createdAt: string; reserve: number; symbol?: string }) {
  return {
    id: `solana_${p.pool}`,
    type: 'pool',
    attributes: { address: p.pool, name: `${p.symbol ?? 'TKN'} / SOL`, pool_created_at: p.createdAt, reserve_in_usd: String(p.reserve), base_token_price_usd: '0.0001' },
    relationships: {
      base_token: { data: { id: `solana_${p.mint}`, type: 'token' } },
      quote_token: { data: { id: 'solana_So11111111111111111111111111111111111111112', type: 'token' } },
      dex: { data: { id: p.dex, type: 'dex' } },
    },
  }
}

export const tokenIncluded = (mint: string, symbol: string) => ({ id: `solana_${mint}`, type: 'token', attributes: { address: mint, name: symbol, symbol } })

export function tradeResource(t: { tx: string; wallet: string; kind: 'buy' | 'sell'; mint: string; at: string; usd: number; price: number; anomalous?: boolean }) {
  const sol = 'So11111111111111111111111111111111111111112'
  return {
    id: `solana_${t.tx}`,
    type: 'trade',
    attributes: {
      block_timestamp: t.at,
      tx_hash: t.tx,
      tx_from_address: t.wallet,
      kind: t.kind,
      from_token_address: t.kind === 'buy' ? sol : t.mint,
      to_token_address: t.kind === 'buy' ? t.mint : sol,
      price_from_in_usd: t.kind === 'buy' ? '150' : String(t.price),
      price_to_in_usd: t.kind === 'buy' ? String(t.price) : '150',
      volume_in_usd: String(t.usd),
      is_anomalous: t.anomalous ?? false,
    },
  }
}
