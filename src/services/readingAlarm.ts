import { todayLocalISO } from '../lib/dates'
import i18n from '../i18n'

export function readingAlarmMessage(): string {
  return i18n.t('alarm.message')
}

export const READING_ALARM_MESSAGE = 'Es hora de leer la Biblia.'
export const READING_ALARM_STORAGE_KEY = 'hakham_reading_alarm_v1'

export interface ReadingAlarmPref {
  enabled: boolean
  hour: number
  minute: number
  /** Días de la semana: 0 = domingo … 6 = sábado (getDay). */
  days: number[]
  lastTriggeredDate: string | null
  lastDismissedDate: string | null
}

export const DEFAULT_READING_ALARM: ReadingAlarmPref = {
  enabled: false,
  hour: 7,
  minute: 0,
  days: [1, 2, 3, 4, 5, 6, 0],
  lastTriggeredDate: null,
  lastDismissedDate: null,
}

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

export function loadReadingAlarm(): ReadingAlarmPref {
  try {
    const raw = localStorage.getItem(READING_ALARM_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_READING_ALARM }
    const parsed = JSON.parse(raw) as Partial<ReadingAlarmPref>
    const hour = Number(parsed.hour)
    const minute = Number(parsed.minute)
    const days = Array.isArray(parsed.days)
      ? [...new Set(parsed.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
      : [...DEFAULT_READING_ALARM.days]
    return {
      enabled: parsed.enabled === true,
      hour: Number.isFinite(hour) ? Math.min(23, Math.max(0, Math.trunc(hour))) : 7,
      minute: Number.isFinite(minute) ? Math.min(59, Math.max(0, Math.trunc(minute))) : 0,
      days: days.length > 0 ? days : [...DEFAULT_READING_ALARM.days],
      lastTriggeredDate:
        typeof parsed.lastTriggeredDate === 'string' ? parsed.lastTriggeredDate : null,
      lastDismissedDate:
        typeof parsed.lastDismissedDate === 'string' ? parsed.lastDismissedDate : null,
    }
  } catch {
    return { ...DEFAULT_READING_ALARM }
  }
}

export function saveReadingAlarm(pref: ReadingAlarmPref): ReadingAlarmPref {
  try {
    localStorage.setItem(READING_ALARM_STORAGE_KEY, JSON.stringify(pref))
  } catch {
    // Sin almacenamiento: la preferencia solo dura en memoria de esta sesión.
  }
  return pref
}

export function markReadingAlarmTriggered(dateKey: string): void {
  const pref = loadReadingAlarm()
  saveReadingAlarm({ ...pref, lastTriggeredDate: dateKey })
}

export function markReadingAlarmDismissed(): void {
  const pref = loadReadingAlarm()
  saveReadingAlarm({ ...pref, lastDismissedDate: todayLocalISO() })
}

/** ¿Toca disparar ahora? (hora exacta, día elegido, no disparada hoy, lectura pendiente) */
export function shouldTriggerReadingAlarm(
  pref: ReadingAlarmPref,
  now: Date,
  todayBibleRead: boolean,
): boolean {
  if (!pref.enabled) return false
  if (todayBibleRead) return false
  if (!pref.days.includes(now.getDay())) return false
  if (now.getHours() !== pref.hour || now.getMinutes() !== pref.minute) return false
  return pref.lastTriggeredDate !== todayLocalISO(now)
}

async function notifyReadingAlarmNow(): Promise<boolean> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return false
  }
  try {
    const registration = await navigator.serviceWorker?.ready
    if (registration) {
      await registration.showNotification('Hakham', {
        body: readingAlarmMessage(),
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: 'hakham-reading-alarm',
      })
    } else {
      new Notification('Hakham', { body: readingAlarmMessage() })
    }
    return true
  } catch {
    return false
  }
}

export type TestAlarmResult = 'notified' | 'denied' | 'unsupported'

/** Dispara la notificación de prueba de inmediato (pidiendo permiso si hace falta). */
export async function triggerTestReadingAlarm(): Promise<TestAlarmResult> {
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission === 'default') {
    const permission = await Notification.requestPermission().catch(() => 'denied' as const)
    if (permission !== 'granted') return 'denied'
  }
  if (Notification.permission !== 'granted') return 'denied'
  const ok = await notifyReadingAlarmNow()
  return ok ? 'notified' : 'unsupported'
}

export interface ReadingAlarmEngineOptions {
  /** true si la lectura bíblica de hoy ya está completada. */
  isTodayBibleRead: () => Promise<boolean>
  /** Aviso dentro de la app cuando no se puede notificar al sistema. */
  onInAppAlert: (message: string) => void
}

/** Revisa la alarma al arrancar, cada 20 s, al volver a primer plano y al recuperar conexión. */
export function startReadingAlarmEngine(options: ReadingAlarmEngineOptions): () => void {
  let stopped = false
  const check = async () => {
    if (stopped) return
    const pref = loadReadingAlarm()
    if (!pref.enabled) return
    const now = new Date()
    // Filtro barato primero (hora/día/ya disparada hoy) antes de leer la BD.
    const cheapKey = todayLocalISO(now)
    if (pref.lastTriggeredDate === cheapKey) return
    if (!pref.days.includes(now.getDay())) return
    if (now.getHours() !== pref.hour || now.getMinutes() !== pref.minute) return
    if (await options.isTodayBibleRead().catch(() => false)) return
    if (stopped) return
    const current = loadReadingAlarm()
    if (current.lastTriggeredDate === cheapKey) return
    saveReadingAlarm({ ...current, lastTriggeredDate: cheapKey })
    const notified = await notifyReadingAlarmNow().catch(() => false)
    if (!notified && !stopped) options.onInAppAlert(readingAlarmMessage())
  }

  void check()
  const timer = window.setInterval(() => void check(), 20000)
  const onVisibility = () => {
    if (document.visibilityState === 'visible') void check()
  }
  const onOnline = () => void check()
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', onOnline)
  return () => {
    stopped = true
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('online', onOnline)
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatIcsLocal(date: Date): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T${pad2(date.getHours())}${pad2(date.getMinutes())}00`
}

/** ICS semanal recurrente según los días elegidos (hora local flotante). */
export function generateReadingAlarmIcs(pref: ReadingAlarmPref, now: Date = new Date()): string | null {
  if (pref.days.length === 0) return null
  const next = new Date(now)
  next.setSeconds(0, 0)
  for (let offset = 0; offset < 8; offset++) {
    const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, pref.hour, pref.minute, 0)
    if (candidate.getTime() >= now.getTime() && pref.days.includes(candidate.getDay())) {
      next.setTime(candidate.getTime())
      break
    }
  }
  const byDay = [1, 2, 3, 4, 5, 6, 0]
    .filter((d) => pref.days.includes(d))
    .map((d) => DAY_CODES[d])
    .join(',')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hakham//Alarma de lectura//ES',
    'BEGIN:VEVENT',
    `UID:hakham-alarma-lectura@hakham.vercel.app`,
    `DTSTART:${formatIcsLocal(next)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
    `SUMMARY:${readingAlarmMessage()}`,
    `DESCRIPTION:${readingAlarmMessage()}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.join('\r\n')
}

/** Genera y descarga el .ics de la alarma. Devuelve false si no hay días. */
export function downloadReadingAlarmIcs(pref: ReadingAlarmPref): boolean {
  const ics = generateReadingAlarmIcs(pref)
  if (!ics) return false
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'hakham-alarma-lectura.ics'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
  return true
}
