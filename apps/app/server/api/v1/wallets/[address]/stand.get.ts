import { addressParam, intQuery } from '../../../../lib/api/params.ts'
import { computeStand } from '../../../../lib/api/wallets.ts'
import { api, param, query } from '../../../../lib/http.ts'

/** Where do I stand? Only wallets observed in sampled cohorts can be matched. Rate limited. */
export default api(
  (event, deps) => computeStand(deps, addressParam(param(event, 'address'), 'wallet address'), intQuery(query(event, 'days'), 7, 1, 30)),
  { limit: { bucket: 'stand', perMinute: (deps) => deps.cfg.STAND_PER_MINUTE } },
)
