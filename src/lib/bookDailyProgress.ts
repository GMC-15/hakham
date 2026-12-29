import { hakhamDB, type BookRecord } from '../db/hakhamDB'
import { dailyGoal } from './reading'
import { todayLocalISO } from './dates'
import { awardBookGoal } from '../services/rewards'

export interface BookAdvanceResult {
  /** Unidades avanzadas hoy (máx. alcanzado hoy − posición al empezar hoy). */
  unitsRead: number
  /** Días de meta acreditados hoy (1 = meta de hoy; 2 = hoy + 1 adelantado…). */
  creditedDays: number
  /** Días acreditados antes de este avance (para detectar el cruce y avisar). */
  prevCredited: number
  /** true solo la primera vez que el libro llega a su final. */
  finishedNow: boolean
  /** Meta diaria vigente al inicio del día (null si el libro no tiene fecha meta). */
  perDay: number | null
}

/**
 * Registra el avance de hoy en un libro y acredita días de meta completos.
 * - `unitsRead` = máximo alcanzado hoy − unidad al empezar hoy (releer atrás
 *   y volver a pasar no infla la cuenta).
 * - Días acreditados = floor(unitsRead / perDay), con tope en los días
 *   restantes hasta la fecha meta: un día extra incompleto nunca se acredita.
 * - Al llegar al final real (`toUnit >= totalUnits`) marca `completedAt`.
 */
export async function recordBookAdvance(input: {
  bookId: number
  totalUnits: number
  targetDate: string | null
  fromUnit: number
  toUnit: number
}): Promise<BookAdvanceResult> {
  const { bookId, totalUnits, targetDate, fromUnit, toUnit } = input
  const date = todayLocalISO()
  const logId = `${bookId}:${date}`
  const existing = await hakhamDB.bookDailyLogs.get(logId)

  const prevCredited = existing?.creditedDays ?? 0
  const baseUnit = existing?.baseUnit ?? fromUnit
  const maxUnit = Math.max(existing?.maxUnit ?? fromUnit, toUnit)
  const unitsRead = Math.max(0, maxUnit - baseUnit)

  // Meta diaria calculada con la foto del inicio del día (no con el avance).
  const snapshotBook: BookRecord = {
    id: bookId,
    title: '',
    author: '',
    format: 'md',
    content: '',
    totalUnits,
    currentUnit: baseUnit,
    targetDate,
    category: 'book',
    createdAt: 0,
  }
  const goal = dailyGoal(snapshotBook)
  const perDay = goal.perDay

  let creditedDays = prevCredited
  if (perDay && perDay > 0 && unitsRead > 0) {
    const earned = Math.floor(unitsRead / perDay)
    const cap = goal.daysLeft === null ? earned : Math.max(1, goal.daysLeft)
    creditedDays = Math.max(prevCredited, Math.min(earned, cap))
  }

  let finishedNow = false
  if (totalUnits > 0 && toUnit >= totalUnits) {
    const bookRow = await hakhamDB.books.get(bookId)
    if (bookRow && !bookRow.completedAt) {
      await hakhamDB.books.update(bookId, { completedAt: Date.now() })
      finishedNow = true
    }
  }

  await hakhamDB.bookDailyLogs.put({
    id: logId,
    bookId,
    date,
    baseUnit,
    maxUnit,
    unitsRead,
    creditedDays,
    updatedAt: Date.now(),
  })

  if (creditedDays >= 1 && prevCredited < 1) {
    await awardBookGoal().catch(() => undefined)
  }

  return { unitsRead, creditedDays, prevCredited, finishedNow, perDay }
}
