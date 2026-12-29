import { hakhamDB, updateSettings, DEFAULT_SETTINGS, type HakhamSettings } from '../db/hakhamDB'
import { daysBetweenLocalISO, todayLocalISO } from './dates'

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
  if (todayLocalISO() < '2027-01-01') return false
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
    if (todayLocalISO() < '2027-01-01') return false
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

/** Activa los recordatorios pidiendo permiso (solo al interactuar). Devuelve el mensaje a mostrar. */
export async function enableReminders(): Promise<string> {
  if (typeof Notification === 'undefined') {
    return 'Este navegador no soporta notificaciones locales (en iPhone, instala la PWA desde Compartir, A�adir a pantalla de inicio). El aviso dentro de la app seguir� funcionando.'
  }
  const permission = await Notification.requestPermission().catch(() => 'denied' as NotificationPermission)
  if (permission !== 'granted') {
    await updateSettings({ remindersEnabled: false })
    return 'Permiso denegado: solo ver�s el aviso dentro de la app.'
  }
  await updateSettings({ remindersEnabled: true })
  const fresh = (await hakhamDB.settings.get(1)) ?? { ...DEFAULT_SETTINGS }
  const today = todayLocalISO()
  const sent = await trySendInactivityNotification(
    { ...fresh, remindersEnabled: true },
    {
      daysSinceActive: fresh?.lastActiveDate
        ? daysBetweenLocalISO(fresh.lastActiveDate, today)
        : null,
      daysSinceBibleRead: fresh?.lastBibleReadDate
        ? daysBetweenLocalISO(fresh.lastBibleReadDate, today)
        : null,
    },
  )
  return sent
    ? 'Recordatorios activados. Te enviamos el aviso de hoy.'
    : 'Recordatorios activados. Si pasas 2 d�as sin abrir la app o sin leer, te avisaremos (m�x. 1 vez al d�a).'
}

