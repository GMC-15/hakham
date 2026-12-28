/**
 * Parser de pasajes del plan cronológico.
 *
 * Convierte referencias como "Génesis 1:1–2:25", "Job 38:1–39:30",
 * "Génesis 12:1–9", "Salmos 23" o "Mateo 5–7" en rangos verificables
 * { bookId, startChapter, startVerse, endChapter, endVerse }.
 * `endVerse: null` significa "hasta el final del capítulo".
 */

export interface CanonicalBook {
  bookId: number
  name: string
  aliases: string[]
}

export const CANONICAL_BOOKS: CanonicalBook[] = [
  { bookId: 1, name: 'Génesis', aliases: ['Génesis', 'Genesis', 'Gn'] },
  { bookId: 2, name: 'Éxodo', aliases: ['Éxodo', 'Exodo', 'Éx', 'Ex'] },
  { bookId: 3, name: 'Levítico', aliases: ['Levítico', 'Levitico', 'Lv'] },
  { bookId: 4, name: 'Números', aliases: ['Números', 'Numeros', 'Nm'] },
  { bookId: 5, name: 'Deuteronomio', aliases: ['Deuteronomio', 'Dt'] },
  { bookId: 6, name: 'Josué', aliases: ['Josué', 'Josue', 'Jos'] },
  { bookId: 7, name: 'Jueces', aliases: ['Jueces', 'Jue'] },
  { bookId: 8, name: 'Rut', aliases: ['Rut'] },
  { bookId: 9, name: '1 Samuel', aliases: ['1 Samuel', '1 Sam', '1 S'] },
  { bookId: 10, name: '2 Samuel', aliases: ['2 Samuel', '2 Sam', '2 S'] },
  { bookId: 11, name: '1 Reyes', aliases: ['1 Reyes', '1 Rey', '1 R'] },
  { bookId: 12, name: '2 Reyes', aliases: ['2 Reyes', '2 Rey', '2 R'] },
  { bookId: 13, name: '1 Crónicas', aliases: ['1 Crónicas', '1 Cronicas', '1 Cr'] },
  { bookId: 14, name: '2 Crónicas', aliases: ['2 Crónicas', '2 Cronicas', '2 Cr'] },
  { bookId: 15, name: 'Esdras', aliases: ['Esdras', 'Esd'] },
  { bookId: 16, name: 'Nehemías', aliases: ['Nehemías', 'Nehemias', 'Neh'] },
  { bookId: 17, name: 'Ester', aliases: ['Ester', 'Est'] },
  { bookId: 18, name: 'Job', aliases: ['Job'] },
  { bookId: 19, name: 'Salmos', aliases: ['Salmos', 'Salmo', 'Sal'] },
  { bookId: 20, name: 'Proverbios', aliases: ['Proverbios', 'Prov'] },
  { bookId: 21, name: 'Eclesiastés', aliases: ['Eclesiastés', 'Eclesiastes', 'Ecl'] },
  { bookId: 22, name: 'Cantares', aliases: ['Cantares', 'Cantar de los Cantares', 'Cant'] },
  { bookId: 23, name: 'Isaías', aliases: ['Isaías', 'Isaias', 'Is'] },
  { bookId: 24, name: 'Jeremías', aliases: ['Jeremías', 'Jeremias', 'Jer'] },
  { bookId: 25, name: 'Lamentaciones', aliases: ['Lamentaciones', 'Lam'] },
  { bookId: 26, name: 'Ezequiel', aliases: ['Ezequiel', 'Ez'] },
  { bookId: 27, name: 'Daniel', aliases: ['Daniel', 'Dn'] },
  { bookId: 28, name: 'Oseas', aliases: ['Oseas', 'Os'] },
  { bookId: 29, name: 'Joel', aliases: ['Joel', 'Jl'] },
  { bookId: 30, name: 'Amós', aliases: ['Amós', 'Amos', 'Am'] },
  { bookId: 31, name: 'Abdías', aliases: ['Abdías', 'Abdias', 'Abd'] },
  { bookId: 32, name: 'Jonás', aliases: ['Jonás', 'Jonas', 'Jon'] },
  { bookId: 33, name: 'Miqueas', aliases: ['Miqueas', 'Miq'] },
  { bookId: 34, name: 'Nahúm', aliases: ['Nahúm', 'Nahum', 'Nah'] },
  { bookId: 35, name: 'Habacuc', aliases: ['Habacuc', 'Hab'] },
  { bookId: 36, name: 'Sofonías', aliases: ['Sofonías', 'Sofonias', 'Sof'] },
  { bookId: 37, name: 'Hageo', aliases: ['Hageo', 'Hag'] },
  { bookId: 38, name: 'Zacarías', aliases: ['Zacarías', 'Zacarias', 'Zac'] },
  { bookId: 39, name: 'Malaquías', aliases: ['Malaquías', 'Malaquias', 'Mal'] },
  { bookId: 40, name: 'Mateo', aliases: ['Mateo', 'Mt'] },
  { bookId: 41, name: 'Marcos', aliases: ['Marcos', 'Mr'] },
  { bookId: 42, name: 'Lucas', aliases: ['Lucas', 'Lc'] },
  { bookId: 43, name: 'Juan', aliases: ['Juan', 'Jn'] },
  { bookId: 44, name: 'Hechos', aliases: ['Hechos', 'Hch'] },
  { bookId: 45, name: 'Romanos', aliases: ['Romanos', 'Ro'] },
  { bookId: 46, name: '1 Corintios', aliases: ['1 Corintios', '1 Cor', '1 Co'] },
  { bookId: 47, name: '2 Corintios', aliases: ['2 Corintios', '2 Cor', '2 Co'] },
  { bookId: 48, name: 'Gálatas', aliases: ['Gálatas', 'Galatas', 'Gá', 'Ga'] },
  { bookId: 49, name: 'Efesios', aliases: ['Efesios', 'Ef'] },
  { bookId: 50, name: 'Filipenses', aliases: ['Filipenses', 'Fil'] },
  { bookId: 51, name: 'Colosenses', aliases: ['Colosenses', 'Col'] },
  { bookId: 52, name: '1 Tesalonicenses', aliases: ['1 Tesalonicenses', '1 Tes', '1 Ts'] },
  { bookId: 53, name: '2 Tesalonicenses', aliases: ['2 Tesalonicenses', '2 Tes', '2 Ts'] },
  { bookId: 54, name: '1 Timoteo', aliases: ['1 Timoteo', '1 Tim', '1 Ti'] },
  { bookId: 55, name: '2 Timoteo', aliases: ['2 Timoteo', '2 Tim', '2 Ti'] },
  { bookId: 56, name: 'Tito', aliases: ['Tito', 'Tit'] },
  { bookId: 57, name: 'Filemón', aliases: ['Filemón', 'Filemon', 'Flm'] },
  { bookId: 58, name: 'Hebreos', aliases: ['Hebreos', 'He'] },
  { bookId: 59, name: 'Santiago', aliases: ['Santiago', 'Stg'] },
  { bookId: 60, name: '1 Pedro', aliases: ['1 Pedro', '1 Pe', '1 P'] },
  { bookId: 61, name: '2 Pedro', aliases: ['2 Pedro', '2 Pe', '2 P'] },
  { bookId: 62, name: '1 Juan', aliases: ['1 Juan', '1 Jn'] },
  { bookId: 63, name: '2 Juan', aliases: ['2 Juan', '2 Jn'] },
  { bookId: 64, name: '3 Juan', aliases: ['3 Juan', '3 Jn'] },
  { bookId: 65, name: 'Judas', aliases: ['Judas', 'Jud'] },
  { bookId: 66, name: 'Apocalipsis', aliases: ['Apocalipsis', 'Ap'] },
]

