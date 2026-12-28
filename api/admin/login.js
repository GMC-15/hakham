// POST /api/admin/login — valida el PIN en servidor y emite la cookie de sesión.
import {
  clearLoginFailures,
  clientIp,
  createSessionToken,
  delay,
  loginRateLimited,
  methodNotAllowed,
  readJsonBody,
  recordLoginFailure,
  sendJson,
  sessionCookieHeader,
  sha256Hex,
  timingSafeHexEqual,
} from '../_lib.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(req, res, ['POST'])
  const body = await readJsonBody(req, res, 4096)
  if (body === null) return

  const expectedHash = String(process.env.ADMIN_PIN_HASH ?? '').trim().toLowerCase()
  if (!expectedHash || !process.env.ADMIN_SESSION_SECRET) {
    return sendJson(res, 500, {
      authenticated: false,
      error: 'No se pudo validar el PIN en este momento.',
    })
  }

  const pin = typeof body.pin === 'string' ? body.pin : ''
  if (!pin || pin.length > 64) {
    return sendJson(res, 401, { authenticated: false, error: 'PIN incorrecto.' })
  }

  const ip = clientIp(req)
  if (loginRateLimited(ip)) {
    await delay(800)
    return sendJson(res, 401, { authenticated: false, error: 'PIN incorrecto.' })
  }

  const candidate = sha256Hex(pin)
  const ok = timingSafeHexEqual(candidate, expectedHash)
  if (!ok) {
    recordLoginFailure(ip)
    await delay(600)
    return sendJson(res, 401, { authenticated: false, error: 'PIN incorrecto.' })
  }

  clearLoginFailures(ip)
  const { token, exp } = createSessionToken()
  return sendJson(
    res,
    200,
    { authenticated: true, expiresAt: new Date(exp * 1000).toISOString() },
    { 'Set-Cookie': sessionCookieHeader(req, token) },
  )
}
