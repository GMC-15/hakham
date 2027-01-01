import { CANONICAL_BOOKS } from './passageParser'
import { PLAN_MONTHS, planPassagesForDay, type PlanLang } from '../i18n/plan2027'
import { formatDayMonth, activeLang } from '../i18n/format'

/**
 * Capa de presentación del plan: traduce nombres de libros y la etiqueta
 * de fecha al idioma activo SIN alterar id, completed, notes ni passages
 * guardados en Dexie (el progreso y los XP quedan intactos).
 */

const ES_NAME_BY_ID = new Map(CANONICAL_BOOKS.map((b) => [b.bookId, b.name]))

// Nombres de libros en EN/PT/FR/HT extraídos del calendario suministrado
// (ano_biblico_cronologico_2027_multilang.txt), indexados por bookId.
const BOOK_NAMES: Record<Exclude<PlanLang, 'es'>, Record<number, string>> = {
  en: {
    1: 'Genesis', 2: 'Exodus', 3: 'Leviticus', 4: 'Numbers', 5: 'Deuteronomy',
    6: 'Joshua', 7: 'Judges', 8: 'Ruth', 9: '1 Samuel', 10: '2 Samuel',
    11: '1 Kings', 12: '2 Kings', 13: '1 Chronicles', 14: '2 Chronicles',
    15: 'Ezra', 16: 'Nehemiah', 17: 'Esther', 18: 'Job', 19: 'Psalms',
    20: 'Proverbs', 21: 'Ecclesiastes', 22: 'Song of Solomon', 23: 'Isaiah',
    24: 'Jeremiah', 25: 'Lamentations', 26: 'Ezekiel', 27: 'Daniel',
    28: 'Hosea', 29: 'Joel', 30: 'Amos', 31: 'Obadiah', 32: 'Jonah',
    33: 'Micah', 34: 'Nahum', 35: 'Habakkuk', 36: 'Zephaniah', 37: 'Haggai',
    38: 'Zechariah', 39: 'Malachi', 40: 'Matthew', 41: 'Mark', 42: 'Luke',
    43: 'John', 44: 'Acts', 45: 'Romans', 46: '1 Corinthians',
    47: '2 Corinthians', 48: 'Galatians', 49: 'Ephesians', 50: 'Philippians',
    51: 'Colossians', 52: '1 Thessalonians', 53: '2 Thessalonians',
    54: '1 Timothy', 55: '2 Timothy', 56: 'Titus', 57: 'Philemon',
    58: 'Hebrews', 59: 'James', 60: '1 Peter', 61: '2 Peter', 62: '1 John',
    63: '2 John', 64: '3 John', 65: 'Jude', 66: 'Revelation',
  },
  pt: {
    1: 'Gênesis', 2: 'Êxodo', 3: 'Levítico', 4: 'Números', 5: 'Deuteronômio',
    6: 'Josué', 7: 'Juízes', 8: 'Rute', 9: '1 Samuel', 10: '2 Samuel',
    11: '1 Reis', 12: '2 Reis', 13: '1 Crônicas', 14: '2 Crônicas',
    15: 'Esdras', 16: 'Neemias', 17: 'Ester', 18: 'Jó', 19: 'Salmos',
    20: 'Provérbios', 21: 'Eclesiastes', 22: 'Cânticos', 23: 'Isaías',
    24: 'Jeremias', 25: 'Lamentações', 26: 'Ezequiel', 27: 'Daniel',
    28: 'Oseias', 29: 'Joel', 30: 'Amós', 31: 'Obadias', 32: 'Jonas',
    33: 'Miqueias', 34: 'Naum', 35: 'Habacuque', 36: 'Sofonias', 37: 'Ageu',
    38: 'Zacarias', 39: 'Malaquias', 40: 'Mateus', 41: 'Marcos', 42: 'Lucas',
    43: 'João', 44: 'Atos', 45: 'Romanos', 46: '1 Coríntios',
    47: '2 Coríntios', 48: 'Gálatas', 49: 'Efésios', 50: 'Filipenses',
    51: 'Colossenses', 52: '1 Tessalonicenses', 53: '2 Tessalonicenses',
    54: '1 Timóteo', 55: '2 Timóteo', 56: 'Tito', 57: 'Filemom',
    58: 'Hebreus', 59: 'Tiago', 60: '1 Pedro', 61: '2 Pedro', 62: '1 João',
    63: '2 João', 64: '3 João', 65: 'Judas', 66: 'Apocalipse',
  },
  fr: {
    1: 'Genèse', 2: 'Exode', 3: 'Lévitique', 4: 'Nombres', 5: 'Deutéronome',
    6: 'Josué', 7: 'Juges', 8: 'Ruth', 9: '1 Samuel', 10: '2 Samuel',
    11: '1 Rois', 12: '2 Rois', 13: '1 Chroniques', 14: '2 Chroniques',
    15: 'Esdras', 16: 'Néhémie', 17: 'Esther', 18: 'Job', 19: 'Psaumes',
    20: 'Proverbes', 21: 'Ecclésiaste', 22: 'Cantique des Cantiques', 23: 'Ésaïe',
    24: 'Jérémie', 25: 'Lamentations', 26: 'Ézéchiel', 27: 'Daniel',
    28: 'Osée', 29: 'Joël', 30: 'Amos', 31: 'Abdias', 32: 'Jonas',
    33: 'Michée', 34: 'Nahum', 35: 'Habakuk', 36: 'Sophonie', 37: 'Aggée',
    38: 'Zacharie', 39: 'Malachie', 40: 'Matthieu', 41: 'Marc', 42: 'Luc',
    43: 'Jean', 44: 'Actes', 45: 'Romains', 46: '1 Corinthiens',
    47: '2 Corinthiens', 48: 'Galates', 49: 'Éphésiens', 50: 'Philippiens',
    51: 'Colossiens', 52: '1 Thessaloniciens', 53: '2 Thessaloniciens',
    54: '1 Timothée', 55: '2 Timothée', 56: 'Tite', 57: 'Philémon',
    58: 'Hébreux', 59: 'Jacques', 60: '1 Pierre', 61: '2 Pierre', 62: '1 Jean',
    63: '2 Jean', 64: '3 Jean', 65: 'Jude', 66: 'Apocalypse',
  },
  ht: {
    1: 'Jenèz', 2: 'Egzòd', 3: 'Levitik', 4: 'Nonb', 5: 'Detewonòm',
    6: 'Jozye', 7: 'Jij', 8: 'Rit', 9: '1 Samyèl', 10: '2 Samyèl',
    11: '1 Wa', 12: '2 Wa', 13: '1 Kwonik', 14: '2 Kwonik',
    15: 'Esdras', 16: 'Neyemi', 17: 'Estè', 18: 'Jòb', 19: 'Sòm',
    20: 'Pwovèb', 21: 'Eklezyas', 22: 'Kantik', 23: 'Ezayi',
    24: 'Jeremi', 25: 'Lamantasyon', 26: 'Ezekyèl', 27: 'Danyèl',
    28: 'Oze', 29: 'Jowèl', 30: 'Amòs', 31: 'Abdiyas', 32: 'Jonas',
    33: 'Miche', 34: 'Nawoum', 35: 'Abakouk', 36: 'Sofoni', 37: 'Aje',
    38: 'Zakari', 39: 'Malachi', 40: 'Matye', 41: 'Mak', 42: 'Lik',
    43: 'Jan', 44: 'Travay', 45: 'Women', 46: '1 Korentyen',
    47: '2 Korentyen', 48: 'Galat', 49: 'Efezyen', 50: 'Filipyen',
    51: 'Kolosyen', 52: '1 Tesalonisyen', 53: '2 Tesalonisyen',
    54: '1 Timote', 55: '2 Timote', 56: 'Tit', 57: 'Filemon',
    58: 'Ebre', 59: 'Jak', 60: '1 Pyè', 61: '2 Pyè', 62: '1 Jan',
    63: '2 Jan', 64: '3 Jan', 65: 'Jid', 66: 'Revelasyon',
  },
}

