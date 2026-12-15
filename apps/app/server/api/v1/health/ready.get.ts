import { setResponseStatus } from 'h3'
import { ready } from '../../../lib/api/meta.ts'
import { api } from '../../../lib/http.ts'

export default api(async (event, deps) => {
  const body = await ready(deps)
  if (!body.ok) setResponseStatus(event, 503)
  return body
})
