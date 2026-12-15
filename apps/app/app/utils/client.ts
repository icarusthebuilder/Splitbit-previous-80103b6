import type { LaunchpadHistory, LaunchpadRow, Methodology, Paged, Report, ReportSummary, StandExample, StandResult, Status, TokenBreakdown } from '@splitbit/shared'

/** Error with the API's stable code, so views can show the right empty state. */
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

/** API base URL. Set VITE_API_BASE to read another server's API (e.g. the live site) from a local web app. */
export const BASE: string = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api/v1'

async function get<T>(path: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { headers: { accept: 'application/json' } })
  } catch {
    throw new ApiFailure(0, 'offline', 'Could not reach the server. Check your connection.')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiFailure(res.status, body.code ?? 'error', body.error ?? 'Something went wrong.')
  return body as T
}

const enc = encodeURIComponent

export const api = {
  status: () => get<Status>('/status'),
  methodology: () => get<Methodology>('/methodology'),
  reports: (limit = 30) => get<Paged<ReportSummary>>(`/reports?limit=${limit}`),
  report: (date?: string) => get<Report>(date ? `/reports/${enc(date)}` : '/reports/latest'),
  launchpads: (window: '7d' | '30d' = '7d') => get<Paged<LaunchpadRow>>(`/launchpads?window=${window}`),
  launchpad: (id: string, days = 30) => get<LaunchpadHistory>(`/launchpads/${enc(id)}?days=${days}`),
  token: (mint: string) => get<TokenBreakdown>(`/tokens/${enc(mint)}/breakdown`),
  stand: (address: string, days = 7) => get<StandResult>(`/wallets/${enc(address)}/stand?days=${days}`),
  standExamples: () => get<Paged<StandExample>>('/wallets/examples'),
}
