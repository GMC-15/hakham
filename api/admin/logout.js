// POST /api/admin/logout — borra la cookie de sesión.
import {
  methodNotAllowed,
  sendJson,
  SESSION_COOKIE,
} from '../_lib.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(req, res, ['POST'])
  const host = String(req.headers.host ?? '')
  const isLocalHost =
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('[::1]')
  const parts = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
  ]
  if (!isLocalHost) parts.push('Secure')
  return sendJson(
    res,
    200,
    { authenticated: false },
    { 'Set-Cookie': parts.join('; ') },
  )
}
