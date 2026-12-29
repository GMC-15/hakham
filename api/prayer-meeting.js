// GET /api/prayer-meeting — estado público de la reunión mensual.
// meetUrl solo se entrega dentro de la ventana activa (showMeetingCard).
import { computeMeetingWindow, methodNotAllowed, query, sendJson } from './_lib.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(req, res, ['GET'])
  try {
    const result = await query(
      'SELECT enabled, meet_url, starts_at FROM monthly_meeting WHERE id = 1',
    )
    const row = result.rows[0] ?? { enabled: false, meet_url: null, starts_at: null }
    const win = computeMeetingWindow(row)
    return sendJson(res, 200, {
      enabled: win.enabled,
      startsAt: win.startsAt,
      showMeetingCard: win.showMeetingCard,
      reminderActive: win.reminderActive,
      meetUrl: win.showMeetingCard ? (row.meet_url ?? null) : null,
    })
  } catch (err) {
    if (err && err.code === 'db_not_configured') {
      return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
    }
    console.error('prayer meeting read failed', err)
    return sendJson(res, 503, { ok: false, error: 'Servicio no disponible.' })
  }
}
