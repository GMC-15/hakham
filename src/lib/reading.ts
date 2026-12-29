import type { BiblePlanDay, BookChapter, BookRecord } from '../db/hakhamDB'
import { daysBetweenLocalISO, parseLocalISO, todayLocalISO } from './dates.ts'

/** Día del año (1-365/366) para la fecha dada. */
export function dayOfYear(date: Date = new Date()): number {
  const start = new Date(date.getFullYear(), 0, 0)
  const diff = date.getTime() - start.getTime()
  return Math.floor(diff / 86_400_000)
}

/**
 * Entrada del plan que corresponde a "hoy".
 * Con `planStartDate` (YYYY-MM-DD local): el día es la diferencia desde el
 * inicio (antes del inicio → Día 1; sincronizado desde hoy → Día 1 hoy).
 * Sin esa fecha: el día del año actual si está sembrado; si no, el primer
 * pendiente; si todo está completado, el último día.
 */
export function getTodayEntry(
  plan: BiblePlanDay[],
  planStartDate?: string | null,
): BiblePlanDay | undefined {
  if (plan.length === 0) return undefined
  const sorted = [...plan].sort((a, b) => a.id - b.id)
  if (planStartDate) {
    const diff = daysBetweenLocalISO(planStartDate, todayLocalISO())
    if (diff !== null) {
      if (diff < 0) return sorted[0]
      return (
        sorted.find((d) => d.id === diff + 1) ??
        sorted.find((d) => !d.completed) ??
        sorted[sorted.length - 1]
      )
    }
  }
  const todayId = dayOfYear()
  return (
    sorted.find((d) => d.id === todayId) ??
    sorted.find((d) => !d.completed) ??
    sorted[sorted.length - 1]
  )
}

/**
 * Racha actual: días completados consecutivos terminando en el día
 * completado más reciente.
 */
export function computeStreak(plan: BiblePlanDay[]): number {
  const completed = new Set(plan.filter((d) => d.completed).map((d) => d.id))
  if (completed.size === 0) return 0
  let cursor = Math.max(...completed)
  let streak = 0
  while (completed.has(cursor)) {
    streak += 1
    cursor -= 1
  }
  return streak
}

export interface EffectiveStreakOptions {
  /** Fechas (YYYY-MM-DD) protegidas con el Día de gracia. */
  graceDates?: string[]
  lastBibleReadDate?: string | null
  today?: string
}

/**
 * Racha efectiva: si solo faltó ayer y esa fecha está protegida con el Día
 * de gracia, la racha no se corta. Antes del 2027-01-01 nunca se rompe por
 * fechas ni se consume gracia (la racha base por días del plan manda).
 */
export function computeEffectiveStreak(
  plan: BiblePlanDay[],
  opts: EffectiveStreakOptions = {},
): number {
  const base = computeStreak(plan)
  const today = opts.today ?? todayLocalISO()
  if (today < '2027-01-01') return base
  if (!opts.lastBibleReadDate) return base
  const gap = daysBetweenLocalISO(opts.lastBibleReadDate, today)
  if (gap !== 2) return base
  const yesterday = yesterdayLocalISO(today)
  if (yesterday && (opts.graceDates ?? []).includes(yesterday)) return base + 1
  return base
}

/** Fecha local anterior a `iso` (YYYY-MM-DD), o null si no es válida. */
export function yesterdayLocalISO(iso: string): string | null {
  const date = parseLocalISO(iso)
  if (!date) return null
  date.setDate(date.getDate() - 1)
  return todayLocalISO(date)
}

export interface DailyGoal {
  finished: boolean
  remaining: number
  daysLeft: number | null
  /** Unidades a leer por día para llegar a la meta (null si no hay fecha objetivo). */
  perDay: number | null
}

/** Calcula automáticamente la meta diaria de un libro. */
export function dailyGoal(book: BookRecord, today: Date = new Date()): DailyGoal {
  const remaining = Math.max(0, book.totalUnits - book.currentUnit)
  if (remaining === 0) {
    return { finished: true, remaining: 0, daysLeft: null, perDay: 0 }
  }
  if (!book.targetDate) {
    return { finished: false, remaining, daysLeft: null, perDay: null }
  }
  const target = new Date(`${book.targetDate}T23:59:59`)
  const now = new Date(today)
  now.setHours(23, 59, 59, 0)
  const daysLeft = Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 86_400_000))
  // Si la meta es hoy o ya pasó, toca terminar hoy.
  const perDay = daysLeft <= 0 ? remaining : Math.ceil(remaining / daysLeft)
  return { finished: false, remaining, daysLeft, perDay }
}

/** Palabras por página virtual al importar un Markdown. */
export const VIRTUAL_PAGE_WORDS = 275

/** Fecha límite por defecto al importar un libro: 31 de diciembre del año actual. */
export function defaultTargetDate(date: Date = new Date()): string {
  return `${date.getFullYear()}-12-31`
}

