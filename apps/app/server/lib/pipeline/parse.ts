import { num, stripNetwork } from '@splitbit/core'

/** Fields of a GeckoTerminal pool resource the pipeline uses. */
export interface PoolRow {
  pool: string
  mint: string
  dex: string | undefined
  name: string
  symbol: string | null
  createdAt: string
  reserveUsd: number | null
  priceUsd: number | null
}

/** Parses a JSON:API pool list (new_pools / megafilter / pools/multi) with `include=base_token`. */
export function parsePools(body: any): PoolRow[] {
  const tokens = new Map<string, any>()
  for (const inc of body?.included ?? []) if (inc?.type === 'token') tokens.set(inc.id, inc.attributes)
  const rows: PoolRow[] = []
  for (const r of body?.data ?? []) {
    const a = r?.attributes ?? {}
    const baseId: string | undefined = r?.relationships?.base_token?.data?.id
    const mint = stripNetwork(baseId)
    const pool = a.address ?? stripNetwork(r?.id)
    if (!mint || !pool || !a.pool_created_at) continue
    const token = baseId ? tokens.get(baseId) : undefined
    rows.push({
      pool,
      mint,
      dex: r?.relationships?.dex?.data?.id,
      name: token?.name ?? String(a.name ?? '').split(' / ')[0] ?? '',
      symbol: token?.symbol ?? null,
      createdAt: new Date(a.pool_created_at).toISOString(),
      reserveUsd: num(a.reserve_in_usd),
      priceUsd: num(a.base_token_price_usd),
    })
  }
  return rows
}

export interface TradeRow {
  tx: string
  wallet: string
  kind: 'buy' | 'sell'
  volumeUsd: number | null
  priceUsd: number | null
  at: string
}

/** Parses pool trades; drops anomalous trades flagged by CoinGecko. Price is of the launched token. */
export function parseTrades(body: any, mint: string): TradeRow[] {
  const rows: TradeRow[] = []
  for (const t of body?.data ?? []) {
    const a = t?.attributes ?? {}
    if (a.is_anomalous || !a.tx_hash || !a.tx_from_address) continue
    const kind = a.kind === 'sell' ? 'sell' : 'buy'
    // On a buy the launched token is received (to_token); on a sell it is sent (from_token).
    const priceUsd = num(a.to_token_address === mint ? a.price_to_in_usd : a.price_from_in_usd)
    rows.push({ tx: a.tx_hash, wallet: a.tx_from_address, kind, volumeUsd: num(a.volume_in_usd), priceUsd, at: new Date(a.block_timestamp).toISOString() })
  }
  return rows
}
