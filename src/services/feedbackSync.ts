import {
  hakhamDB,
  type FeedbackOutboxRecord,
  type PrayerOutboxRecord,
} from '../db/hakhamDB'

export const FEEDBACK_SENT_MESSAGE = 'Su comentario ha sido enviado correctamente.'
export const PRAYER_SENT_MESSAGE = 'Gracias por permitirnos orar por ti.'
export const PRAYER_OFFLINE_MESSAGE =
  'Sin conexión. Tu pedido se enviará automáticamente cuando recuperes internet.'
export const FEEDBACK_OFFLINE_MESSAGE =
  'Sin conexión en este momento. Guardamos tu comentario y se enviará automáticamente cuando recuperes internet.'

export const FEEDBACK_CATEGORIES = [
  'Mejora o idea',
  'Reportar un error',
  'Planes o Biblias',
  'Otro',
] as const
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]

export interface FeedbackDraft {
  category: string
  message: string
  contact: string | null
  meta: Record<string, string | boolean> | null
}

/** UUID v4 con crypto.randomUUID() y fallback seguro (getRandomValues). */
export function createClientRequestId(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  const bytes = new Uint8Array(16)
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * Metadatos técnicos anónimos (solo si el usuario acepta): versión de la app,
 * plataforma, PWA instalada sí/no, plan activo y Biblia activa. Nunca libros,
 * notas ni resaltados personales.
 */
export async function collectFeedbackMeta(): Promise<Record<string, string | boolean>> {
  const meta: Record<string, string | boolean> = {}
  meta.appVersion = '1.0'
  const ua = navigator.userAgent ?? ''
  meta.platform = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Macintosh|Mac OS/i.test(ua)
          ? 'macOS'
          : 'Web'
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  meta.standalone = standalone
  try {
    const settings = await hakhamDB.settings.get(1)
    if (settings?.activePlanId) meta.planId = settings.activePlanId
    if (settings?.activeBibleTextId) {
      const text = await hakhamDB.bibleTexts.get(settings.activeBibleTextId)
      if (text?.shortName) meta.bibleVersion = text.shortName
    }
  } catch {
    // Sin lectura local: se envían solo los metadatos del navegador.
  }
  return meta
}

/** Guarda PRIMERO el comentario en la cola offline y devuelve su registro. */
export async function queueFeedback(draft: FeedbackDraft): Promise<FeedbackOutboxRecord> {
  const record: FeedbackOutboxRecord = {
    clientRequestId: createClientRequestId(),
    category: draft.category,
    message: draft.message,
    contact: draft.contact,
    meta: draft.meta,
    status: 'pending',
    attempts: 0,
    createdAt: Date.now(),
    lastAttemptAt: null,
  }
  const id = await hakhamDB.feedbackOutbox.add(record)
  return { ...record, id }
}

export async function getPendingFeedbackCount(): Promise<number> {
  try {
    return await hakhamDB.feedbackOutbox.where('status').equals('pending').count()
  } catch {
    return 0
  }
}

async function postFeedback(record: FeedbackOutboxRecord): Promise<boolean> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const res = await fetch('/api/feedback', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        clientRequestId: record.clientRequestId,
        category: record.category,
        message: record.message,
        contact: record.contact,
        meta: record.meta,
        // Campo honeypot: vacío en el cliente legítimo.
        hp: '',
      }),
    })
    return res.ok
  } finally {
    clearTimeout(timer)
  }
}

interface SyncOptions {
  /** Si se envió algo, avisar una sola vez (toast global). */
  notify?: boolean
  /** Ignorar el enfriamiento por backoff (p. ej. envío inmediato del formulario). */
  force?: boolean
}

export interface SyncResult {
  sent: number
  remaining: number
  failed: boolean
}

let syncRunning = false
let nextAllowedAt = 0
const sentListeners = new Set<() => void>()

export function onFeedbackSent(listener: () => void): () => void {
  sentListeners.add(listener)
  return () => {
    sentListeners.delete(listener)
  }
}

/**
 * Procesa la cola de uno en uno (máx. 5 por ciclo), con candado
 * anti-concurrencia y backoff simple: tras un fallo de red/servidor se
 * enfría 30 s (salvo `force`). Los envíos correctos se eliminan de la cola.
 */