export interface ParsedPassage {
  bookId: number
  bookName: string
  startChapter: number
  startVerse: number
  endChapter: number
  /** null = hasta el final del capítulo de destino. */
  endVerse: number | null
}

function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

interface BookMatcher {
  key: string
  book: CanonicalBook
}

const MATCHERS: BookMatcher[] = CANONICAL_BOOKS.flatMap((book) =>
  [book.name, ...book.aliases].map((alias) => ({
    key: normalizeForMatch(alias),
    book,
  })),
).sort((a, b) => b.key.length - a.key.length)

/**
 * Parsea una referencia suelta del plan, ej:
 * "Génesis 1:1–2:25", "Job 38:1–39:30", "Génesis 12:1–9",
 * "Salmos 23", "Mateo 5–7", "1 Samuel 15:1-20". Devuelve null si no la reconoce.
 */
function findBookMatcher(normalized: string): BookMatcher | undefined {
  return MATCHERS.find(
    (m) => normalized === m.key || normalized.startsWith(`${m.key} `),
  )
}

export function parsePassage(input: string): ParsedPassage | null {
  const withAsciiDashes = input.replace(/[–—]/g, '-').trim()
  const normalized = normalizeForMatch(withAsciiDashes)
  const matcher = findBookMatcher(normalized)
  if (!matcher) return null
  const rest = normalized.slice(matcher.key.length).trim()
  const { bookId, name: bookName } = matcher.book

  const verseRange = /^(\d+):(\d+)(?:-(\d+):(\d+)|-(\d+))?$/.exec(rest)
  if (verseRange) {
    const startChapter = Number(verseRange[1])
    const startVerse = Number(verseRange[2])
    let endChapter = startChapter
    let endVerse: number | null = startVerse
    if (verseRange[3] !== undefined && verseRange[4] !== undefined) {
      endChapter = Number(verseRange[3])
      endVerse = Number(verseRange[4])
    } else if (verseRange[5] !== undefined) {
      endVerse = Number(verseRange[5])
    }
    if (startChapter < 1 || startVerse < 1 || endChapter < startChapter) return null
    if (endVerse !== null && endVerse < 1) return null
    return { bookId, bookName, startChapter, startVerse, endChapter, endVerse }
  }

  const chapterRange = /^(\d+)(?:-(\d+))?$/.exec(rest)
  if (chapterRange) {
    const startChapter = Number(chapterRange[1])
    const endChapter =
      chapterRange[2] !== undefined ? Number(chapterRange[2]) : startChapter
    if (startChapter < 1 || endChapter < startChapter) return null
    return {
      bookId,
      bookName,
      startChapter,
      startVerse: 1,
      endChapter,
      endVerse: null,
    }
  }

  return null
}

