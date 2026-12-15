/**
 * Creates the dedicated Memo wallet and stores its secret key in the repo's .env (gitignored).
 * Prints only the public address, which you fund with ~0.02 SOL. Refuses to overwrite a key.
 *   npm run wallet:new -w @splitbit/app
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { getBase58Decoder } from '@solana/kit'

const envPath = process.env.WALLET_ENV_PATH ?? resolve(import.meta.dirname, '../../../.env')
const env = existsSync(envPath) ? readFileSync(envPath, 'utf8') : ''
if (/^MEMO_SECRET_KEY=.+$/m.test(env)) {
  console.error('MEMO_SECRET_KEY is already set in .env; not overwriting it.')
  process.exit(1)
}
const pair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as unknown as { privateKey: CryptoKey; publicKey: CryptoKey }
const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
const secret = new Uint8Array(64)
secret.set(pkcs8.slice(-32), 0)
secret.set(pub, 32)
const line = `MEMO_SECRET_KEY=${getBase58Decoder().decode(secret)}`
const next = /^MEMO_SECRET_KEY=$/m.test(env) ? env.replace(/^MEMO_SECRET_KEY=$/m, line) : `${env.replace(/\n?$/, '\n')}${line}\n`
writeFileSync(envPath, next)
console.log('Memo wallet created; secret key saved to .env (gitignored, never printed).')
console.log(`Address to fund with ~0.02 SOL: ${getBase58Decoder().decode(pub)}`)
