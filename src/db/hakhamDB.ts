import Dexie, { type Table } from 'dexie'
import { generatePlanDays } from '../lib/readingPlans'

export type ReaderTheme = 'light' | 'sepia' | 'charcoal' | 'oled'
export type ReaderFontFamily = 'serif' | 'sans'
export type BookFormat = 'md' | 'pdf'
export type BookCategory = 'bible' | 'book'

/** Un día del plan bíblico. `id` es el día del plan (1-365). */
export interface BiblePlanDay {
  id: number
  dateLabel: string
  passages: string[]
  completed: boolean
  notes: string
}

/** Entrada del índice de capítulos de un libro Markdown (# / ##). */
export interface BookChapter {
  title: string
  level: 1 | 2
  /** Página virtual (1-based) donde aparece el encabezado. */
  page: number
}

/**
 * Libro importado por el usuario.
 * - format 'md':  `content` es el texto Markdown y `totalUnits` son páginas virtuales
 *   (total de palabras / 275). `chapters` es el índice extraído de los encabezados.
 * - format 'pdf': `content` es el Blob del PDF y `totalUnits` son las páginas reales.
 */
export interface BookRecord {
  id?: number
  title: string
  author: string
  format: BookFormat
  content: string | Blob
  totalUnits: number
  currentUnit: number
  /** Índice de capítulos (solo Markdown); ausente en libros importados antes de esta versión. */
  chapters?: BookChapter[]
  /** Posición exacta de scroll dentro de `currentUnit` (0-1), para reanudar donde ibas. */
  scrollRatio?: number
  /** Fecha objetivo en formato ISO (yyyy-mm-dd) o null si no hay meta. */
  targetDate: string | null
  category: BookCategory
  createdAt: number
  /** Cuándo se terminó el libro (timestamp), si ya se leyó hasta el final. */
  completedAt?: number | null
}

export type HighlightColor = 'amber' | 'sage' | 'sky' | 'rose'

/**
 * Resaltado de versículos en una Biblia estructurada.
 * `bookId` es el libro canónico (1 = Génesis … 66 = Apocalipsis), NO el id de la
 * edición: así el resaltado se sigue viendo al comparar/cambiar de traducción.
 * `versionId`/`versionShortName` guardan de qué versión salió el resaltado.
 */
export interface BibleHighlight {
  id?: number
  bookId: number
  bookName: string
  chapter: number
  /** Versículos resaltados, ordenados ascendentemente. */
  verses: number[]
  /** Ej. "Génesis 1:1–3" */
  referenceLabel: string
  /** Snapshot del texto de los versículos al momento de resaltar. */
  text: string
  versionId: string
  versionShortName: string
  /** Color del resaltado, o null si es solo un comentario sin colorear. */
  color: HighlightColor | null
  /** Comentario personal en estos versículos (opcional). */
  note?: string
  createdAt: number
  /** Última edición del comentario/resaltado. */
  updatedAt?: number
}

/** Edición bíblica estructurada importada (JSON tipo YouVersion). */
export interface BibleTextRecord {
  id?: number
  /** Código estable de la versión, ej. "RVR1960". */
  versionId: string
  shortName: string
  name: string
  /** Índice ligero de libros/capítulos (los versículos viven en bibleChapters). */
  booksIndex: Array<{ bookId: number; bookName: string; chapters: number }>
  createdAt: number
}

/** Un capítulo completo de una versión estructurada (versículos por índice+1). */
export interface BibleChapterRecord {
  /** `${textId}:${bookId}:${chapter}` */
  id: string
  textId: number
  bookId: number
  bookName: string
  chapter: number
  verses: string[]
}

/**
 * Cobertura de lectura por capítulo de una Biblia estructurada.
 * `id` = `${textId}:${bookId}:${chapter}`; `versesRead` ordenados.
 */
export interface BibleReadProgressRecord {
  id: string
  textId: number
  bookId: number
  chapter: number
  versesRead: number[]
  updatedAt: number
}

/**
 * Avance diario de un libro personal.
 * `id` = `${bookId}:${YYYY-MM-DD}` (fecha local). `unitsRead` =
 * maxUnit − baseUnit (posición al empezar el día).
 */
export interface BookDailyLogRecord {
  id: string
  bookId: number
  date: string
  baseUnit: number
  maxUnit: number
  unitsRead: number
  /** Días de meta acreditados hoy (1 = meta de hoy cumplida). */
  creditedDays: number
  updatedAt: number
}