export async function syncFeedbackOutbox(options: SyncOptions = {}): Promise<SyncResult> {
  const remaining0 = await getPendingFeedbackCount().catch(() => 0)
  if (syncRunning) return { sent: 0, remaining: remaining0, failed: false }
  if (!navigator.onLine) return { sent: 0, remaining: remaining0, failed: false }
  if (!options.force && Date.now() < nextAllowedAt) {
    return { sent: 0, remaining: remaining0, failed: false }
  }
  syncRunning = true
  let sent = 0
  let failed = false
  try {
    const pending = await hakhamDB.feedbackOutbox
      .where('status')
      .equals('pending')
      .sortBy('createdAt')
    for (const record of pending.slice(0, 5)) {
      if (!navigator.onLine) break
      if (record.id === undefined) continue
      await hakhamDB.feedbackOutbox.update(record.id, {
        attempts: record.attempts + 1,
        lastAttemptAt: Date.now(),
      })
      let ok = false
      try {
        ok = await postFeedback(record)
      } catch {
        ok = false
      }
      if (ok) {
        await hakhamDB.feedbackOutbox.delete(record.id)
        sent += 1
      } else {
        failed = true
        break
      }
    }
  } finally {
    syncRunning = false
  }
  if (failed) nextAllowedAt = Date.now() + 30000
  else nextAllowedAt = 0
  if (sent > 0 && options.notify !== false) {
    for (const listener of sentListeners) {
      try {
        listener()
      } catch {
        // Un listener roto no debe tumbar la sincronización.
      }
    }
  }
  const remaining = await getPendingFeedbackCount().catch(() => remaining0)
  return { sent, remaining, failed }
}

export interface PrayerDraft {
  name: string | null
  requestText: string
}

/** Guarda PRIMERO el pedido de oración en la cola offline. */
export async function queuePrayer(draft: PrayerDraft): Promise<PrayerOutboxRecord> {
  const record: PrayerOutboxRecord = {
    clientRequestId: createClientRequestId(),
    name: draft.name,
    requestText: draft.requestText,
    status: 'pending',
    attempts: 0,
    createdAt: Date.now(),
    lastAttemptAt: null,
  }
  const id = await hakhamDB.prayerOutbox.add(record)
  return { ...record, id }
}

export async function getPendingPrayerCount(): Promise<number> {
  try {
    return await hakhamDB.prayerOutbox.where('status').equals('pending').count()
  } catch {
    return 0
  }
}

async function postPrayer(record: PrayerOutboxRecord): Promise<boolean> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const res = await fetch('/api/prayer-requests', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        clientRequestId: record.clientRequestId,
        name: record.name,
        requestText: record.requestText,
        hp: '',
      }),
    })
    return res.ok
  } finally {
    clearTimeout(timer)
  }
}

let prayerSyncRunning = false
let prayerNextAllowedAt = 0
const prayerSentListeners = new Set<() => void>()

export function onPrayerSent(listener: () => void): () => void {
  prayerSentListeners.add(listener)
  return () => {
    prayerSentListeners.delete(listener)
  }
}

/** Misma política que la cola de comentarios: 1 en 1, máx. 5/ciclo, backoff. */
export async function syncPrayerOutbox(options: SyncOptions = {}): Promise<SyncResult> {
  const remaining0 = await getPendingPrayerCount().catch(() => 0)
  if (prayerSyncRunning) return { sent: 0, remaining: remaining0, failed: false }
  if (!navigator.onLine) return { sent: 0, remaining: remaining0, failed: false }
  if (!options.force && Date.now() < prayerNextAllowedAt) {
    return { sent: 0, remaining: remaining0, failed: false }
  }
  prayerSyncRunning = true
  let sent = 0
  let failed = false
  try {
    const pending = await hakhamDB.prayerOutbox
      .where('status')
      .equals('pending')
      .sortBy('createdAt')
    for (const record of pending.slice(0, 5)) {
      if (!navigator.onLine) break
      if (record.id === undefined) continue
      await hakhamDB.prayerOutbox.update(record.id, {
        attempts: record.attempts + 1,
        lastAttemptAt: Date.now(),
      })
      let ok = false
      try {
        ok = await postPrayer(record)
      } catch {
        ok = false
      }
      if (ok) {
        await hakhamDB.prayerOutbox.delete(record.id)
        sent += 1
      } else {
        failed = true
        break
      }
    }
  } finally {
    prayerSyncRunning = false
  }
  if (failed) prayerNextAllowedAt = Date.now() + 30000
  else prayerNextAllowedAt = 0
  if (sent > 0 && options.notify !== false) {
    for (const listener of prayerSentListeners) {
      try {
        listener()
      } catch {
        // Un listener roto no debe tumbar la sincronización.
      }
    }
  }
  const remaining = await getPendingPrayerCount().catch(() => remaining0)
  return { sent, remaining, failed }
}

/**
 * Arranque de la sincronización automática: al iniciar, al recuperar
 * conexión ('online') y al volver a primer plano ('visible').
 * Devuelve la función de limpieza. Idempotente.
 */
let initialized = false
export function initFeedbackSync(): () => void {
  if (initialized) return () => undefined
  initialized = true
  const trigger = () => {
    void syncFeedbackOutbox()
    void syncPrayerOutbox()
  }
  const onVisibility = () => {
    if (document.visibilityState === 'visible' && navigator.onLine) trigger()
  }
  window.addEventListener('online', trigger)
  document.addEventListener('visibilitychange', onVisibility)
  trigger()
  return () => {
    initialized = false
    window.removeEventListener('online', trigger)
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
