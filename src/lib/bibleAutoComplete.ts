import {
  hakhamDB,
  updateSettings,
  type BiblePlanDay,
} from '../db/hakhamDB'
import { parsePassages } from './passageParser'
import { todayLocalISO } from './dates'
import { awardBibleDay, awardStreakBonus } from '../services/rewards'

/** Ventana tras un desmarcado manual durante la cual no se re-auto-marca ese día. */
export const MANUAL_HOLD_MS = 120_000

/**
 * Guarda los versículos leídos de un capítulo (unión con lo ya registrado).
 * Clave canónica: `${textId}:${bookId}:${chapter}`.
 */
export async function saveChapterProgress(
  textId: number,
  bookId: number,
  chapter: number,
  verseNumbers: number[],
): Promise<number> {
  const id = `${textId}:${bookId}:${chapter}`
  const existing = await hakhamDB.bibleReadProgress.get(id)
  const merged = new Set<number>([...(existing?.versesRead ?? []), ...verseNumbers])
  const versesRead = [...merged].sort((a, b) => a - b)
  await hakhamDB.bibleReadProgress.put({
    id,
    textId,
    bookId,
    chapter,
    versesRead,
    updatedAt: Date.now(),
  })
  return versesRead.length
}

async function dayIsFullyRead(
  day: BiblePlanDay,
  textId: number,
  progressByChapter: Map<string, Set<number>>,
): Promise<boolean> {
  const segments = parsePassages(day.passages)
  if (segments.length === 0) return false

  for (const segment of segments) {
    for (let ch = segment.startChapter; ch <= segment.endChapter; ch++) {
      const chapterRecord = await hakhamDB.bibleChapters.get(
        `${textId}:${segment.bookId}:${ch}`,
      )
      if (!chapterRecord) return false
      const fromVerse = ch === segment.startChapter ? segment.startVerse : 1
      const toVerse =
        ch === segment.endChapter
          ? (segment.endVerse ?? chapterRecord.verses.length)
          : chapterRecord.verses.length
      const readSet = progressByChapter.get(`${segment.bookId}:${ch}`)
      if (!readSet) return false
      for (let v = fromVerse; v <= toVerse; v++) {
        if (!readSet.has(v)) return false
      }
    }
  }
  return true
}

/**
 * Evalúa, en orden cronológico, qué días pendientes quedaron completos con lo
 * leído en esta versión (`textId`) y los marca automáticamente, uno tras otro.
 * Se detiene en el primer día incompleto: un día a medias nunca marca los
 * siguientes. Respeta el bloqueo temporal tras un desmarcado manual.
 * Devuelve los días recién marcados (para el toast).
 */
export async function evaluateBibleAutoComplete(
  textId: number,
): Promise<BiblePlanDay[]> {
  const plan = await hakhamDB.biblePlan.orderBy('id').toArray()
  const firstIncomplete = plan.findIndex((d) => !d.completed)
  if (firstIncomplete === -1) return []

  const progressRows = await hakhamDB.bibleReadProgress
    .where('textId')
    .equals(textId)
    .toArray()
  const progressByChapter = new Map<string, Set<number>>()
  for (const row of progressRows) {
    progressByChapter.set(`${row.bookId}:${row.chapter}`, new Set(row.versesRead))
  }

  const settings = await hakhamDB.settings.get(1)
  const marked: BiblePlanDay[] = []

  for (let i = firstIncomplete; i < plan.length; i++) {
    const day = plan[i]
    if (day.completed) continue
    const fullyRead = await dayIsFullyRead(day, textId, progressByChapter)
    if (!fullyRead) break

    const heldUntil = settings?.manualHoldAt ?? 0
    if (
      settings?.manualHoldDayId === day.id &&
      Date.now() - heldUntil < MANUAL_HOLD_MS
    ) {
      break
    }

    await hakhamDB.biblePlan.update(day.id, { completed: true })
    marked.push({ ...day, completed: true })
  }

  if (marked.length > 0) {
    await updateSettings({ lastBibleReadDate: todayLocalISO() })
    for (const day of marked) {
      await awardBibleDay(day.id).catch(() => undefined)
    }
    await awardStreakBonus().catch(() => undefined)
  }
  return marked
}

/** Marcado/desmarcado manual de un día (TodayView/BibleView): actualiza fechas y bloqueo anti-rebote. */
export async function markDayManual(dayId: number, completed: boolean): Promise<void> {
  await hakhamDB.biblePlan.update(dayId, { completed })
  if (completed) {
    await updateSettings({
      lastBibleReadDate: todayLocalISO(),
      manualHoldDayId: null,
      manualHoldAt: null,
    })
    await awardBibleDay(dayId).catch(() => undefined)
    await awardStreakBonus().catch(() => undefined)
  } else {
    await updateSettings({ manualHoldDayId: dayId, manualHoldAt: Date.now() })
  }
}