/**
 * Comentario/recomendación guardado en el dispositivo esperando envío.
 * `clientRequestId` es la clave de idempotencia en el servidor (UUID):
 * si el envío se reintenta, el servidor no duplica la fila.
 */
export interface FeedbackOutboxRecord {
  id?: number
  clientRequestId: string
  category: string
  message: string
  contact: string | null
  /** Metadatos técnicos anónimos opt-in (app/plataforma/PWA/plan/Biblia). */
  meta: Record<string, string | boolean> | null
  status: 'pending'
  attempts: number
  createdAt: number
  lastAttemptAt?: number | null
}

/**
 * Pedido de oración guardado en el dispositivo esperando envío.
 * `clientRequestId` es la clave de idempotencia en el servidor (UUID).
 * Nunca viaja en el respaldo JSON.
 */
export interface PrayerOutboxRecord {
  id?: number
  clientRequestId: string
  name: string | null
  requestText: string
  status: 'pending'
  attempts: number
  createdAt: number
  lastAttemptAt?: number | null
}

export type RewardEventType = 'bible_day' | 'streak_bonus' | 'note' | 'book_goal' | 'challenge'

/** Evento de puntos idempotente: `eventKey` único evita sumar dos veces. */
export interface RewardEventRecord {
  eventKey: string
  type: RewardEventType
  points: number
  dateKey: string
  createdAt: string
}

/** Avance en un reto quincenal (challengeId 1..26). */
export interface ChallengeProgressRecord {
  challengeId: number
  completedSteps: number
  stepDates: string[]
  completedAt: string | null
}

/** Metadatos del sistema de recompensas (`value` = JSON serializado). */
export interface RewardsMetaRecord {
  key: string
  value: string
}

/** Ajustes de lectura (fila única, id = 1). */
export interface HakhamSettings {
  id: number
  theme: ReaderTheme
  fontSize: number
  lineHeight: number
  fontFamily: ReaderFontFamily
  /** Atenuación cálida, de 0 a 60. */
  warmDimmer: number
  /** Meta anual de libros terminados (opcional: filas antiguas no lo tienen). */
  annualBookGoal?: number
  /** Versión estructurada activa (id en bibleTexts), si el usuario eligió una. */
  activeBibleTextId?: number | null
  /** Biblia MD/PDF activa (id en books, categoría 'bible'), si el usuario eligió una. */
  activeBibleBookId?: number | null
  /** Plan de lectura activo del catálogo (readingPlans); null = inicial/personalizado. */
  activePlanId?: string | null
  /** Último día de apertura de la app (local YYYY-MM-DD). */
  lastActiveDate?: string | null
  /** Último día con lectura bíblica completada (local YYYY-MM-DD). */
  lastBibleReadDate?: string | null
  /** Notificaciones locales del navegador activadas por el usuario. */
  remindersEnabled?: boolean
  /** Día en que se descartó la alerta de inactividad (local YYYY-MM-DD). */
  lastReminderDismissedDate?: string | null
  /** Día en que se envió la última notificación de inactividad. */
  lastNotificationSentDate?: string | null
  /** Zoom del lector PDF (100–250 %). */
  pdfZoom?: number
  /** Recorte automático de márgenes blancos en PDFs escaneados. */
  pdfTrimMargins?: boolean
  /** Día marcado manualmente como no completado (bloqueo anti-rebote del auto-marcado). */
  manualHoldDayId?: number | null
  manualHoldAt?: number | null
  /** Último libro abierto en el lector (para "Continuar lectura" en Hoy). */
  lastOpenedBookId?: number | null
  lastOpenedAt?: number | null
  /** Recorrido de primera vez completado (false solo en instalaciones nuevas). */
  onboardingCompleted?: boolean
  onboardingCompletedAt?: number
  /** Fecha de inicio del plan activo (local YYYY-MM-DD). */
  planStartDate?: string
  /** La migración al plan 2027 ya se aplicó en este dispositivo. */
  plan2027Migrated?: boolean
}

export const DEFAULT_SETTINGS: HakhamSettings = {
  id: 1,
  theme: 'sepia',
  fontSize: 18,
  lineHeight: 1.7,
  fontFamily: 'serif',
  warmDimmer: 15,
  annualBookGoal: 12,
  remindersEnabled: false,
  onboardingCompleted: false,
  planStartDate: '2027-01-01',
}

