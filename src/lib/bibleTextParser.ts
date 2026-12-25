import type { BibleChapterRecord, BibleTextRecord } from '../db/hakhamDB'

export interface ParsedStructuredBible {
  versionId: string
  shortName: string
  name: string
  booksIndex: BibleTextRecord['booksIndex']
  /** Capítulos sin `id`/`textId` (se asignan al importar). */
  chapters: Array<Omit<BibleChapterRecord, 'id' | 'textId'>>
  totalVerses: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cleanText(lines: unknown): string {
  if (!Array.isArray(lines)) return ''
  return lines
    .map((line) => String(line).replace(/<[^>]+>/g, ' '))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Parsea un JSON de Biblia estructurada tipo YouVersion (el formato de
 * `backend/data/bibles/*_vid_*.json`):
 *
 * {
 *   version_id, local_abbreviation, local_title,
 *   books: [{ book_usfm, name, chapters: [{ chapter_usfm, items: [
 *     { type: 'verse', verse_numbers: [1], lines: ['...'] }, ...
 *   ]}]}]
 * }
 *
 * `bookId` = posición canónica (1 = Génesis … 66 = Apocalipsis), para que los
 * resaltados sigan visibles al cambiar de traducción. Lanza Error en español
 * si el archivo no tiene ese formato.
 */
export function parseStructuredBible(raw: unknown): ParsedStructuredBible {
  if (!isRecord(raw)) {
    throw new Error('El archivo no es un JSON de Biblia estructurada válido.')
  }
  const booksRaw = raw.books
  if (!Array.isArray(booksRaw) || booksRaw.length === 0) {
    throw new Error(
      'Este JSON no tiene la estructura esperada (books[].chapters[].items[]). Se esperaba una Biblia tipo YouVersion.',
    )
  }

  const shortName =
    typeof raw.local_abbreviation === 'string' && raw.local_abbreviation.trim()
      ? raw.local_abbreviation.trim()
      : typeof raw.version_id === 'number' || typeof raw.version_id === 'string'
        ? String(raw.version_id)
        : 'BIBLIA'
  const name =
    typeof raw.local_title === 'string' && raw.local_title.trim()
      ? raw.local_title.trim()
      : shortName

  const booksIndex: BibleTextRecord['booksIndex'] = []
  const chapters: ParsedStructuredBible['chapters'] = []
  let totalVerses = 0

  booksRaw.forEach((bookRaw, bookIndex) => {
    if (!isRecord(bookRaw)) return
    const bookId = bookIndex + 1
    const bookName =
      typeof bookRaw.name === 'string' && bookRaw.name.trim()
        ? bookRaw.name.trim()
        : `Libro ${bookId}`
    const chaptersRaw = Array.isArray(bookRaw.chapters) ? bookRaw.chapters : []
    let chapterCount = 0

    chaptersRaw.forEach((chapterRaw, chapterIndex) => {
      if (!isRecord(chapterRaw)) return
      const items = Array.isArray(chapterRaw.items) ? chapterRaw.items : []
      const byVerse = new Map<number, string>()
      for (const item of items) {
        if (!isRecord(item) || item.type !== 'verse') continue
        const numbers = Array.isArray(item.verse_numbers) ? item.verse_numbers : []
        const text = cleanText(item.lines)
        if (!text) continue
        for (const n of numbers) {
          const verseNumber = Number(n)
          if (Number.isInteger(verseNumber) && verseNumber >= 1) {
            byVerse.set(verseNumber, text)
          }
        }
      }
      if (byVerse.size === 0) return
      const maxVerse = Math.max(...byVerse.keys())
      const verses: string[] = Array.from(
        { length: maxVerse },
        (_, i) => byVerse.get(i + 1) ?? '',
      )
      totalVerses += byVerse.size
      chapterCount += 1
      chapters.push({
        bookId,
        bookName,
        chapter: chapterIndex + 1,
        verses,
      })
    })

    if (chapterCount > 0) {
      booksIndex.push({ bookId, bookName, chapters: chapterCount })
    }
  })

  if (totalVerses === 0) {
    throw new Error(
      'No se encontraron versículos en el archivo (items de tipo «verse»). Revisa que sea una Biblia estructurada tipo YouVersion.',
    )
  }

  return { versionId: shortName, shortName, name, booksIndex, chapters, totalVerses }
}

const USFM_CANONICAL_ORDER = [
  'GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA',
  '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST', 'JOB', 'PSA', 'PRO',
  'ECC', 'SNG', 'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO',
  'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL', 'MAT',
  'MRK', 'LUK', 'JHN', 'ACT', 'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP',
  'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM', 'HEB', 'JAS', '1PE',
  '2PE', '1JN', '2JN', '3JN', 'JUD', 'REV',
]

/**
 * Parsea el formato compacto incluido en la app (`public/bibles/*.json.gz`):
 * `{ v: "RVR1960", n: "Biblia Reina Valera 1960", b: [[nombre, "GEN", [[versículos…], …]], …] }`.
 * El `bookId` sale del código USFM (canónico 1–66); los libros extra
 * (deuterocanónicos de DHH/TLAI) reciben ids 67+ en orden de aparición.
 */
export function parseCompactStructuredBible(raw: unknown): ParsedStructuredBible {
  if (!isRecord(raw) || !Array.isArray(raw.b)) {
    throw new Error('El archivo de Biblia incluida no tiene el formato esperado.')
  }
  const shortName = typeof raw.v === 'string' && raw.v.trim() ? raw.v.trim() : 'BIBLIA'
  const name = typeof raw.n === 'string' && raw.n.trim() ? raw.n.trim() : shortName

  const codeToBookId = new Map<string, number>(
    USFM_CANONICAL_ORDER.map((code, i) => [code, i + 1]),
  )
  let nextExtraBookId = 67
  const booksIndex: BibleTextRecord['booksIndex'] = []
  const chapters: ParsedStructuredBible['chapters'] = []
  let totalVerses = 0

  for (const entry of raw.b) {
    if (!Array.isArray(entry)) continue
    const bookName = String(entry[0] ?? '').trim()
    const code = String(entry[1] ?? '').trim().toUpperCase()
    const chaptersRaw = Array.isArray(entry[2]) ? entry[2] : []
    if (!bookName || chaptersRaw.length === 0) continue

    let bookId = code ? codeToBookId.get(code) : undefined
    if (bookId === undefined) {
      bookId = nextExtraBookId++
      if (code) codeToBookId.set(code, bookId)
    }

    let chapterCount = 0
    chaptersRaw.forEach((versesRaw, chapterIndex) => {
      if (!Array.isArray(versesRaw)) return
      const verses = versesRaw.map((v) => String(v ?? ''))
      const nonEmpty = verses.filter(Boolean).length
      if (nonEmpty === 0) return
      totalVerses += nonEmpty
      chapterCount += 1
      chapters.push({ bookId, bookName, chapter: chapterIndex + 1, verses })
    })
    if (chapterCount > 0) booksIndex.push({ bookId, bookName, chapters: chapterCount })
  }

  if (totalVerses === 0) {
    throw new Error('La Biblia incluida no contiene versículos legibles.')
  }
  return { versionId: shortName, shortName, name, booksIndex, chapters, totalVerses }
}

const USFM_ALIASES: Record<string, number> = {
  // Salmos aparece como PSA (YouVersion/compacto), PSL o PSM según la fuente.
  PSA: 19,
  PSL: 19,
  PSM: 19,
}

/** Id canónico (1–66) desde un código USFM ("GEN"→1 … "REV"→66), o null si no está en la lista. */
export function bookIdFromUsfm(code: string): number | null {
  const normalized = code.trim().toUpperCase()
  if (USFM_ALIASES[normalized]) return USFM_ALIASES[normalized]
  const idx = USFM_CANONICAL_ORDER.indexOf(normalized)
  return idx >= 0 ? idx + 1 : null
}

/** Parsea el texto de un archivo .json de Biblia estructurada. */
export function parseStructuredBibleJson(text: string): ParsedStructuredBible {
  let raw: unknown
  try {
    raw = JSON.parse(text) as unknown
  } catch {
    throw new Error('El archivo no es un JSON válido.')
  }
  return parseStructuredBible(raw)
}