/** Cuenta las palabras (tokens separados por espacios) de un texto. */
export function countWords(text: string): number {
  const matches = text.match(/\S+/g)
  return matches ? matches.length : 0
}

/** Páginas virtuales de un Markdown: total de palabras / 275 (redondeado hacia arriba). */
export function estimateVirtualPages(
  content: string,
  wordsPerPage: number = VIRTUAL_PAGE_WORDS,
): number {
  return Math.max(1, Math.ceil(countWords(content) / Math.max(1, wordsPerPage)))
}

/** Divide `text` en [primeros `count` palabras, resto], cortando en un límite de palabra. */
function splitAtWordCount(text: string, count: number): [string, string] {
  if (count <= 0) return ['', text.trim()]
  const matches = [...text.matchAll(/\S+/g)]
  if (matches.length <= count) return [text.trim(), '']
  const nth = matches[count - 1]
  const end = (nth.index ?? 0) + nth[0].length
  return [text.slice(0, end).trim(), text.slice(end).trim()]
}

/**
 * Bloques del documento (párrafos, listas, encabezados…). Un encabezado `#`/`##`
 * que ocupa su propio párrafo se pega al bloque siguiente para no dejarlo huérfano
 * al final de una página.
 */
function splitMarkdownBlocks(content: string): string[] {
  const raw = content.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
  const blocks: string[] = []
  let pendingHeading: string | null = null

  for (const block of raw) {
    const isLoneHeading = /^#{1,2}\s+/.test(block) && !block.includes('\n')
    if (pendingHeading) {
      blocks.push(`${pendingHeading}\n\n${block}`)
      pendingHeading = null
    } else if (isLoneHeading) {
      pendingHeading = block
    } else {
      blocks.push(block)
    }
  }
  if (pendingHeading) blocks.push(pendingHeading)
  return blocks
}

/**
 * Divide un Markdown en páginas virtuales de ~275 palabras.
 *
 * Cada página se rellena hasta completar las 275 palabras, partiendo el bloque
 * que desborda en un límite de palabra; por eso el número de páginas resultante
 * es exactamente `ceil(totalPalabras / 275)` (ver `estimateVirtualPages`).
 */
export function chunkMarkdown(
  content: string,
  wordsPerPage: number = VIRTUAL_PAGE_WORDS,
): string[] {
  if (!content.trim()) return []
  const target = Math.max(1, wordsPerPage)
  const blocks = splitMarkdownBlocks(content)

  const pages: string[] = []
  let current = ''
  let currentWords = 0
  const pushPage = () => {
    if (current.trim()) pages.push(current.trim())
    current = ''
    currentWords = 0
  }

  for (const block of blocks) {
    let rest = block
    while (rest) {
      const restWords = countWords(rest)
      const space = target - currentWords
      if (restWords <= space) {
        current = current ? `${current}\n\n${rest}` : rest
        currentWords += restWords
        break
      }
      const [head, tail] = splitAtWordCount(rest, Math.max(space, 0))
      if (head) {
        current = current ? `${current}\n\n${head}` : head
        currentWords += countWords(head)
      }
      pushPage()
      rest = tail
    }
  }
  pushPage()
  return pages.length > 0 ? pages : [content]
}

/**
 * Extrae el índice de capítulos (# y ##) de un Markdown, mapeando cada
 * encabezado a la página virtual donde aparece. Ignora los `#` dentro de
 * bloques de código (` ``` `).
 */
export function extractMarkdownHeadings(
  content: string,
  pages?: string[],
): BookChapter[] {
  const targets = pages && pages.length > 0 ? pages : [content]
  const chapters: BookChapter[] = []

  targets.forEach((pageText, pageIndex) => {
    let inFence = false
    for (const line of pageText.split('\n')) {
      if (/^\s*```/.test(line)) {
        inFence = !inFence
        continue
      }
      if (inFence) continue
      const match = line.match(/^(#{1,2})\s+(.+?)\s*#*\s*$/)
      if (match) {
        const title = match[2]
          .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
          .replace(/[*_`]/g, '')
          .trim()
        if (title) {
          chapters.push({
            title,
            level: match[1].length as 1 | 2,
            page: pageIndex + 1,
          })
        }
      }
    }
  })

  return chapters
}

export interface MarkdownBookParts {
  pages: string[]
  chapters: BookChapter[]
  totalWords: number
  totalUnits: number
}

/** Trocea un Markdown en páginas virtuales y construye su índice de capítulos. */
export function buildMarkdownParts(content: string): MarkdownBookParts {
  const pages = chunkMarkdown(content)
  return {
    pages,
    chapters: extractMarkdownHeadings(content, pages),
    totalWords: countWords(content),
    totalUnits: Math.max(1, pages.length),
  }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function formatDateEs(date: Date = new Date()): string {
  return date.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

export function formatTargetDate(iso: string): string {
  const date = new Date(`${iso}T12:00:00`)
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
}
