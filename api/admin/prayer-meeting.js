// GET/PUT /api/admin/prayer-meeting — configuración admin (solo sesión).
import {
  isAdminRequest,
  isValidMeetUrl,
  methodNotAllowed,
  query,
  readJsonBody,
  sendJson,
} from '../_lib.js'

function serialize(row) {
  return {
    enabled: row.enabled === true,
    meetUrl: row.meet_url ?? null,
    startsAt: row.starts_at ? new Date(row.starts_at).toISOString() : null,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  }
}

async function handleGet(req, res) {
  try {
    const result = await query(
      'SELECT enabled, meet_url, starts_at, updated_at FROM monthly_meeting WHERE id = 1',
    )
    const row = result.rows[0] ?? {
      enabled: false,
      meet_url: null,
      starts_at: null,
      updated_at: null,
    }
    return sendJson(res, 200, serialize(row))
  } catch (err) {
    if (err && err.code === 'db_not_configured') {
      return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
    }
    console.error('admin prayer meeting get failed', err)
    return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
  }
}

async function handlePut(req, res) {
  const body = await readJsonBody(req, res, 4096)
  if (body === null) return

  const enabled = body.enabled === true
  const meetUrlRaw = typeof body.meetUrl === 'string' ? body.meetUrl.trim() : ''
  const startsAtRaw = typeof body.startsAt === 'string' ? body.startsAt.trim() : ''
  const startsMs = startsAtRaw ? Date.parse(startsAtRaw) : NaN

  if (enabled) {
    if (!isValidMeetUrl(meetUrlRaw)) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Escribe un enlace HTTPS válido de Google Meet.',
      })
    }
    if (!Number.isFinite(startsMs)) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Escribe una fecha y hora válidas.',
      })
    }
  } else {
    if (meetUrlRaw && !isValidMeetUrl(meetUrlRaw)) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Escribe un enlace HTTPS válido de Google Meet.',
      })
    }
    if (startsAtRaw && !Number.isFinite(startsMs)) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Escribe una fecha y hora válidas.',
      })
    }
  }

  const meetUrl = meetUrlRaw || null
  const startsAt = Number.isFinite(startsMs) && startsAtRaw
    ? new Date(startsMs).toISOString()
    : null

  try {
    const saved = await query(
      `INSERT INTO monthly_meeting (id, enabled, meet_url, starts_at, updated_at)
       VALUES (1, $1, $2, $3::timestamptz, now())
       ON CONFLICT (id) DO UPDATE
         SET enabled = EXCLUDED.enabled,
             meet_url = EXCLUDED.meet_url,
             starts_at = EXCLUDED.starts_at,
             updated_at = now()
       RETURNING enabled, meet_url, starts_at, updated_at`,
      [enabled, meetUrl, startsAt],
    )
    return sendJson(res, 200, { ok: true, meeting: serialize(saved.rows[0]) })
  } catch (err) {
    if (err && err.code === 'db_not_configured') {
      return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
    }
    console.error('admin prayer meeting put failed', err)
    return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
  }
}

export default async function handler(req, res) {
  if (!isAdminRequest(req)) {
    return sendJson(res, 401, { authenticated: false, error: 'Sesión no válida.' })
  }
  if (req.method === 'GET') return handleGet(req, res)
  if (req.method === 'PUT') return handlePut(req, res)
  return methodNotAllowed(req, res, ['GET', 'PUT'])
}
