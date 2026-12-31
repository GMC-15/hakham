/**
 * Reunión mensual por Google Meet: estado público cacheado en localStorage
 * para que la tarjeta y el recordatorio sigan funcionando offline.
 */

import i18n from '../i18n'

export const MEETING_REMINDER_MESSAGE =
  'Se acerca nuestro momento más especial de este mes: nuestro espacio de oración por Google Meet. ¡No puedes perdértelo!'

export interface CachedMeeting {
  enabled: boolean
  startsAt: string | null
  /** Solo viene del servidor dentro de la ventana activa. */
  meetUrl: string | null
}

const CACHE_KEY = 'hakham-meeting'
const NOTIFIED_KEY = 'hakham-meeting-notified'
const REMINDER_WINDOW_MS = 48 * 60 * 60 * 1000
const AFTER_WINDOW_MS = 3 * 60 * 60 * 1000
export const MEETING_UPDATED_EVENT = 'hakham-meeting-updated'

export function getCachedMeeting(): CachedMeeting | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedMeeting
    if (typeof parsed?.enabled !== 'boolean') return null
    return {
      enabled: parsed.enabled,
      startsAt: typeof parsed.startsAt === 'string' ? parsed.startsAt : null,
      meetUrl: typeof parsed.meetUrl === 'string' ? parsed.meetUrl : null,
    }
  } catch {
    return null
  }
}

function saveCachedMeeting(meeting: CachedMeeting): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(meeting))
  } catch {
    // Sin almacenamiento: la tarjeta simplemente no persiste offline.
  }
  try {
    window.dispatchEvent(new Event(MEETING_UPDATED_EVENT))
  } catch {
    // Sin window (entorno no navegador): nada que notificar.
  }
}

export interface MeetingWindow {
  enabled: boolean
  startsAt: string | null
  meetUrl: string | null
  reminderActive: boolean
  showMeetingCard: boolean
}

/** Re-evalúa la ventana con la hora local del dispositivo. */
export function computeMeetingWindow(
  meeting: CachedMeeting | null,
  nowMs: number = Date.now(),
): MeetingWindow {
  const base: MeetingWindow = {
    enabled: meeting?.enabled === true,
    startsAt: meeting?.startsAt ?? null,
    meetUrl: meeting?.meetUrl ?? null,
    reminderActive: false,
    showMeetingCard: false,
  }
  if (!base.enabled || !base.startsAt) return base
  const startsMs = Date.parse(base.startsAt)
  if (!Number.isFinite(startsMs)) return base
  base.reminderActive =
    nowMs <= startsMs && startsMs - nowMs <= REMINDER_WINDOW_MS
  base.showMeetingCard =
    nowMs >= startsMs - REMINDER_WINDOW_MS && nowMs <= startsMs + AFTER_WINDOW_MS
  if (!base.showMeetingCard) base.meetUrl = null
  return base
}

interface PublicMeetingResponse {
  enabled?: unknown
  startsAt?: unknown
  meetUrl?: unknown
}

/**
 * Sincroniza GET /api/prayer-meeting y guarda la última programación.
 * Conserva la URL cacheada si el servidor aún no está en ventana.
 */
export async function fetchMeeting(): Promise<MeetingWindow> {
  const cached = getCachedMeeting()
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return computeMeetingWindow(cached)
  }
  try {
    const res = await fetch('/api/prayer-meeting', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return computeMeetingWindow(cached)
    const data = (await res.json()) as PublicMeetingResponse
    const startsAt = typeof data.startsAt === 'string' ? data.startsAt : null
    const sameMeeting = cached?.startsAt === startsAt
    const next: CachedMeeting = {
      enabled: data.enabled === true,
      startsAt,
      meetUrl:
        typeof data.meetUrl === 'string' && data.meetUrl
          ? data.meetUrl
          : sameMeeting
            ? cached?.meetUrl ?? null
            : null,
    }
    saveCachedMeeting(next)
    return computeMeetingWindow(next)
  } catch {
    return computeMeetingWindow(cached)
  }
}

/**
 * Notificación local del navegador (solo si ya hay permiso concedido),
 * una sola vez por reunión. No pide permisos a la fuerza.
 */
export async function maybeNotifyMeeting(): Promise<void> {
  const meeting = computeMeetingWindow(getCachedMeeting())
  if (!meeting.reminderActive || !meeting.startsAt) return
  try {
    if (localStorage.getItem(NOTIFIED_KEY) === meeting.startsAt) return
  } catch {
    // Sin almacenamiento: se notifica igualmente.
  }
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return
  }
  try {
    const registration = await navigator.serviceWorker?.ready
    if (registration) {
      await registration.showNotification('Hakham · Reunión mensual', {
        body: i18n.t('meeting.reminder'),
        icon: '/icons/icon-192.png',
        tag: 'hakham-meeting',
      })
    } else {
      new Notification('Hakham · Reunión mensual', { body: i18n.t('meeting.reminder') })
    }
    try {
      localStorage.setItem(NOTIFIED_KEY, meeting.startsAt)
    } catch {
      // No se pudo registrar el aviso: podría repetirse en la próxima apertura.
    }
  } catch {
    // La notificación es un extra: la campana y el banner siempre avisan.
  }
}
