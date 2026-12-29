// GET/PATCH/DELETE /api/admin/prayer-requests — bandeja admin (solo sesión).
// GET usa paginación por cursor (máx. 20) y nunca devuelve toda la tabla.
import {
  decodeCursor,
  encodeCursor,
  isAdminRequest,
  methodNotAllowed,
  PRAYER_STATUSES,
  query,
  readJsonBody,
  sendJson,
} from '../_lib.js'

function serialize(row) {
  return {
    id: String(row.id),
    clientRequestId: row.client_request_id,
    name: row.name ?? null,
    requestText: row.request_text,
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
  }
}

async function handleGet(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const statusParam = url.searchParams.get('status') ?? 'all'
  if (!['all', ...PRAYER_STATUSES].includes(statusParam)) {
    return sendJson(res, 400, { ok: false, error: 'Filtro no válido.' })
  }
  const limitRaw = Number(url.searchParams.get('limit') ?? '20')
  const limit = Number.isFinite(limitRaw)
    ? Math.min(20, Math.max(1, Math.trunc(limitRaw)))
    : 20
  const cursorRaw = url.searchParams.get('cursor')
  let cursor = null
  if (cursorRaw) {
    cursor = decodeCursor(cursorRaw)
    if (!cursor) {
      return sendJson(res, 400, { ok: false, error: 'Cursor no válido.' })
    }
  }

  try {
    const rows = await query(
      `SELECT id, client_request_id, name, request_text, status, created_at
       FROM prayer_requests
       WHERE ($1 = 'all' OR status = $1)
         AND ($2::timestamptz IS NULL OR (created_at, id) < ($2::timestamptz, $3::bigint))
       ORDER BY created_at DESC, id DESC
       LIMIT $4`,
      [statusParam, cursor?.createdAt ?? null, cursor?.id ?? null, limit + 1],
    )
    const hasMore = rows.rows.length > limit
    const page = hasMore ? rows.rows.slice(0, limit) : rows.rows
    const counts = await query(
      `SELECT
         count(*) FILTER (WHERE status = 'pending') AS pending_count,
         count(*) AS total_count
       FROM prayer_requests`,
    )
    return sendJson(res, 200, {
      items: page.map(serialize),
      nextCursor: hasMore ? encodeCursor(page[page.length - 1]) : null,
      pendingCount: Number(counts.rows[0]?.pending_count ?? 0),
      totalCount: Number(counts.rows[0]?.total_count ?? 0),
    })
  } catch (err) {
    if (err && err.code === 'db_not_configured') {
      return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
    }
    console.error('admin prayer list failed', err)
    return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
  }
}

function parseId(value) {
  const id = typeof value === 'string' ? value : String(value ?? '')
  return /^\d+$/.test(id) && Number(id) > 0 ? id : null
}

async function handlePatch(req, res) {
  const body = await readJsonBody(req, res, 4096)
  if (body === null) return
  const id = parseId(body.id)
  const status = typeof body.status === 'string' ? body.status : ''
  if (!id || !PRAYER_STATUSES.includes(status)) {
    return sendJson(res, 400, { ok: false, error: 'Solicitud no válida.' })
  }
  try {
    const updated = await query(
      `UPDATE prayer_requests SET status = $2 WHERE id = $1::bigint
       RETURNING id, client_request_id, name, request_text, status, created_at`,
      [id, status],
    )
    if (updated.rows.length === 0) {
      return sendJson(res, 404, { ok: false, error: 'Pedido no encontrado.' })
    }
    return sendJson(res, 200, { ok: true, item: serialize(updated.rows[0]) })
  } catch (err) {
    if (err && err.code === 'db_not_configured') {
      return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
    }
    console.error('admin prayer patch failed', err)
    return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
  }
}

async function handleDelete(req, res) {
  const url = new URL(req.url, 'http://localhost')
  let id = parseId(url.searchParams.get('id'))
  if (!id) {
    const body = await readJsonBody(req, res, 4096).catch(() => null)
    if (body === null && res.writableEnded) return
    id = parseId(body?.id)
  }
  if (!id) {
    return sendJson(res, 400, { ok: false, error: 'Solicitud no válida.' })
  }
  try {
    const deleted = await query(
      'DELETE FROM prayer_requests WHERE id = $1::bigint RETURNING id',
      [id],
    )
    if (deleted.rows.length === 0) {
      return sendJson(res, 404, { ok: false, error: 'Pedido no encontrado.' })
    }
    return sendJson(res, 200, { ok: true, id })
  } catch (err) {
    if (err && err.code === 'db_not_configured') {
      return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
    }
    console.error('admin prayer delete failed', err)
    return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
  }
}

export default async function handler(req, res) {
  if (!isAdminRequest(req)) {
    return sendJson(res, 401, { authenticated: false, error: 'Sesión no válida.' })
  }
  if (req.method === 'GET') return handleGet(req, res)
  if (req.method === 'PATCH') return handlePatch(req, res)
  if (req.method === 'DELETE') return handleDelete(req, res)
  return methodNotAllowed(req, res, ['GET', 'PATCH', 'DELETE'])
}
