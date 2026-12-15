import { z } from 'zod'

/**
 * Process configuration, validated once at boot; a wrong value stops the server with a clear
 * message.
 */

const flag = (fallback: boolean) =>
  z
    .string()
    .optional()
    .transform((value) => {
      if (value === undefined || value.trim() === '') return fallback
      return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase())
    })

const list = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )

const EnvSchema = z.object({
  APP_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  HOST: z.string().default('127.0.0.1'),
  ALLOWED_ORIGINS: list,
  TRUST_PROXY: flag(false),
  DATABASE_URL: z.string().default('file:./data/splitbit.db'),
  DATABASE_AUTH_TOKEN: z.string().optional(),

  COINGECKO_API_KEY: z.string().default(''),
  COINGECKO_PLAN: z.enum(['pro', 'demo']).default('pro'),
  /** This process's share of the plan's per-minute limit (the key may be shared). */
  COINGECKO_RPM: z.coerce.number().int().min(1).max(500).default(300),

  /** Background jobs (data collection). Off by default so a fresh clone never spends credits. */
  JOBS_ENABLED: flag(false),
  COHORT_SAMPLE_SIZE: z.coerce.number().int().min(10).max(1000).default(150),
  MIN_RESERVE_USD: z.coerce.number().min(0).default(5000),
  SNIPER_WINDOW_SEC: z.coerce.number().int().min(5).max(600).default(60),

  STAND_PER_MINUTE: z.coerce.number().int().min(1).max(600).default(20),
  /** Cluster for the Memo commit of each report. devnet is free (faucet SOL); mainnet (the live site) costs ~0.000007 SOL a report incl. a small priority fee. Defaults to devnet so a fresh clone never spends SOL. */
  SOLANA_CLUSTER: z.enum(['devnet', 'mainnet']).default('devnet'),
  /** Solana RPC; defaults to the public endpoint of SOLANA_CLUSTER. */
  SOLANA_RPC_URL: z.string().url().optional(),
  /** Secret key of the dedicated Memo wallet (never a personal wallet). Unset = reports are not committed. */
  MEMO_ENABLED: flag(false),
  MEMO_SECRET_KEY: z.string().optional(),
  /**
   * Online database the published data is copied to (Turso `libsql://…`). The collector keeps its
   * local database; the deployed site reads this one. Unset = no sync.
   */
  SYNC_DATABASE_URL: z.string().optional(),
  SYNC_DATABASE_AUTH_TOKEN: z.string().optional(),
  /** Public URL of the app, used in share text and cards. */
  PUBLIC_URL: z.string().url().default('http://localhost:5173'),
})

export type Env = z.infer<typeof EnvSchema> & { allowedOrigins: string[] }

export class ConfigError extends Error {}

const DEV_ORIGINS = ['http://127.0.0.1:5173', 'http://localhost:5173']

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // `KEY=` in .env means "not set", so empty values fall back to defaults.
  const parsed = EnvSchema.safeParse(Object.fromEntries(Object.entries(source).filter(([, v]) => v !== '')))
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new ConfigError(`Invalid configuration: ${problems}`)
  }
  const cfg = parsed.data
  if (cfg.JOBS_ENABLED && !cfg.COINGECKO_API_KEY) {
    throw new ConfigError('Invalid configuration: JOBS_ENABLED needs COINGECKO_API_KEY')
  }
  if (cfg.MEMO_ENABLED && (!cfg.MEMO_SECRET_KEY || !cfg.JOBS_ENABLED)) {
    throw new ConfigError('Memo requires a dedicated signer and active collector')
  }
  if (cfg.MEMO_ENABLED && cfg.APP_ENV === 'production' &&
    (cfg.SOLANA_CLUSTER !== 'mainnet' || !cfg.PUBLIC_URL.startsWith('https://') ||
      new URL(cfg.PUBLIC_URL).origin !== cfg.PUBLIC_URL)) {
    throw new ConfigError('Production Memo requires mainnet and a canonical HTTPS origin')
  }
  return {
    ...cfg,
    // The API is public and read-only (GET), so a locally run web app may always read it:
    // judges can run the frontend from the README against the live API without a key.
    allowedOrigins: [...new Set([...cfg.ALLOWED_ORIGINS, ...DEV_ORIGINS])],
  }
}
