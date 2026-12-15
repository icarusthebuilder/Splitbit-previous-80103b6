import { setResponseHeader } from 'h3'
import { downloadAs, standCard } from '../../../../lib/api/og.ts'
import { addressParam } from '../../../../lib/api/params.ts'
import { api, param } from '../../../../lib/http.ts'

/** Share card of one wallet's result: /og/stand/<wallet>.png. Rate limited like the stand endpoint. `?download=1` saves it as a file. */
export default api(
  async (event, deps) => {
    const address = addressParam(param(event, 'file').replace(/\.png$/, ''), 'wallet address')
    const png = await standCard(deps, address)
    setResponseHeader(event, 'Content-Type', 'image/png')
    downloadAs(event, `splitbit-wallet-${address.slice(0, 4)}.png`)
    return png
  },
  { cache: 'public, max-age=3600', limit: { bucket: 'stand-card', perMinute: (deps) => deps.cfg.STAND_PER_MINUTE } },
)
