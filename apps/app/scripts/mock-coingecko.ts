import { createHash } from 'node:crypto'
import { getBase58Decoder } from '@solana/kit'
import { fakeCoinGecko, poolResource, tokenIncluded, tradeResource } from '../test/helpers.ts'

function address(label: string): string {
  return getBase58Decoder().decode(createHash('sha256').update(label).digest())
}

const symbols = ['MOSS', 'KITE', 'TIDE', 'EMBER', 'LARK', 'FERN', 'DUNE', 'NOVA', 'REEF', 'WISP']
const venues = ['pump-fun', 'meteora-dbc', 'raydium-launchlab']

export function mockLaunch(created: Date, index: number): ReturnType<typeof fakeCoinGecko> {
  const seed = created.toISOString()
  const mint = address(seed)
  const pool = address(seed + '/pool')
  const symbol = symbols[index % symbols.length]!
  const dex = venues[index % venues.length]!
  const reserve = 9000 + index * 610
  const resource = poolResource({ pool, mint, symbol, dex, createdAt: seed, reserve })
  const included = tokenIncluded(mint, symbol)
  const poolList = { data: [resource], included: [included] }
  const id = included.id
  const variation = created.getUTCDate() + index
  const traders = Array.from({ length: 16 }, (_, rank) => {
    const profit = rank < 4 ? (variation + 2) * (5 - rank) : (rank * 37 + variation * 23) % 207 - 109
    return {
      address: address(rank === 4 ? 'recurring-retail' : seed + '/wallet/' + rank),
      name: rank === 2 ? 'Mock analyst' : null,
      label: null,
      average_buy_price_usd: rank === 1 ? '0.00008' : '0.00012',
      total_buy_usd: String(300 + rank * 12),
      realized_pnl_usd: String(profit),
      unrealized_pnl_usd: String(Math.round(profit / 4)),
    }
  })
  const trades = [0, 1].map((rank) => tradeResource({
    tx: getBase58Decoder().decode(createHash('sha512').update(seed + rank).digest()),
    wallet: traders[rank]!.address, kind: 'buy', mint,
    at: new Date(created.getTime() + (rank + 1) * 11000).toISOString(),
    usd: 300 + rank * 12, price: Number(traders[rank]!.average_buy_price_usd),
  })).reverse()
  const unix = created.getTime() / 1000
  const candles = (interval: number, count: number) => ({
    data: { id: pool, type: 'ohlcv_request_response', attributes: {
      ohlcv_list: Array.from({ length: count }, (_, i) => [
        unix + i * interval, 0.0001, 0.00013, 0.00008, 0.00012, variation % 5 ? 490 : 30,
      ]).reverse(),
    } },
    meta: {
      base: { address: mint, name: symbol, symbol, coingecko_coin_id: null },
      quote: { address: resource.relationships.quote_token.data.id.slice(7), name: 'Wrapped SOL', symbol: 'SOL', coingecko_coin_id: 'wrapped-solana' },
    },
  })
  return fakeCoinGecko([
    [/megafilter|new_pools/, () => poolList],
    [/\/trades(?:\?|$)/, () => ({ data: trades })],
    [/\/info(?:\?|$)/, () => ({ data: { ...included, attributes: { ...included.attributes,
      decimals: 6, developer_address: traders[0]!.address, gt_score: 64 + index,
      holders: { count: 230 + variation, distribution_percentage: { top_10: '38.1' } },
    } } })],
    [/top_traders/, () => ({ data: { id, type: 'top_trader', attributes: { traders } } })],
    [/top_holders/, () => ({ data: { id, type: 'top_holder', attributes: {
      last_updated_at: new Date(created.getTime() + 86400000).toISOString(),
      holders: [{ rank: 1, address: pool, label: 'LP', percentage: '13.2', realized_pnl_usd: null, unrealized_pnl_usd: null }],
    } } })],
    [/ohlcv\/minute/, () => candles(60, 60)],
    [/ohlcv\/hour/, () => candles(3600, 24)],
    [new RegExp('/tokens/' + mint + '/pools'), () => poolList],
    [new RegExp('/pools/' + pool), () => ({ data: resource })],
  ])
}
