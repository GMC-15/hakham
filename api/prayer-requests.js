// POST /api/prayer-requests — pedidos de oración públicos (cola offline).
import {
  isUuid,
  methodNotAllowed,
  query,
  readJsonBody,
  sendJson,
} from './_lib.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(req, res, ['POST'])
  const body = await readJsonBody(req, res, 8192)
  if (body === null) return

  // Honeypot relleno por un bot: descartar en silencio fingiendo éxito.
  if (typeof body.hp === 'string' && body.hp.trim().length > 0) {
    return sendJson(res, 200, { ok: true, id: null })
  }

  const clientRequestId =
    typeof body.clientRequestId === 'string' ? body.clientRequestId.trim() : ''
  const nameRaw = typeof body.name === 'string' ? body.name.trim() : ''
  const requestText =
    typeof body.requestText === 'string' ? body.requestText.trim() : ''

  if (!isUuid(clientRequestId)) {
    return sendJson(res, 400, { ok: false, error: 'Solicitud no válida.' })
  }
  if (nameRaw.length > 80) {
    return sendJson(res, 400, { ok: false, error: 'Nombre demasiado largo.' })
  }
  if (requestText.length < 5 || requestText.length > 1500) {
    return sendJson(res, 400, {
      ok: false,
      error: 'El pedido debe tener entre 5 y 1500 caracteres.',
    })
  }
  const name = nameRaw.length > 0 ? nameRaw : null

  try {
    const inserted = await query(
      `INSERT INTO prayer_requests (client_request_id, name, request_text)
       VALUES ($1, $2, $3)
       ON CONFLICT (client_request_id) DO NOTHING
       RETURNING id`,
      [clientRequestId, name, requestText],
    )
    if (inserted.rows.length > 0) {
      return sendJson(res, 200, { ok: true, id: String(inserted.rows[0].id) })
    }
    const existing = await query(
      'SELECT id FROM prayer_requests WHERE client_request_id = $1',
      [clientRequestId],
    )
    return sendJson(res, 200, {
      ok: true,
      id: existing.rows[0] ? String(existing.rows[0].id) : null,
    })
  } catch (err) {
    if (err && err.code === 'db_not_configured') {
      return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
    }
    console.error('prayer insert failed', err)
    return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
  }
}
