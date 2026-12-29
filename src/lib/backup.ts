import {
  hakhamDB,
  DEFAULT_SETTINGS,
  type BibleHighlight,
  type BiblePlanDay,
  type BookCategory,
  type BookChapter,
  type BookFormat,
  type BookRecord,
  type HakhamSettings,
  type RewardEventRecord,
  type ChallengeProgressRecord,
  type RewardsMetaRecord,
  type HighlightColor,
  type ReaderFontFamily,
  type ReaderTheme,
} from '../db/hakhamDB'
import { clamp } from './reading'
import { parseLocalISO } from './dates'

function validDateOrNull(value: unknown): string | null {
  return typeof value === 'string' && parseLocalISO(value) ? value : null
}
import { HIGHLIGHT_COLOR_LIST, buildReferenceLabel } from './highlights'

export const BACKUP_APP = 'hakham'
export const BACKUP_VERSION = 1
export const DEFAULT_ANNUAL_BOOK_GOAL = 12

/** Libro dentro del respaldo. En PDF, `content` es null (el Blob no viaja). */
export interface BookBackup {
  title: string
  author: string
  format: BookFormat
  category: BookCategory
  totalUnits: number
  currentUnit: number
  scrollRatio: number
  targetDate: string | null
  chapters: BookChapter[]
  createdAt: number
  /** Texto completo solo para Markdown; null para PDF. */
  content: string | null
}

export interface HakhamBackup {
  app: typeof BACKUP_APP
  version: typeof BACKUP_VERSION
  exportedAt: string
  biblePlan: BiblePlanDay[]
  books: BookBackup[]
  settings: HakhamSettings
  /** Resaltados de versículos. Opcional al importar (compatibilidad con respaldos antiguos). */
  bibleHighlights: BibleHighlight[]
  /** Recompensas XP. Opcionales (respaldos antiguos no las traen). Nunca viajan colas offline. */
  rewardEvents?: RewardEventRecord[]
  challengeProgress?: ChallengeProgressRecord[]
  rewardsMeta?: RewardsMetaRecord[]
}

export interface RestoreSummary {
  planDays: number
  books: number
  pdfBooks: number
  highlights: number
}

function toBookBackup(book: BookRecord): BookBackup {
  const isMd = book.format === 'md' && typeof book.content === 'string'
  return {
    title: book.title,
    author: book.author,
    format: book.format,
    category: book.category,
    totalUnits: book.totalUnits,
    currentUnit: book.currentUnit,
    scrollRatio: clamp(book.scrollRatio ?? 0, 0, 1),
    targetDate: book.targetDate,
    chapters: book.chapters ?? [],
    createdAt: book.createdAt,
    // El texto Markdown sí se incluye (es ligero); el Blob del PDF no.
    content: isMd ? (book.content as string) : null,
  }
}

/** Construye el respaldo completo desde IndexedDB (sin blobs de PDF). */
export async function buildBackup(): Promise<HakhamBackup> {
  const [biblePlan, books, settings, bibleHighlights, rewardEvents, challengeProgress, rewardsMeta] =
    await Promise.all([
      hakhamDB.biblePlan.orderBy('id').toArray(),
      hakhamDB.books.orderBy('createdAt').toArray(),
      hakhamDB.settings.get(1),
      hakhamDB.bibleHighlights.toArray(),
      hakhamDB.rewardEvents.toArray(),
      hakhamDB.challengeProgress.toArray(),
      hakhamDB.rewardsMeta.toArray(),
    ])
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    biblePlan,
    books: books.map(toBookBackup),
    settings: settings ?? { ...DEFAULT_SETTINGS },
    bibleHighlights,
    rewardEvents,
    challengeProgress,
    rewardsMeta,
  }
}

