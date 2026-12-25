import { updateSettings, type HakhamSettings } from '../db/hakhamDB'
import { todayLocalISO } from './dates'

export const INACTIVITY_MESSAGE =
  '¡Te extrañamos! Hoy puedes ponerte a cuenta con la lectura de la Biblia cronológica. Estás a tiempo, ¡continúa!'

export interface ActivitySnapshot {
  daysSinceActive: number | null
  daysSinceBibleRead: number | null
}

/** ¿Corresponde mostrar la alerta de inactividad (≥2 días sin abrir o sin leer)? */
export function shouldShowInactivityAlert(
  snapshot: ActivitySnapshot,
  settings: Pick<HakhamSettings, 'lastReminderDismissedDate'>,
): boolean {
  if (settings.lastReminderDismissedDate === todayLocalISO()) return false
  const { daysSinceActive, daysSinceBibleRead } = snapshot
  return (daysSinceActive !== null && daysSinceActive >= 2) ||
    (daysSinceBibleRead !== null && daysSinceBibleRead >= 2)
}

/**
 * Intenta emitir la notificación local de inactividad vía Service Worker.
 * Máximo 1 por día. Devuelve true si se mostró. Nunca lanza: si no hay
 * permiso, API o registration, simplemente no envía nada.
 */
export async function trySendInactivityNotification(
  prevSettings: HakhamSettings | undefined,
  snapshot: ActivitySnapshot,
): Promise<boolean> {
  try {
    if (!prevSettings?.remindersEnabled) return false
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return false
    }
    const today = todayLocalISO()
    if (prevSettings.lastNotificationSentDate === today) return false
    const { daysSinceActive, daysSinceBibleRead } = snapshot
    const qualifies =
      (daysSinceActive !== null && daysSinceActive >= 2) ||
      (daysSinceBibleRead !== null && daysSinceBibleRead >= 2)
    if (!qualifies) return false

    const registration = await navigator.serviceWorker?.getRegistration().catch(() => undefined)
    if (!registration?.showNotification) return false

    await registration.showNotification('Hakham', {
      body: INACTIVITY_MESSAGE,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'hakham-inactividad',
    })
    await updateSettings({ lastNotificationSentDate: today })
    return true
  } catch {
    return false
  }
}
