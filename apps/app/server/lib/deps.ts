import { CoinGeckoClient } from '@splitbit/core'
import type { Database } from './db/index.ts'
import type { Env } from './env.ts'

/** Everything a route or job needs, built once at boot (tests build their own). */
export interface Deps {
  cfg: Env
  database: Database
  /** Null when no key is configured: the API still serves stored data. */
  coingecko: CoinGeckoClient | null
  usage: { calls: number }
  version: string
}

export function buildDeps(cfg: Env, database: Database): Deps {
  const usage = { calls: 0 }
  const coingecko = cfg.COINGECKO_API_KEY
    ? new CoinGeckoClient({
        apiKey: cfg.COINGECKO_API_KEY,
        plan: cfg.COINGECKO_PLAN,
        rpm: cfg.COINGECKO_RPM,
        onRequest: () => {
          usage.calls += 1
        },
      })
    : null
  return { cfg, database, coingecko, usage, version: '0.1.0' }
}