/** Genera el JSON del respaldo y lo descarga como archivo. Devuelve el tamaño en bytes. */
export async function downloadBackup(): Promise<number> {
  const backup = await buildBackup()
  const json = JSON.stringify(backup)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `hakham-respaldo-${backup.exportedAt.slice(0, 10)}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
  return blob.size
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeDay(raw: unknown): BiblePlanDay | null {
  if (!isRecord(raw)) return null
  const id = Number(raw.id)
  if (!Number.isInteger(id) || id < 1 || id > 365) return null
  const passages = Array.isArray(raw.passages)
    ? raw.passages.map((p) => String(p).trim()).filter(Boolean)
    : typeof raw.passages === 'string' && raw.passages.trim()
      ? [raw.passages.trim()]
      : []
  if (passages.length === 0) return null
  return {
    id,
    dateLabel: typeof raw.dateLabel === 'string' && raw.dateLabel.trim() ? raw.dateLabel : `Día ${id}`,
    passages,
    completed: Boolean(raw.completed),
    notes: typeof raw.notes === 'string' ? raw.notes : '',
  }
}

function normalizeChapter(raw: unknown): BookChapter | null {
  if (!isRecord(raw)) return null
  const title = typeof raw.title === 'string' ? raw.title.trim() : ''
  const page = Number(raw.page)
  if (!title || !Number.isInteger(page) || page < 1) return null
  return { title, level: raw.level === 2 ? 2 : 1, page }
}

function normalizeBook(raw: unknown): BookBackup | null {
  if (!isRecord(raw)) return null
  const title = typeof raw.title === 'string' ? raw.title.trim() : ''
  if (!title) return null
  const format: BookFormat = raw.format === 'pdf' ? 'pdf' : 'md'
  const totalUnits = Math.max(1, Math.round(Number(raw.totalUnits) || 1))
  return {
    title,
    author: typeof raw.author === 'string' && raw.author.trim() ? raw.author : 'Desconocido',
    format,
    category: raw.category === 'bible' ? 'bible' : 'book',
    totalUnits,
    currentUnit: clamp(Math.round(Number(raw.currentUnit) || 1), 1, totalUnits),
    scrollRatio: clamp(Number(raw.scrollRatio) || 0, 0, 1),
    targetDate:
      typeof raw.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.targetDate)
        ? raw.targetDate
        : null,
    chapters: Array.isArray(raw.chapters)
      ? raw.chapters.flatMap((c) => {
          const chapter = normalizeChapter(c)
          return chapter ? [chapter] : []
        })
      : [],
    createdAt: Number(raw.createdAt) || Date.now(),
    content: format === 'md' && typeof raw.content === 'string' ? raw.content : null,
  }
}

function normalizeHighlight(raw: unknown): BibleHighlight | null {
  if (!isRecord(raw)) return null
  const bookId = Number(raw.bookId)
  const chapter = Number(raw.chapter)
  if (!Number.isInteger(bookId) || bookId < 1 || bookId > 66) return null
  if (!Number.isInteger(chapter) || chapter < 1) return null
  const verses = Array.isArray(raw.verses)
    ? [...new Set(raw.verses.map((v) => Number(v)).filter((v) => Number.isInteger(v) && v >= 1))].sort(
        (a, b) => a - b,
      )
    : []
  if (verses.length === 0) return null
  const bookName =
    typeof raw.bookName === 'string' && raw.bookName.trim()
      ? raw.bookName.trim()
      : `Libro ${bookId}`
  const versionId = typeof raw.versionId === 'string' ? raw.versionId : ''
  return {
    bookId,
    bookName,
    chapter,
    verses,
    referenceLabel:
      typeof raw.referenceLabel === 'string' && raw.referenceLabel.trim()
        ? raw.referenceLabel
        : buildReferenceLabel(bookName, chapter, verses),
    text: typeof raw.text === 'string' ? raw.text : '',
    versionId,
    versionShortName:
      typeof raw.versionShortName === 'string' && raw.versionShortName.trim()
        ? raw.versionShortName
        : versionId,
    // color nullable: un resaltado puede ser solo comentario (respaldos viejos traían color siempre).
    color: HIGHLIGHT_COLOR_LIST.includes(raw.color as HighlightColor)
      ? (raw.color as HighlightColor)
      : null,
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note : undefined,
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt:
      Number.isFinite(Number(raw.updatedAt)) && Number(raw.updatedAt) > 0
        ? Number(raw.updatedAt)
        : undefined,
  }
}

const THEMES: ReaderTheme[] = ['light', 'sepia', 'charcoal', 'oled']

function normalizeSettings(raw: unknown): HakhamSettings {
  const base = { ...DEFAULT_SETTINGS }
  if (!isRecord(raw)) return base
  const theme = THEMES.includes(raw.theme as ReaderTheme)
    ? (raw.theme as ReaderTheme)
    : base.theme
  const fontFamily: ReaderFontFamily = raw.fontFamily === 'sans' ? 'sans' : 'serif'
  const fontSize = Number(raw.fontSize)
  const lineHeight = Number(raw.lineHeight)
  const warmDimmer = Number(raw.warmDimmer)
  const annualBookGoal = Number(raw.annualBookGoal)
  return {
    id: 1,
    theme,
    fontFamily,
    fontSize: Number.isFinite(fontSize) ? clamp(Math.round(fontSize), 12, 32) : base.fontSize,
    lineHeight: Number.isFinite(lineHeight)
      ? clamp(lineHeight, 1, 2.4)
      : base.lineHeight,
    warmDimmer: Number.isFinite(warmDimmer)
      ? clamp(Math.round(warmDimmer), 0, 60)
      : base.warmDimmer,
    pdfZoom: Number.isFinite(Number(raw.pdfZoom))
      ? clamp(Math.round(Number(raw.pdfZoom)), 100, 250)
      : 100,
    pdfTrimMargins: raw.pdfTrimMargins === true,
    annualBookGoal: Number.isFinite(annualBookGoal)
      ? clamp(Math.round(annualBookGoal), 1, 99)
      : DEFAULT_ANNUAL_BOOK_GOAL,
    activeBibleTextId:
      Number.isInteger(Number(raw.activeBibleTextId)) && Number(raw.activeBibleTextId) >= 1
        ? Number(raw.activeBibleTextId)
        : null,
    activeBibleBookId:
      Number.isInteger(Number(raw.activeBibleBookId)) && Number(raw.activeBibleBookId) >= 1
        ? Number(raw.activeBibleBookId)
        : null,
    activePlanId:
      typeof raw.activePlanId === 'string' && raw.activePlanId.trim().length <= 60
        ? raw.activePlanId.trim()
        : null,
    onboardingCompleted: raw.onboardingCompleted === true,
    onboardingCompletedAt:
      Number.isFinite(Number(raw.onboardingCompletedAt)) && Number(raw.onboardingCompletedAt) > 0
        ? Number(raw.onboardingCompletedAt)
        : undefined,
    planStartDate: validDateOrNull(raw.planStartDate) ?? undefined,
    lastOpenedBookId:
      Number.isInteger(Number(raw.lastOpenedBookId)) && Number(raw.lastOpenedBookId) >= 1
        ? Number(raw.lastOpenedBookId)
        : null,
    lastOpenedAt:
      Number.isFinite(Number(raw.lastOpenedAt)) && Number(raw.lastOpenedAt) > 0
        ? Number(raw.lastOpenedAt)
        : null,
    lastActiveDate: validDateOrNull(raw.lastActiveDate),
    lastBibleReadDate: validDateOrNull(raw.lastBibleReadDate),
    remindersEnabled: raw.remindersEnabled === true,
    lastReminderDismissedDate: validDateOrNull(raw.lastReminderDismissedDate),
    lastNotificationSentDate: validDateOrNull(raw.lastNotificationSentDate),
    manualHoldDayId:
      Number.isInteger(Number(raw.manualHoldDayId)) && Number(raw.manualHoldDayId) >= 1
        ? Number(raw.manualHoldDayId)
        : null,
    manualHoldAt:
      Number.isFinite(Number(raw.manualHoldAt)) && Number(raw.manualHoldAt) > 0
        ? Number(raw.manualHoldAt)
        : null,
  }
}

function normalizeRewardEvent(raw: unknown): RewardEventRecord | null {
  if (!isRecord(raw)) return null
  const types = ['bible_day', 'streak_bonus', 'note', 'book_goal', 'challenge']
  if (typeof raw.eventKey !== 'string' || !raw.eventKey.trim() || raw.eventKey.length > 120) return null
  if (!types.includes(String(raw.type))) return null
  const points = Number(raw.points)
  if (!Number.isFinite(points) || points < 0) return null
  return {
    eventKey: raw.eventKey,
    type: raw.type as RewardEventRecord['type'],
    points,
    dateKey: typeof raw.dateKey === 'string' && parseLocalISO(raw.dateKey) ? raw.dateKey : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  }
}

function normalizeChallengeProgress(raw: unknown): ChallengeProgressRecord | null {
  if (!isRecord(raw)) return null
  const challengeId = Number(raw.challengeId)
  if (!Number.isInteger(challengeId) || challengeId < 1 || challengeId > 26) return null
  const completedSteps = Math.max(0, Math.min(15, Math.round(Number(raw.completedSteps) || 0)))
  const stepDates = Array.isArray(raw.stepDates)
    ? raw.stepDates.filter((d): d is string => typeof d === 'string' && parseLocalISO(d) !== null)
    : []
  return {
    challengeId,
    completedSteps,
    stepDates,
    completedAt: typeof raw.completedAt === 'string' ? raw.completedAt : null,
  }
}

function normalizeRewardsMeta(raw: unknown): RewardsMetaRecord | null {
  if (!isRecord(raw)) return null
  if (typeof raw.key !== 'string' || !raw.key.trim() || raw.key.length > 80) return null
  if (typeof raw.value !== 'string' || raw.value.length > 20000) return null
  return { key: raw.key, value: raw.value }
}

/** Parsea y valida un archivo de respaldo .json. Lanza Error con mensaje claro si no vale. */
export function parseBackupJson(text: string): HakhamBackup {
  let raw: unknown
  try {
    raw = JSON.parse(text) as unknown
  } catch {
    throw new Error('El archivo no es un JSON válido.')
  }
  if (!isRecord(raw)) {
    throw new Error('El archivo no es un respaldo de Hakham.')
  }
  if (raw.app !== BACKUP_APP || raw.version !== BACKUP_VERSION) {
    throw new Error(
      'Este archivo no es un respaldo de Hakham compatible (app/versión no reconocida).',
    )
  }
  if (!Array.isArray(raw.biblePlan)) {
    throw new Error('Al respaldo le falta el progreso del plan bíblico.')
  }

  const daysById = new Map<number, BiblePlanDay>()
  for (const entry of raw.biblePlan) {
    const day = normalizeDay(entry)
    if (day) daysById.set(day.id, day)
  }
  if (daysById.size === 0) {
    throw new Error('El respaldo no contiene días válidos del plan bíblico.')
  }

  const books: BookBackup[] = Array.isArray(raw.books)
    ? raw.books.flatMap((b) => {
        const book = normalizeBook(b)
        return book ? [book] : []
      })
    : []

  // bibleHighlights es opcional: los respaldos antiguos no lo traen.
  const bibleHighlights: BibleHighlight[] = Array.isArray(raw.bibleHighlights)
    ? raw.bibleHighlights.flatMap((h) => {
        const highlight = normalizeHighlight(h)
        return highlight ? [highlight] : []
      })
    : []

  const rewardEvents: RewardEventRecord[] = Array.isArray(raw.rewardEvents)
    ? raw.rewardEvents.flatMap((e) => {
        const event = normalizeRewardEvent(e)
        return event ? [event] : []
      })
    : []
  const challengeProgress: ChallengeProgressRecord[] = Array.isArray(raw.challengeProgress)
    ? raw.challengeProgress.flatMap((c) => {
        const progress = normalizeChallengeProgress(c)
        return progress ? [progress] : []
      })
    : []
  const rewardsMeta: RewardsMetaRecord[] = Array.isArray(raw.rewardsMeta)
    ? raw.rewardsMeta.flatMap((m) => {
        const meta = normalizeRewardsMeta(m)
        return meta ? [meta] : []
      })
    : []

  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
    biblePlan: [...daysById.values()].sort((a, b) => a.id - b.id),
    books,
    settings: normalizeSettings(raw.settings),
    bibleHighlights,
    rewardEvents,
    challengeProgress,
    rewardsMeta,
  }
}

function toBookRecord(backupBook: BookBackup): BookRecord {
  return {
    title: backupBook.title,
    author: backupBook.author,
    format: backupBook.format,
    category: backupBook.category,
    totalUnits: backupBook.totalUnits,
    currentUnit: backupBook.currentUnit,
    chapters: backupBook.chapters.length > 0 ? backupBook.chapters : undefined,
    scrollRatio: backupBook.scrollRatio,
    targetDate: backupBook.targetDate,
    createdAt: backupBook.createdAt,
    // Markdown viaja con su texto; el PDF vuelve como Blob vacío (hay que
    // reimportar el archivo: su progreso quedó restaurado en la ficha).
    content:
      backupBook.format === 'md'
        ? (backupBook.content ?? '')
        : new Blob([], { type: 'application/pdf' }),
  }
}

/**
 * Restaura el respaldo en IndexedDB: reemplaza plan, libros y ajustes
 * en una sola transacción. Devuelve un resumen para mostrar al usuario.
 */
export async function restoreBackup(backup: HakhamBackup): Promise<RestoreSummary> {
  const records = backup.books.map(toBookRecord)
  const highlightRecords: BibleHighlight[] = (backup.bibleHighlights ?? []).map(
    (highlight) => ({ ...highlight, id: undefined }),
  )
  await hakhamDB.transaction(
    'rw',
    [
      hakhamDB.biblePlan,
      hakhamDB.books,
      hakhamDB.settings,
      hakhamDB.bibleHighlights,
      hakhamDB.rewardEvents,
      hakhamDB.challengeProgress,
      hakhamDB.rewardsMeta,
    ],
    async () => {
      // Reemplazo completo (no fusión): la BD debe quedar como el respaldo.
      // Las colas offline (feedback/prayer) nunca se tocan en el respaldo.
      await hakhamDB.biblePlan.clear()
      await hakhamDB.biblePlan.bulkPut(backup.biblePlan)
      await hakhamDB.books.clear()
      if (records.length > 0) await hakhamDB.books.bulkAdd(records)
      await hakhamDB.settings.put(backup.settings)
      await hakhamDB.bibleHighlights.clear()
      if (highlightRecords.length > 0) {
        await hakhamDB.bibleHighlights.bulkAdd(highlightRecords)
      }
      await hakhamDB.rewardEvents.clear()
      if ((backup.rewardEvents?.length ?? 0) > 0) {
        await hakhamDB.rewardEvents.bulkAdd(backup.rewardEvents ?? [])
      }
      await hakhamDB.challengeProgress.clear()
      if ((backup.challengeProgress?.length ?? 0) > 0) {
        await hakhamDB.challengeProgress.bulkAdd(backup.challengeProgress ?? [])
      }
      await hakhamDB.rewardsMeta.clear()
      if ((backup.rewardsMeta?.length ?? 0) > 0) {
        await hakhamDB.rewardsMeta.bulkAdd(backup.rewardsMeta ?? [])
      }
    },
  )
  return {
    planDays: backup.biblePlan.length,
    books: records.length,
    pdfBooks: backup.books.filter((b) => b.format === 'pdf').length,
    highlights: highlightRecords.length,
  }
}
