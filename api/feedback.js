// POST /api/feedback — endpoint público de comentarios (con cola offline).
// Idempotente por client_request_id: reintentos no duplican filas.
import {
  FEEDBACK_CATEGORIES,
  isUuid,
  methodNotAllowed,
  query,
  readJsonBody,
  sendJson,
} from './_lib.js'

const META_KEYS = ['appVersion', 'platform', 'standalone', 'planId', 'bibleVersion']

function sanitizeMeta(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out = {}
  for (const key of META_KEYS) {
    const value = raw[key]
    if (value === undefined || value === null) continue
    if (key === 'standalone') {
      if (typeof value === 'boolean') out[key] = value
    } else if (typeof value === 'string' && value.length <= 80) {
      out[key] = value
    }
  }
  return Object.keys(out).length > 0 ? out : null
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(req, res, ['POST'])
  const body = await readJsonBody(req, res, 16384)
  if (body === null) return

  // Honeypot relleno por un bot: se descarta en silencio fingiendo éxito.
  if (typeof body.hp === 'string' && body.hp.trim().length > 0) {
    return sendJson(res, 200, { ok: true, id: null })
  }

  const clientRequestId = typeof body.clientRequestId === 'string' ? body.clientRequestId.trim() : ''
  const category = typeof body.category === 'string' ? body.category.trim() : ''
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  const contactRaw = typeof body.contact === 'string' ? body.contact.trim() : ''

  if (!isUuid(clientRequestId)) {
    return sendJson(res, 400, { ok: false, error: 'Solicitud no válida.' })
  }
  if (!FEEDBACK_CATEGORIES.includes(category)) {
    return sendJson(res, 400, { ok: false, error: 'Categoría no válida.' })
  }
  if (message.length < 10 || message.length > 1500) {
    return sendJson(res, 400, {
      ok: false,
      error: 'El mensaje debe tener entre 10 y 1500 caracteres.',
    })
  }
  if (contactRaw.length > 120) {
    return sendJson(res, 400, { ok: false, error: 'Contacto demasiado largo.' })
  }
  const contact = contactRaw.length > 0 ? contactRaw : null
  const meta = sanitizeMeta(body.meta)

  try {
    const inserted = await query(
      `INSERT INTO feedback_messages (client_request_id, category, message, contact, meta_json)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (client_request_id) DO NOTHING
       RETURNING id`,
      [
        clientRequestId,
        category,
        message,
        contact,
        meta ? JSON.stringify(meta) : null,
      ],
    )
    if (inserted.rows.length > 0) {
      return sendJson(res, 200, { ok: true, id: String(inserted.rows[0].id) })
    }
    // Ya existía (reintento offline): se devuelve el id original.
    const existing = await query(
      'SELECT id FROM feedback_messages WHERE client_request_id = $1',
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
    console.error('feedback insert failed', err)
    return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
  }
}
