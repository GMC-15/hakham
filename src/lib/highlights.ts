import {
  hakhamDB,
  type BibleHighlight,
  type HighlightColor,
} from '../db/hakhamDB'

export const HIGHLIGHT_COLORS: Record<
  HighlightColor,
  { label: string; bg: string; hex: string }
> = {
  // Fondos translúcidos: se ven sobre los 4 temas (claro, sepia, carbón, OLED).
  amber: { label: 'Ámbar', bg: 'rgba(217, 119, 6, 0.30)', hex: '#d97706' },
  sage: { label: 'Salvia', bg: 'rgba(101, 145, 80, 0.36)', hex: '#65a30d' },
  sky: { label: 'Cielo', bg: 'rgba(56, 150, 220, 0.30)', hex: '#0284c7' },
  rose: { label: 'Rosa', bg: 'rgba(225, 80, 110, 0.30)', hex: '#e11d48' },
}

export const HIGHLIGHT_COLOR_LIST = Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]

/** "1–3" si son contiguos; "1,3,5" si no. */
export function verseRange(verses: number[]): string {
  const sorted = [...verses].sort((a, b) => a - b)
  if (sorted.length === 0) return ''
  const contiguous = sorted.every((v, i) => i === 0 || v === sorted[i - 1] + 1)
  if (contiguous && sorted.length > 1) return `${sorted[0]}–${sorted[sorted.length - 1]}`
  return sorted.join(',')
}

/** Ej. "Génesis 1:1–3" */
export function buildReferenceLabel(
  bookName: string,
  chapter: number,
  verses: number[],
): string {
  return `${bookName} ${chapter}:${verseRange(verses)}`
}

export interface SaveHighlightInput {
  bookId: number
  bookName: string
  chapter: number
  verses: number[]
  text: string
  versionId: string
  versionShortName: string
  /** Color del resaltado, o null para guardar solo el comentario. */
  color: HighlightColor | null
  /** Comentario personal opcional. Si se pasa vacío, se elimina la nota existente. */
  note?: string
}

/**
 * Guarda (o actualiza el color de) un resaltado. Si ya existe un resaltado con
 * los mismos versículos en el mismo libro/capítulo/versión, se actualiza en
 * vez de duplicar.
 */
export async function saveHighlight(input: SaveHighlightInput): Promise<number> {
  const verses = [...input.verses].sort((a, b) => a - b)
  const referenceLabel = buildReferenceLabel(input.bookName, input.chapter, verses)
  const siblings = await hakhamDB.bibleHighlights
    .where('[bookId+chapter]')
    .equals([input.bookId, input.chapter])
    .toArray()
  const existing = siblings.find(
    (h) =>
      h.versionId === input.versionId &&
      JSON.stringify(h.verses) === JSON.stringify(verses),
  )
  if (existing?.id !== undefined) {
    const patch: Partial<BibleHighlight> = {
      color: input.color,
      text: input.text,
      referenceLabel,
    }
    if (input.note !== undefined) {
      patch.note = input.note.trim() ? input.note.trim() : undefined
      patch.updatedAt = Date.now()
    }
    await hakhamDB.bibleHighlights.update(existing.id, patch)
    return existing.id
  }
  const createdAt = Date.now()
  return hakhamDB.bibleHighlights.add({
    bookId: input.bookId,
    bookName: input.bookName,
    chapter: input.chapter,
    verses,
    referenceLabel,
    text: input.text,
    versionId: input.versionId,
    versionShortName: input.versionShortName,
    color: input.color,
    createdAt,
    updatedAt: createdAt,
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
  })
}

/**
 * Quita versículos de los resaltados del capítulo (borra el resaltado si se
 * queda sin versículos). `textForVerse` permite reconstruir el snapshot.
 */
export async function removeVersesFromHighlights(
  bookId: number,
  chapter: number,
  versesToRemove: number[],
  textForVerse?: (verse: number) => string,
): Promise<void> {
  const removeSet = new Set(versesToRemove)
  const highlights = await hakhamDB.bibleHighlights
    .where('[bookId+chapter]')
    .equals([bookId, chapter])
    .toArray()
  await hakhamDB.transaction('rw', hakhamDB.bibleHighlights, async () => {
    for (const highlight of highlights) {
      if (highlight.id === undefined) continue
      if (!highlight.verses.some((v) => removeSet.has(v))) continue
      const remaining = highlight.verses.filter((v) => !removeSet.has(v))
      if (remaining.length === 0) {
        await hakhamDB.bibleHighlights.delete(highlight.id)
      } else {
        await hakhamDB.bibleHighlights.update(highlight.id, {
          verses: remaining,
          referenceLabel: buildReferenceLabel(
            highlight.bookName,
            highlight.chapter,
            remaining,
          ),
          text: textForVerse
            ? remaining.map((v) => textForVerse(v)).filter(Boolean).join(' ')
            : highlight.text,
        })
      }
    }
  })
}

/**
 * Elimina solo el comentario de un resaltado: si no tiene color, se borra el
 * registro completo; si tiene color, el resaltado permanece sin nota.
 */
export async function deleteVerseNote(highlightId: number): Promise<void> {
  const highlight = await hakhamDB.bibleHighlights.get(highlightId)
  if (!highlight) return
  if (highlight.color === null) {
    await hakhamDB.bibleHighlights.delete(highlightId)
  } else {
    await hakhamDB.bibleHighlights.update(highlightId, {
      note: undefined,
      updatedAt: Date.now(),
    })
  }
}

/** Mapa versículo → resaltado (gana el más reciente si hay solapes). */
export function highlightByVerse(
  highlights: BibleHighlight[],
): Map<number, BibleHighlight> {
  const map = new Map<number, BibleHighlight>()
  const sorted = [...highlights].sort((a, b) => a.createdAt - b.createdAt)
  for (const highlight of sorted) {
    for (const verse of highlight.verses) map.set(verse, highlight)
  }
  return map
}
