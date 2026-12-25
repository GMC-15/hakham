import { hakhamDB, type BibleChapterRecord } from '../db/hakhamDB'
import {
  parseStructuredBibleJson,
  type ParsedStructuredBible,
} from './bibleTextParser'

export interface ImportStructuredResult {
  textId: number
  name: string
  shortName: string
  books: number
  chapters: number
  verses: number
  replaced: boolean
}

/**
 * Importa una Biblia estructurada ya parseada a IndexedDB.
 * Si la misma versión ya existía, se reemplaza su texto conservando los
 * resaltados (están indexados por libro canónico, no por edición).
 */
export async function importParsedStructuredBible(
  parsed: ParsedStructuredBible,
): Promise<ImportStructuredResult> {

  return hakhamDB.transaction(
    'rw',
    [hakhamDB.bibleTexts, hakhamDB.bibleChapters],
    async () => {
      const existing = await hakhamDB.bibleTexts
        .where('versionId')
        .equals(parsed.versionId)
        .first()
      let textId: number
      let replaced = false

      if (existing?.id !== undefined) {
        textId = existing.id
        replaced = true
        await hakhamDB.bibleTexts.update(textId, {
          shortName: parsed.shortName,
          name: parsed.name,
          booksIndex: parsed.booksIndex,
          createdAt: existing.createdAt,
        })
        await hakhamDB.bibleChapters.where('textId').equals(textId).delete()
      } else {
        textId = await hakhamDB.bibleTexts.add({
          versionId: parsed.versionId,
          shortName: parsed.shortName,
          name: parsed.name,
          booksIndex: parsed.booksIndex,
          createdAt: Date.now(),
        })
      }

      const records: BibleChapterRecord[] = parsed.chapters.map((chapter) => ({
        ...chapter,
        id: `${textId}:${chapter.bookId}:${chapter.chapter}`,
        textId,
      }))
      await hakhamDB.bibleChapters.bulkAdd(records)

      return {
        textId,
        name: parsed.name,
        shortName: parsed.shortName,
        books: parsed.booksIndex.length,
        chapters: records.length,
        verses: parsed.totalVerses,
        replaced,
      }
    },
  )
}

/** Importa una Biblia estructurada (JSON tipo YouVersion) desde su texto. */
export async function importStructuredBibleJson(
  fileText: string,
): Promise<ImportStructuredResult> {
  return importParsedStructuredBible(parseStructuredBibleJson(fileText))
}