export class HakhamDB extends Dexie {
  biblePlan!: Table<BiblePlanDay, number>
  books!: Table<BookRecord, number>
  settings!: Table<HakhamSettings, number>
  bibleHighlights!: Table<BibleHighlight, number>
  bibleTexts!: Table<BibleTextRecord, number>
  bibleChapters!: Table<BibleChapterRecord, string>
  bibleReadProgress!: Table<BibleReadProgressRecord, string>
  bookDailyLogs!: Table<BookDailyLogRecord, string>
  feedbackOutbox!: Table<FeedbackOutboxRecord, number>
  prayerOutbox!: Table<PrayerOutboxRecord, number>
  rewardEvents!: Table<RewardEventRecord, string>
  challengeProgress!: Table<ChallengeProgressRecord, number>
  rewardsMeta!: Table<RewardsMetaRecord, string>

  constructor() {
    super('hakham-db')
    // v1: esquema inicial. v2: mismos índices; solo añade campos no indexados
    // (`chapters`, `scrollRatio`) a los libros, sin migración de datos.
    // v3: tablas nuevas (resaltados + Biblias estructuradas); las anteriores
    // quedan intactas, Dexie solo añade las nuevas (sin borrar datos).
    this.version(1).stores({
      biblePlan: 'id, completed',
      books: '++id, category, createdAt',
      settings: 'id',
    })
    this.version(2).stores({
      biblePlan: 'id, completed',
      books: '++id, category, createdAt',
      settings: 'id',
    })
    this.version(3).stores({
      biblePlan: 'id, completed',
      books: '++id, category, createdAt',
      settings: 'id',
      bibleHighlights: '++id, [bookId+chapter], color, createdAt, versionId',
      bibleTexts: '++id, &versionId',
      bibleChapters: 'id, textId, [textId+bookId+chapter], bookId',
    })
    // v4: seguimiento de lectura (auto-completado bíblico + avance diario de
    // libros). Solo añade tablas; los datos de v3 quedan intactos.
    this.version(4).stores({
      biblePlan: 'id, completed',
      books: '++id, category, createdAt',
      settings: 'id',
      bibleHighlights: '++id, [bookId+chapter], color, createdAt, versionId',
      bibleTexts: '++id, &versionId',
      bibleChapters: 'id, textId, [textId+bookId+chapter], bookId',
      bibleReadProgress: 'id, textId, [textId+bookId+chapter], bookId, updatedAt',
      bookDailyLogs: 'id, bookId, date, [bookId+date]',
    })
    // v5: comentarios en versículos (campos no indexados `note`/`updatedAt` en
    // bibleHighlights y `pdfZoom`/`pdfTrimMargins` en settings; color nullable).
    // Mismos índices que v4: solo se añaden campos, sin borrar datos.
    this.version(5).stores({
      biblePlan: 'id, completed',
      books: '++id, category, createdAt',
      settings: 'id',
      bibleHighlights: '++id, [bookId+chapter], color, createdAt, versionId',
      bibleTexts: '++id, &versionId',
      bibleChapters: 'id, textId, [textId+bookId+chapter], bookId',
      bibleReadProgress: 'id, textId, [textId+bookId+chapter], bookId, updatedAt',
      bookDailyLogs: 'id, bookId, date, [bookId+date]',
    })
    // v6: campos nuevos en settings (onboarding, inicio del plan) y notas en
    // resaltados ya existentes; mismos índices, sin borrar datos.
    this.version(6).stores({
      biblePlan: 'id, completed',
      books: '++id, category, createdAt',
      settings: 'id',
      bibleHighlights: '++id, [bookId+chapter], color, createdAt, versionId',
      bibleTexts: '++id, &versionId',
      bibleChapters: 'id, textId, [textId+bookId+chapter], bookId',
      bibleReadProgress: 'id, textId, [textId+bookId+chapter], bookId, updatedAt',
      bookDailyLogs: 'id, bookId, date, [bookId+date]',
    })
    // v7: cola offline de comentarios (feedbackOutbox). Solo añade la tabla;
    // todos los datos de v6 quedan intactos.
    this.version(7).stores({
      biblePlan: 'id, completed',
      books: '++id, category, createdAt',
      settings: 'id',
      bibleHighlights: '++id, [bookId+chapter], color, createdAt, versionId',
      bibleTexts: '++id, &versionId',
      bibleChapters: 'id, textId, [textId+bookId+chapter], bookId',
      bibleReadProgress: 'id, textId, [textId+bookId+chapter], bookId, updatedAt',
      bookDailyLogs: 'id, bookId, date, [bookId+date]',
      feedbackOutbox: '++id, &clientRequestId, status, createdAt',
    })
    // v8: cola offline de pedidos de oración (prayerOutbox). Solo añade la
    // tabla; todos los datos de v7 quedan intactos.
    this.version(8).stores({
      biblePlan: 'id, completed',
      books: '++id, category, createdAt',
      settings: 'id',
      bibleHighlights: '++id, [bookId+chapter], color, createdAt, versionId',
      bibleTexts: '++id, &versionId',
      bibleChapters: 'id, textId, [textId+bookId+chapter], bookId',
      bibleReadProgress: 'id, textId, [textId+bookId+chapter], bookId, updatedAt',
      bookDailyLogs: 'id, bookId, date, [bookId+date]',
      feedbackOutbox: '++id, &clientRequestId, status, createdAt',
      prayerOutbox: '++id, &clientRequestId, status, createdAt',
    })
    // v9: recompensas (puntos idempotentes, retos y metadatos). Solo añade
    // tablas; todos los datos de v8 quedan intactos.
    this.version(9).stores({
      biblePlan: 'id, completed',
      books: '++id, category, createdAt',
      settings: 'id',
      bibleHighlights: '++id, [bookId+chapter], color, createdAt, versionId',
      bibleTexts: '++id, &versionId',
      bibleChapters: 'id, textId, [textId+bookId+chapter], bookId',
      bibleReadProgress: 'id, textId, [textId+bookId+chapter], bookId, updatedAt',
      bookDailyLogs: 'id, bookId, date, [bookId+date]',
      feedbackOutbox: '++id, &clientRequestId, status, createdAt',
      prayerOutbox: '++id, &clientRequestId, status, createdAt',
      rewardEvents: 'eventKey, type, dateKey, createdAt',
      challengeProgress: 'challengeId',
      rewardsMeta: 'key',
    })
  }
}

