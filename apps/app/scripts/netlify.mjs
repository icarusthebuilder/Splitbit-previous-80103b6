import { cp, mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const upstream = new URL(process.env.SPLITBIT_API_ORIGIN)
if (upstream.protocol !== 'https:' || upstream.origin !== process.env.SPLITBIT_API_ORIGIN) {
  throw new Error('Expected the HTTPS origin of the public Splitbit server')
}
const output = fileURLToPath(new URL('../dist/', import.meta.url))
await mkdir(output, { recursive: true })
await cp(new URL('../.output/public/', import.meta.url), output, { recursive: true })
// Serve hashed assets directly. Nitro supplies page HTML with per-report Open Graph tags.
await writeFile(output + '_redirects', [
  `/api/*  ${upstream.origin}/api/:splat  200!`,
  `/*  ${upstream.origin}/:splat  200`,
  '',
].join('\n'))
