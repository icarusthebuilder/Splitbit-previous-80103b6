import { addressParam, CACHE_PUBLIC } from '../../../../lib/api/params.ts'
import { tokenBreakdown } from '../../../../lib/api/tokens.ts'
import { api, param } from '../../../../lib/http.ts'

export default api((event, deps) => tokenBreakdown(deps, addressParam(param(event, 'mint'), 'token address')), { cache: CACHE_PUBLIC })