export function bookNameForLang(bookId: number, lang: PlanLang): string {
  if (lang === 'es') return ES_NAME_BY_ID.get(bookId) ?? `Libro ${bookId}`
  return BOOK_NAMES[lang][bookId] ?? ES_NAME_BY_ID.get(bookId) ?? `Libro ${bookId}`
}

function currentLang(): PlanLang {
  const lang = activeLang()
  return (['es', 'en', 'pt', 'fr', 'ht'] as PlanLang[]).includes(lang as PlanLang)
    ? (lang as PlanLang)
    : 'es'
}

/** Traduce un pasaje guardado en español ("Génesis 11; Job 1-3") al idioma activo. */
export function localizePassage(passage: string, lang: PlanLang = currentLang()): string {
  if (lang === 'es') return passage
  return passage
    .split(';')
    .map((seg) => {
      const trimmed = seg.trim()
      const match = /^(.+?)\s+(\d.*)$/.exec(trimmed)
      if (!match) return trimmed
      const esName = match[1].trim()
      const book = CANONICAL_BOOKS.find((b) => b.name === esName)
      if (!book) return trimmed
      return `${bookNameForLang(book.bookId, lang)} ${match[2].trim()}`
    })
    .join('; ')
}

export interface LocalizedPlanDay {
  id: number
  dateLabel: string
  passages: string[]
  rawPassages: string[]
}

/** Presentación localizada de un día del plan 2027 (sin tocar Dexie). */
export function localizePlanDay(
  day: { id: number; dateLabel: string; passages: string[] },
  lang: PlanLang = currentLang(),
): LocalizedPlanDay {
  const month = PLAN_MONTHS[lang][Math.min(11, Math.floor((day.id - 1) / 31))]
  void month
  const date = new Date(2027, 0, day.id)
  const localizedPassages =
    lang === 'es'
      ? day.passages
      : planPassagesForDay(day.id, lang, day.passages.join('; '))
  return {
    id: day.id,
    dateLabel: `${formatDayMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`)}`,
    passages: localizedPassages,
    rawPassages: day.passages,
  }
}

export function localizedPassages(
  day: { id: number; dateLabel?: string; passages: string[] },
  lang: PlanLang = currentLang(),
): string[] {
  return localizePlanDay({ ...day, dateLabel: day.dateLabel ?? '' }, lang).passages
}

export function monthForDay(dayId: number, lang: PlanLang = currentLang()) {
  const index = Math.min(11, Math.floor((Math.max(1, dayId) - 1) / 31))
  return PLAN_MONTHS[lang][index]
}
