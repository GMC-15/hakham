import { hakhamDB } from '../db/hakhamDB'
import { dayOfYear } from './reading'
import { DAILY_VERSES, type DailyVerseEntry } from '../data/dailyVerses'
import { DAILY_VERSE_FALLBACKS } from '../data/dailyVersesMultilang'
import { bookNameForLang } from './planPresentation'
import { activeLang } from '../i18n/format'
import type { PlanLang } from '../i18n/plan2027'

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

/** Referencia localizada en el idioma activo (nombre del libro traducido). */
export function localizedDailyVerseLabel(
  entry: DailyVerseEntry,
  lang: PlanLang = activeLang() as PlanLang,
): string {
  const name = bookNameForLang(entry.bookId, lang)
  return `${name} ${entry.chapter}:${entry.verse}`
}

/** Respaldo offline en el idioma activo (nunca español fuera de `es`). */
export function dailyVerseFallbackText(
  entry: DailyVerseEntry,
  lang: PlanLang = activeLang() as PlanLang,
): string {
  if (lang === 'es') return entry.fallbackText
  const index = DAILY_VERSES.indexOf(entry)
  const byIndex = index >= 0 ? DAILY_VERSE_FALLBACKS[lang][index] : undefined
  return byIndex ?? entry.fallbackByLang?.[lang] ?? entry.fallbackText
}

/**
 * Resuelve el Versículo del día: primero la Biblia activa del idioma
 * seleccionado (IndexedDB); si no está descargada o falta la cita, el
 * respaldo de dominio público en ese idioma (nunca español en otro idioma).
 */
export async function resolveDailyVerse(date: Date = new Date()): Promise<DailyVerseResolved> {
  const entry = dailyVerseEntryForDate(date)
  const lang = activeLang() as PlanLang
  const referenceLabel = localizedDailyVerseLabel(entry, lang)
  try {
    const settings = await hakhamDB.settings.get(1)
    const texts = await hakhamDB.bibleTexts.toArray()
    // Solo Biblias del idioma activo: activa preferida primero, luego el
    // resto instaladas de ese idioma. Nunca otra lengua (sería mezclar).
    const langOf = (versionId: string): string => {
      const v = versionId.toLowerCase()
      if (v.startsWith('hat')) return 'ht'
      if (v.startsWith('fra') || v === 'fra') return 'fr'
      if (v.startsWith('por') || v === 'por') return 'pt'
      if (
        v.startsWith('eng') || v.startsWith('en') ||
        v === 'bsb' || v === 'web' || v === 'asv' || v === 'kjv' || v === 'kjvcp' ||
        v === 'bbe' || v === 'dby' || v === 'dra' || v === 'gnv' || v === 'leb' ||
        v === 'fbv' || v === 'aab'
      ) {
        return 'en'
      }
      return 'es'
    }
    // En español solo Biblias españolas instaladas; si la activa es de otro
    // idioma se ignora y se usa el respaldo RV1909 (nunca inglés en `es`).
    const isSpanishVersion = (versionId: string, shortName: string): boolean => {
      const v = `${versionId} ${shortName}`.toLowerCase()
      return (
        v.includes('rvr') || v.includes('rv1909') || v.includes('reina') ||
        v.includes('lbla') || v.includes('nbla') || v.includes('nvi') ||
        v.includes('ntv') || v.includes('rva') || v.includes('rvc') ||
        v.includes('tla') || v.includes('dhh') || v.includes('spa_') ||
        v.includes('spanish') || v.includes('español') || v.includes('espanol')
      )
    }
    const activeText = settings?.activeBibleTextId
      ? texts.find((t) => t.id === settings.activeBibleTextId)
      : undefined
    const sameLang = texts.filter((t) =>
      lang === 'es'
        ? isSpanishVersion(t.versionId, t.shortName) || langOf(t.versionId) === 'es'
        : langOf(t.versionId) === lang,
    )
    // Preferida del idioma activo (hakham_bible_by_lang_v1) manda primero.
    let preferredText: (typeof texts)[number] | undefined
    try {
      const map = JSON.parse(localStorage.getItem('hakham_bible_by_lang_v1') ?? '{}') as Record<string, unknown>
      const pref = typeof map[lang] === 'string' ? (map[lang] as string) : undefined
      if (pref) {
        preferredText = sameLang.find(
          (t) =>
            t.versionId === pref ||
            t.versionId.toLowerCase() === pref.toLowerCase() ||
            t.shortName.toLowerCase() === pref.toLowerCase(),
        )
      }
    } catch {
      preferredText = undefined
    }
    const ordered = [
      ...(preferredText ? [preferredText] : []),
      ...(activeText &&
      langOf(activeText.versionId) === lang &&
      activeText.id !== preferredText?.id
        ? [activeText]
        : []),
      ...sameLang.filter((t) => t.id !== preferredText?.id && t.id !== activeText?.id),
    ]
    for (const textRecord of ordered) {
      if (textRecord.id === undefined) continue
      const chapter = await hakhamDB.bibleChapters.get(
        `${textRecord.id}:${entry.bookId}:${entry.chapter}`,
      )
      const verseText = chapter?.verses[entry.verse - 1]?.trim()
      if (verseText && !verseText.includes('[object Object]')) {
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
  const fallbackShort =
    lang === 'es' ? 'RV1909' : lang === 'en' ? 'WEB' : lang === 'fr' ? 'LSG' : lang === 'pt' ? 'BSL' : 'PDS'
  return {
    ...entry,
    bookName: bookNameForLang(entry.bookId, lang),
    text: dailyVerseFallbackText(entry, lang),
    referenceLabel,
    versionId: fallbackShort,
    versionShortName: fallbackShort,
    fromInstalled: false,
  }
}
