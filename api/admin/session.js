// GET /api/admin/session — ¿la cookie actual es una sesión admin válida?
import { isAdminRequest, methodNotAllowed, sendJson } from '../_lib.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(req, res, ['GET'])
  return sendJson(res, 200, { authenticated: isAdminRequest(req) })
}