/**
 * Expande una lista del mismo libro: "Salmos 54 y 63",
 * "Salmos 122, 124, 131, 133 y 138", "Salmos 132, 134-136".
 * Cada token (capítulo, rango o versículo suelto) se vuelve su propio pasaje.
 */
function expandSameBookList(segment: string): ParsedPassage[] {
  const normalized = normalizeForMatch(segment.replace(/[–—]/g, '-'))
  const matcher = findBookMatcher(normalized)
  if (!matcher) return []
  const rest = normalized.slice(matcher.key.length).trim()
  const tokens = rest
    .split(/,\s*|\s+y\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
  if (tokens.length <= 1) return []

  const { bookId, name: bookName } = matcher.book
  const out: ParsedPassage[] = []
  for (const token of tokens) {
    const verseRange = /^(\d+):(\d+)(?:-(\d+))?$/.exec(token)
    if (verseRange) {
      const startChapter = Number(verseRange[1])
      const startVerse = Number(verseRange[2])
      const endVerse = verseRange[3] !== undefined ? Number(verseRange[3]) : startVerse
      out.push({ bookId, bookName, startChapter, startVerse, endChapter: startChapter, endVerse })
      continue
    }
    const chapterRange = /^(\d+)(?:-(\d+))?$/.exec(token)
    if (chapterRange) {
      const startChapter = Number(chapterRange[1])
      const endChapter =
        chapterRange[2] !== undefined ? Number(chapterRange[2]) : startChapter
      out.push({ bookId, bookName, startChapter, startVerse: 1, endChapter, endVerse: null })
      continue
    }
    return []
  }
  return out
}

/**
 * Parsea la lista de pasajes de un día, omitiendo los no reconocidos.
 * Cada entrada puede traer varios pasajes separados por `;` y listas del
 * mismo libro separadas por comas o «y» (formato del plan impreso).
 */
export function parsePassages(passages: string[]): ParsedPassage[] {
  return passages.flatMap((p) =>
    p.split(';').flatMap((segment) => {
      const trimmed = segment.trim()
      if (!trimmed) return []
      const parsed = parsePassage(trimmed)
      if (parsed) return [parsed]
      return expandSameBookList(trimmed)
    }),
  )
}
