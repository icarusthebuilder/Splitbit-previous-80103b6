import type { Role } from '@splitbit/shared'

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

export const formatUsd = (n: number) => (Math.abs(n) >= 100_000 ? `${n < 0 ? '−' : ''}$${compact.format(Math.abs(n))}` : usd.format(n).replace('-', '−'))
export const formatSignedUsd = (n: number) => `${n > 0 ? '+' : ''}${formatUsd(n)}`
export const formatPct = (n: number, digits = 0) => `${n.toFixed(digits)}%`
export const formatDate = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const shortAddr = (a: string) => (a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a)

export const ROLE_ORDER: Role[] = ['developer', 'sniper', 'smart_money', 'retail']
export const ROLE_LABEL = { developer: 'Developers', sniper: 'Snipers', smart_money: 'Smart money', retail: 'Retail' } as const
export const ROLE_SINGULAR = { developer: 'Developer', sniper: 'Sniper', smart_money: 'Smart money', retail: 'Retail' } as const

/** Full class names (Tailwind only sees literal strings). */
export const ROLE_BORDER = {
  developer: 'border-role-developer',
  sniper: 'border-role-sniper',
  smart_money: 'border-role-smart',
  retail: 'border-role-retail',
} as const
export const ROLE_BG = {
  developer: 'bg-role-developer',
  sniper: 'bg-role-sniper',
  smart_money: 'bg-role-smart',
  retail: 'bg-role-retail',
} as const
export const LAUNCHPAD_NAMES: Record<string, string> = {
  'pump-fun': 'pump.fun',
  pumpswap: 'PumpSwap (direct)',
  'raydium-launchlab': 'LaunchLab',
  bonk: 'Bonk',
  moonshot: 'Moonshot',
  'meteora-dbc': 'Meteora DBC',
  bags: 'Bags',
}
export const launchpadName = (id: string) => LAUNCHPAD_NAMES[id] ?? id
