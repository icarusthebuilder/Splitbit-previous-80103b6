/**
 * Writes a short text to Solana with the Memo program, signed by a dedicated wallet.
 * Used to make each daily report tamper-evident: the memo holds the report's SHA-256.
 */
export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
export const COMPUTE_BUDGET_PROGRAM = 'ComputeBudget111111111111111111111111111111'
/** A ~100-byte memo uses ~50,500 compute units (measured on mainnet); this leaves headroom. */
export const MEMO_COMPUTE_UNITS = 80_000

/** Accepts a secret key as a JSON byte array (solana-keygen format) or a base58 string. */
export async function parseSecretKey(secret: string): Promise<Uint8Array> {
  const trimmed = secret.trim()
  if (trimmed.startsWith('[')) return new Uint8Array(JSON.parse(trimmed) as number[])
  const { getBase58Encoder } = await import('@solana/kit')
  return new Uint8Array(getBase58Encoder().encode(trimmed))
}

export async function memoSignerAddress(secret: string): Promise<string> {
  const { createKeyPairSignerFromBytes } = await import('@solana/kit')
  return (await createKeyPairSignerFromBytes(await parseSecretKey(secret))).address
}

/** SetComputeUnitLimit + SetComputeUnitPrice, encoded by hand (two tiny fixed layouts). Empty when the price is 0. */
export function computeBudget(units: number, microLamports: number): { programAddress: string; data: Uint8Array }[] {
  if (microLamports <= 0) return []
  const limit = new Uint8Array(5)
  limit[0] = 2
  new DataView(limit.buffer).setUint32(1, units, true)
  const price = new Uint8Array(9)
  price[0] = 3
  new DataView(price.buffer).setBigUint64(1, BigInt(microLamports), true)
  return [
    { programAddress: COMPUTE_BUDGET_PROGRAM, data: limit },
    { programAddress: COMPUTE_BUDGET_PROGRAM, data: price },
  ]
}

type SignatureInfo = { signature: string; err: unknown; memo: string | null }
interface MemoLookupRpc {
  getSignaturesForAddress(address: never, config: { limit: number }): { send(): Promise<readonly SignatureInfo[]> }
}

/**
 * The signature of a successful transaction from `address` that already carries `memo`, or null.
 * Guards against writing the same memo twice when an earlier send confirmed after we stopped waiting.
 */
export async function findMemo(rpc: MemoLookupRpc, address: string, memo: string, limit = 25): Promise<string | null> {
  const recent = await rpc.getSignaturesForAddress(address as never, { limit }).send()
  const hit = recent.find((s) => !s.err && s.memo?.includes(memo))
  return hit ? String(hit.signature) : null
}

export async function commitMemo(opts: { cluster: 'mainnet' | 'devnet'; rpcUrl: string; secretKey: string; memo: string; priorityMicroLamports?: number; timeoutMs?: number }): Promise<string> {
  const kit = await import('@solana/kit')
  const rpc = kit.createSolanaRpc(opts.rpcUrl)
  const genesis = await rpc.getGenesisHash().send()
  const expected = opts.cluster === 'mainnet'
    ? '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
    : 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1'
  if (String(genesis) !== expected) throw new Error('Unexpected Solana network')
  const signer = await kit.createKeyPairSignerFromBytes(await parseSecretKey(opts.secretKey))
  const existing = await findMemo(rpc as unknown as MemoLookupRpc, signer.address, opts.memo)
  if (existing) return existing

  const budget = computeBudget(MEMO_COMPUTE_UNITS, opts.priorityMicroLamports ?? 0).map((i) => ({ programAddress: kit.address(i.programAddress), data: i.data }))
  const { value: blockhash } = await rpc.getLatestBlockhash().send()
  const message = kit.pipe(
    kit.createTransactionMessage({ version: 0 }),
    (m) => kit.setTransactionMessageFeePayerSigner(signer, m),
    (m) => kit.setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) =>
      kit.appendTransactionMessageInstructions(
        [
          ...budget,
          {
            programAddress: kit.address(MEMO_PROGRAM),
            accounts: [{ address: signer.address, role: kit.AccountRole.READONLY_SIGNER }],
            data: new TextEncoder().encode(opts.memo),
          },
        ],
        m,
      ),
  )
  const tx = await kit.signTransactionMessageWithSigners(message)
  const signature = kit.getSignatureFromTransaction(tx)
  const wire = kit.getBase64EncodedWireTransaction(tx)
  const feeMessage = kit.getBase64Decoder().decode(tx.messageBytes) as Parameters<typeof rpc.getFeeForMessage>[0]
  const { value: fee } = await rpc.getFeeForMessage(feeMessage).send()
  const { value: balance } = await rpc.getBalance(signer.address).send()
  if (fee === null || fee > 10_000n || balance < fee) throw new Error('Memo fee check failed')
  const simulation = await rpc.simulateTransaction(wire, {
    encoding: 'base64', sigVerify: true, commitment: 'confirmed',
  }).send()
  if (simulation.value.err) throw new Error('Memo simulation failed')
  await rpc.sendTransaction(wire, { encoding: 'base64', preflightCommitment: 'confirmed' }).send()

  const deadline = Date.now() + (opts.timeoutMs ?? 60_000)
  while (Date.now() < deadline) {
    const { value } = await rpc.getSignatureStatuses([signature]).send()
    const status = value[0]
    if (status?.err) throw new Error(`Memo transaction failed: ${JSON.stringify(status.err)}`)
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return signature
    await new Promise((r) => setTimeout(r, 2_000))
  }
  throw new Error(`Memo transaction not confirmed in time: ${signature}`)
}
