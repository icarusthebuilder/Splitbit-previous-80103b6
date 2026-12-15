import type { RoleShare } from '@splitbit/shared'
import { ROLE_ORDER } from './format'

export function profitSplit(roles: RoleShare[]): { ordered: RoleShare[]; gradient: string } {
  const ordered = ROLE_ORDER.flatMap(role => roles.filter(entry => entry.role === role))
  let end = 0
  const stops = ordered.filter(role => role.profitSharePct > 0).map(role => {
    const start = end
    end += role.profitSharePct
    const color = role.role === 'smart_money' ? 'smart' : role.role
    return `var(--color-role-${color}) ${start}% ${end}%`
  })
  const gradient = stops.length ? `conic-gradient(from -90deg, ${stops.join(', ')})` : 'var(--color-rule)'
  return { ordered, gradient }
}
