/**
 * Read-only health check of the local collector. Prints no secrets.
 *   npm run health -w @splitbit/app
 */
import { CoinGeckoClient, memoSignerAddress } from '@splitbit/core'
import { createClient } from '@libsql/client'
import { loadEnv } from '../server/lib/env.ts'
import { solanaRpcUrl } from '../server/lib/jobs/report.ts'

const cfg = loadEnv()
const client = createClient({ url: cfg.DATABASE_URL })
const q = async (sql: string) => (await client.execute(sql)).rows
const now = new Date()
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString()

console.log(`Splitbit collector health · ${now.toISOString()}\n`)

const [totals] = await q(`select count(*) launches, sum(sampled) sampled, (select count(*) from early_trades) trades, (select count(*) from measurements where horizon='24h') measured, (select count(*) from reports) reports from launches`)
console.log('Totals         ', JSON.stringify(totals))

const hours = await q(`select substr(discovered_at,1,13) h, count(*) seen, sum(sampled) sampled from launches where discovered_at >= '${ago(24)}' group by 1 order by 1`)
// Hours since collection started (or the last 24h) with no launch recorded at all.
const [first] = await q(`select min(discovered_at) t from launches`)
const startMs = Math.max(Date.parse(String(first?.t ?? now.toISOString())), now.getTime() - 24 * 3_600_000)
const expected = Math.max(0, Math.floor((now.getTime() - startMs) / 3_600_000))
const gaps = Math.max(0, expected - hours.length + 1)
console.log(`Last 24h       ${hours.reduce((a, r) => a + Number(r.seen), 0)} launches seen, ${hours.reduce((a, r) => a + Number(r.sampled ?? 0), 0)} sampled, hours with no data: ${gaps}${gaps > 1 ? '  ⚠ collector was down?' : ''}`)

const stages = await q(`select stage, count(*) n, sum(case when due_at < '${now.toISOString()}' then 1 else 0 end) overdue from launches where sampled=1 group by 1`)
console.log('Pipeline       ', stages.map((s) => `${s.stage}: ${s.n}${Number(s.overdue) ? ` (${s.overdue} overdue)` : ''}`).join(' · '))

const early = await q(`select early_captures c, count(*) n from launches where sampled=1 group by 1 order by 1`)
console.log('Early captures ', early.map((e) => `${e.c}/3: ${e.n}`).join(' · '))

const jobs = await q(`select job, max(started_at) last, sum(case when ok=0 then 1 else 0 end) failed24h from job_runs where started_at >= '${ago(24)}' group by job order by job`)
for (const j of jobs) console.log(`Job ${String(j.job).padEnd(14)} last ${j.last}${Number(j.failed24h) ? `  ⚠ ${j.failed24h} failed in 24h` : ''}`)
const [lastError] = await q(`select job, started_at, error from job_runs where ok=0 order by id desc limit 1`)
if (lastError) console.log(`Last error      ${lastError.job} at ${lastError.started_at}: ${String(lastError.error).slice(0, 160)}`)

const [mark] = await q(`select value from sync_state where name='measurements.at'`).catch(() => [])
console.log(`Sync           ${cfg.SYNC_DATABASE_URL ? `on, copied up to ${mark?.value ?? 'nothing yet'}` : 'off (SYNC_DATABASE_URL not set)'}`)

if (cfg.MEMO_SECRET_KEY) {
  const owner = await memoSignerAddress(cfg.MEMO_SECRET_KEY)
  const res = await fetch(solanaRpcUrl(cfg), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getBalance', params: [owner] }) }).catch(() => null)
  const lamports = (res?.ok ? ((await res.json()) as { result?: { value?: number } }).result?.value : undefined) ?? null
  const sol = lamports === null ? null : lamports / 1e9
  console.log(`Memo wallet    ${owner} · ${cfg.SOLANA_CLUSTER} · ${sol === null ? 'balance unknown' : `${sol} SOL`}${sol !== null && sol < 0.001 ? '  ⚠ fund it to commit reports' : ''}`)
}

if (cfg.COINGECKO_API_KEY) {
  const cg = new CoinGeckoClient({ apiKey: cfg.COINGECKO_API_KEY, plan: cfg.COINGECKO_PLAN })
  const key = (await cg.key()).data as Record<string, unknown>
  const used = Number(key.current_total_monthly_calls ?? 0)
  const limit = Number(key.monthly_call_credit ?? 0)
  console.log(`CoinGecko      ${used.toLocaleString('en-US')} of ${limit.toLocaleString('en-US')} monthly calls used, ${Number(key.current_remaining_monthly_calls ?? limit - used).toLocaleString('en-US')} left`)
}
client.close()