export const hakhamDB = new HakhamDB()

/**
 * Siembra inicial (idempotente):
 * - crea los ajustes por defecto si no existen;
 * - carga los primeros 30 días del plan cronológico si la tabla está vacía.
 * El plan completo de 365 días se importa desde BibliaView (JSON).
 */
/**
 * Reparación única de datos: versiones importadas antes de la corrección del
 * mapa USFM guardaron Salmos con bookId 67 (deuterocanónico) en vez de 19.
 * Se remapean capítulos, resaltados y progreso de ese libro a 19 sin borrar
 * ningún otro dato. Idempotente.
 */
async function repairPsalmsBookId(): Promise<void> {
  const texts = await hakhamDB.bibleTexts.toArray()
  for (const text of texts) {
    if (text.id === undefined) continue
    const salmosEntry = text.booksIndex.find(
      (b) => b.bookId === 67 && /salmo/i.test(b.bookName),
    )
    if (!salmosEntry) continue
    const textId = text.id
    await hakhamDB.transaction(
      'rw',
      [
        hakhamDB.bibleTexts,
        hakhamDB.bibleChapters,
        hakhamDB.bibleHighlights,
        hakhamDB.bibleReadProgress,
      ],
      async () => {
        const chapters = await hakhamDB.bibleChapters
          .where('textId')
          .equals(textId)
          .filter((c) => c.bookId === 67)
          .toArray()
        for (const chapter of chapters) {
          await hakhamDB.bibleChapters.delete(chapter.id)
          await hakhamDB.bibleChapters.put({
            ...chapter,
            id: `${textId}:19:${chapter.chapter}`,
            bookId: 19,
          })
        }
        const highlights = await hakhamDB.bibleHighlights
          .where('bookId')
          .equals(67)
          .filter((h) => /salmo/i.test(h.bookName))
          .toArray()
        for (const h of highlights) {
          if (h.id !== undefined) {
            await hakhamDB.bibleHighlights.update(h.id, { bookId: 19 })
          }
        }
        const progress = await hakhamDB.bibleReadProgress
          .where('bookId')
          .equals(67)
          .filter((p) => p.textId === textId)
          .toArray()
        for (const p of progress) {
          await hakhamDB.bibleReadProgress.delete(p.id)
          await hakhamDB.bibleReadProgress.put({
            ...p,
            id: `${textId}:19:${p.chapter}`,
            bookId: 19,
          })
        }
        await hakhamDB.bibleTexts.update(textId, {
          booksIndex: text.booksIndex.map((b) =>
            b.bookId === 67 && /salmo/i.test(b.bookName) ? { ...b, bookId: 19 } : b,
          ),
        })
      },
    )
  }
}

