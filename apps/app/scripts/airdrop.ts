/**
 * Funds the Memo wallet (MEMO_SECRET_KEY in .env) with free devnet SOL, so committing reports
 * costs nothing. On mainnet (SOLANA_CLUSTER=mainnet) it only prints the address and balance:
 * send the wallet a little real SOL yourself. Prints only the public address and balance.
 *   npm run wallet:airdrop -w @splitbit/app
 */
import { address, createSolanaRpc, lamports } from '@solana/kit'
import { memoSignerAddress } from '@splitbit/core'

const secret = process.env.MEMO_SECRET_KEY
if (!secret) {
  console.error('MEMO_SECRET_KEY is not set. Run `npm run wallet:new -w @splitbit/app` first.')
  process.exit(1)
}
const owner = address(await memoSignerAddress(secret))
const mainnet = process.env.SOLANA_CLUSTER === 'mainnet'
const rpc = createSolanaRpc(process.env.SOLANA_RPC_URL || (mainnet ? 'https://api.mainnet-beta.solana.com' : 'https://api.devnet.solana.com'))
const balance = async () => Number((await rpc.getBalance(owner).send()).value) / 1e9

console.log(`Memo wallet: ${owner}`)
if (mainnet) {
  console.log(`Mainnet balance: ${await balance()} SOL`)
  console.log('Mainnet has no airdrop: send this address ~0.01 SOL (about 1,400 reports at ~0.000007 SOL each).')
  process.exit(0)
}
console.log(`Devnet balance before: ${await balance()} SOL`)
try {
  const sig = await rpc.requestAirdrop(owner, lamports(1_000_000_000n)).send()
  console.log(`Airdrop requested: ${sig}`)
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 2_000))
    const { value } = await rpc.getSignatureStatuses([sig]).send()
    if (value[0]?.confirmationStatus === 'confirmed' || value[0]?.confirmationStatus === 'finalized') break
  }
  console.log(`Devnet balance after: ${await balance()} SOL`)
} catch (error) {
  console.error(`Airdrop refused (${error instanceof Error ? error.message.slice(0, 120) : error}).`)
  console.error(`Public devnet RPCs no longer hand out SOL. Get free devnet SOL at https://faucet.solana.com`)
  console.error(`(network: devnet, address: ${owner}); 0.5 SOL covers ~100,000 reports.`)
  process.exit(1)
}
