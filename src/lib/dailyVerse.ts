import { hakhamDB } from '../db/hakhamDB'
import { dayOfYear } from './reading'
import { DAILY_VERSES, dailyVerseLabel, type DailyVerseEntry } from '../data/dailyVerses'

export interface DailyVerseResolved extends DailyVerseEntry {
  text: string
  referenceLabel: string
  versionId: string
  versionShortName: string
  fromInstalled: boolean
}

/** Referencia determinista por fecha local (misma todo el día, offline). */
export function dailyVerseEntryForDate(date: Date = new Date()): DailyVerseEntry {
  const index = Math.abs(dayOfYear(date) - 1) % DAILY_VERSES.length
  return DAILY_VERSES[index]
}

/**
 * Resuelve el Versículo del día: primero la Biblia activa instalada
 * (IndexedDB); si no está descargada o falta la cita, el respaldo
 * Reina-Valera 1909 (dominio público) incluido en los datos.
 */
export async function resolveDailyVerse(date: Date = new Date()): Promise<DailyVerseResolved> {
  const entry = dailyVerseEntryForDate(date)
  const referenceLabel = dailyVerseLabel(entry)
  try {
    const settings = await hakhamDB.settings.get(1)
    const texts = await hakhamDB.bibleTexts.toArray()
    const ordered = [
      ...(settings?.activeBibleTextId
        ? texts.filter((t) => t.id === settings.activeBibleTextId)
        : []),
      ...texts
        .filter((t) => t.id !== settings?.activeBibleTextId)
        .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)),
    ]
    for (const textRecord of ordered) {
      if (textRecord.id === undefined) continue
      const chapter = await hakhamDB.bibleChapters.get(
        `${textRecord.id}:${entry.bookId}:${entry.chapter}`,
      )
      const verseText = chapter?.verses[entry.verse - 1]?.trim()
      if (verseText) {
        return {
          ...entry,
          text: verseText,
          referenceLabel,
          versionId: textRecord.versionId,
          versionShortName: textRecord.shortName,
          fromInstalled: true,
        }
      }
    }
  } catch {
    // Sin lectura local: se usa el respaldo de dominio público.
  }
  return {
    ...entry,
    text: entry.fallbackText,
    referenceLabel,
    versionId: 'RV1909',
    versionShortName: 'RV1909',
    fromInstalled: false,
  }
}