/**
 * Migración al plan propio «Año Cronológico 2027 · Hakham» (una sola vez):
 * si el plan activo era el predeterminado (siembra inicial o catálogo
 * 'cronologico-365'), se reemplazan textos/rangos por los del 2027
 * preservando días completados y notas por id. Si el usuario eligió otro plan
 * del catálogo, no se toca. Resaltados, libros y settings se conservan siempre.
 */
async function migrateDefaultPlanTo2027(): Promise<void> {
  const row = await hakhamDB.settings.get(1)
  if (!row || row.plan2027Migrated) return
  const activePlanId = row.activePlanId
  const isDefaultPlan =
    !activePlanId ||
    activePlanId === 'cronologico-365' ||
    activePlanId === 'ano-cronologico-2027'
  if (!isDefaultPlan) {
    await hakhamDB.settings.update(1, { plan2027Migrated: true })
    return
  }
  const existing = await hakhamDB.biblePlan.orderBy('id').toArray()
  const byId = new Map(existing.map((d) => [d.id, d]))
  const fresh = generatePlanDays('ano-cronologico-2027')
  const merged = fresh.map((day) => {
    const prev = byId.get(day.id)
    return prev ? { ...day, completed: prev.completed, notes: prev.notes } : day
  })
  await hakhamDB.transaction('rw', [hakhamDB.biblePlan, hakhamDB.settings], async () => {
    await hakhamDB.biblePlan.clear()
    await hakhamDB.biblePlan.bulkAdd(merged)
    await hakhamDB.settings.put({
      ...row,
      activePlanId: 'ano-cronologico-2027',
      plan2027Migrated: true,
    })
  })
}

/**
 * Usuarios ya existentes (con progreso, libros o Biblias) no deben ver el
 * recorrido de primera vez: se marca completado en la migración. Las
 * instalaciones nuevas nacen con onboardingCompleted=false (DEFAULT_SETTINGS).
 */
async function markExistingUsersOnboarded(): Promise<void> {
  const row = await hakhamDB.settings.get(1)
  // Instalaciones nuevas nacen con false y sin progreso: el recorrido debe mostrarse.
  // Usuarios previos (progreso/libros/Biblias) no deben verlo: se marca completado.
  if (!row || row.onboardingCompleted === true) return
  const plan = await hakhamDB.biblePlan.toArray()
  const hasProgress =
    plan.some((d) => d.completed) ||
    (await hakhamDB.books.count()) > 0 ||
    (await hakhamDB.bibleTexts.count()) > 0 ||
    (await hakhamDB.bibleHighlights.count()) > 0
  if (hasProgress) {
    await hakhamDB.settings.update(1, {
      onboardingCompleted: true,
      onboardingCompletedAt: Date.now(),
    })
  }
}

export async function ensureSeeded(): Promise<void> {
  await repairPsalmsBookId().catch(() => undefined)
  const settingsCount = await hakhamDB.settings.count()
  if (settingsCount === 0) {
    await hakhamDB.settings.put({ ...DEFAULT_SETTINGS })
  }
  const planCount = await hakhamDB.biblePlan.count()
  if (planCount === 0) {
    await hakhamDB.biblePlan.bulkPut(generatePlanDays('ano-cronologico-2027'))
  }
  await migrateDefaultPlanTo2027().catch(() => undefined)
  await markExistingUsersOnboarded().catch(() => undefined)
}

/** Actualiza los ajustes de lectura creando la fila si faltara. */
export async function updateSettings(patch: Partial<HakhamSettings>): Promise<void> {
  const current = (await hakhamDB.settings.get(1)) ?? DEFAULT_SETTINGS
  await hakhamDB.settings.put({ ...current, ...patch, id: 1 })
}
