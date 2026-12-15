/**
 * Which launchpad a token came from. CoinGecko's `launchpad_details` does not name the
 * launchpad, so we use the vanity suffix launchpads give their mints (pump.fun `…pump`, Bonk
 * `…bonk`, Bags `…BAGS`), then the DEX id of the pool.
 */
export function detectLaunchpad(dexId: string | undefined, mint: string): string {
  const dex = (dexId ?? '').toLowerCase()
  if (mint.endsWith('pump')) return 'pump-fun'
  if (mint.endsWith('bonk')) return 'bonk'
  if (mint.toLowerCase().endsWith('bags')) return 'bags'
  if (dex === 'pump-fun') return 'pump-fun'
  // A new token whose first pool is on PumpSwap itself, without the pump.fun bonding curve.
  if (dex === 'pumpswap') return 'pumpswap'
  if (dex.includes('bonk')) return 'bonk'
  if (dex.includes('launchlab')) return 'raydium-launchlab'
  if (dex === 'meteora-dbc') return 'meteora-dbc'
  if (dex.includes('moonshot') || mint.endsWith('moon')) return 'moonshot'
  return dex || 'unknown'
}

/**
 * Whether a pool on this DEX is where the launchpad launches tokens. A pump.fun token's PumpSwap
 * pool counts because measurement traces it back to the bonding curve; for other launchpads a pool
 * on another DEX is a later pair of an older token, so its "first buyers" would not be launch buyers.
 */
export function isLaunchVenue(launchpad: string, dexId: string | undefined): boolean {
  const dex = (dexId ?? '').toLowerCase()
  switch (launchpad) {
    case 'pump-fun':
      return dex === 'pump-fun' || dex === 'pumpswap'
    case 'pumpswap':
      return dex === 'pumpswap'
    case 'bonk':
      return dex.includes('bonk') || dex.includes('launchlab')
    case 'raydium-launchlab':
      return dex.includes('launchlab')
    case 'bags':
    case 'meteora-dbc':
      return dex === 'meteora-dbc'
    case 'moonshot':
      return dex.includes('moonshot')
    default:
      return false
  }
}

/**
 * Launchpads we track. A new pool on any other DEX (Raydium CLMM, Orca, Meteora DAMM…) is often a
 * new pair for an old token, not a launch, so it is ignored.
 */
export const LAUNCHPADS = new Set(['pump-fun', 'pumpswap', 'bonk', 'raydium-launchlab', 'bags', 'meteora-dbc', 'moonshot'])
export const isLaunchpad = (id: string) => LAUNCHPADS.has(id)

/** Quote assets: a pool whose base token is one of these is not a launch. */
export const QUOTE_MINTS = new Set([
  'So11111111111111111111111111111111111111112', // wSOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
])
