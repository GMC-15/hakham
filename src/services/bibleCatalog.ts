import {
  parseCompactStructuredBible,
  parseStructuredBible,
  bookIdFromUsfm,
  type ParsedStructuredBible,
} from '../lib/bibleTextParser'
import {
  importParsedStructuredBible,
  type ImportStructuredResult,
} from '../lib/structuredBible'
import { BUNDLED_BIBLES } from '../lib/bundledBibles'

/**
 * Catálogo de Biblias descargables (extensible, 3 fuentes):
 * 1. `bundled`: las versiones incluidas en el paquete (public/bibles/*.json.gz).
 * 2. `custom`: catálogo propio si existe VITE_BIBLE_CATALOG_URL (JSON con
 *    entradas {id, name, shortName, language, licenseInfo, format, url}).
 * 3. `helloao`: bible.helloao.org (available_translations.json + complete.json),
 *    con su aviso de licencia/atribución según cada traducción.
 */
export type CatalogSourceKind = 'bundled' | 'custom' | 'helloao'

export interface CatalogEntry {
  /** Clave única fuente:id para la UI. */
  key: string
  source: CatalogSourceKind
  /** Id estable de la versión (versionId al importar). */
  id: string
  name: string
  shortName: string
  /** Código normalizado ('es' para español). */
  language: string
  languageLabel: string
  licenseInfo?: string
  format: 'structured-json'
  /** URL de descarga (bundled: ruta local; helloao/custom: absoluta o del entry). */
  url: string
  downloadSizeKB?: number
  books?: number
}

export interface CatalogResult {
  entries: CatalogEntry[]
  /** Aviso si la fuente propia falló (el resto del catálogo sigue). */
  customError?: string
  /** Aviso si helloao falló (offline típicamente; las incluidas siguen). */
  helloaoError?: string
}

const LANGUAGE_LABELS: Record<string, string> = {
  es: 'Español',
  eng: 'English',
  en: 'English',
  por: 'Português',
  fra: 'Français',
  deu: 'Deutsch',
  ita: 'Italiano',
  cmn: '中文',
  jpn: 'Japanese',
  kor: '한국어',
  rus: 'Русский',
  ara: 'العربية',
  heb: 'עברית',
  grc: 'Greek',
  san: 'Sanskrit',
}

function normalizeLanguage(raw: unknown): { code: string; label: string } {
  const code = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (code.startsWith('spa') || code === 'es' || code.startsWith('es-')) {
    return { code: 'es', label: 'Español' }
  }
  if (code.startsWith('eng') || code === 'en' || code.startsWith('en-')) {
    return { code: 'en', label: 'English' }
  }
  if (code.startsWith('por') || code === 'pt' || code.startsWith('pt-')) {
    return { code: 'pt', label: 'Português' }
  }
  if (code.startsWith('fra') || code === 'fr' || code.startsWith('fr-')) {
    return { code: 'fr', label: 'Français' }
  }
  if (code.startsWith('hat') || code === 'ht') {
    return { code: 'ht', label: 'Kreyòl Ayisyen' }
  }
  const key = code.slice(0, 3)
  return { code: key || 'und', label: LANGUAGE_LABELS[key] ?? (code ? code.toUpperCase() : '—') }
}

/** Idioma activo de la app para ordenar el catálogo (sin import circular). */
function activeCatalogLang(): string {
  try {
    const raw = localStorage.getItem('hakham_lang_v1')
    return ['es', 'en', 'fr', 'pt', 'ht'].includes(raw ?? '') ? (raw as string) : 'es'
  } catch {
    return 'es'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function decompressGzip(bytes: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(
      'Tu navegador no puede descomprimir la Biblia incluida. Actualiza el navegador o importa el JSON completo manualmente.',
    )
  }
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}

/** Descarga binaria con progreso (fracción si hay Content-Length; si no, bytes). */
export async function fetchBytesWithProgress(
  url: string,
  onProgress?: (fraction: number | null, loadedBytes: number) => void,
): Promise<Uint8Array> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Error de red al descargar (HTTP ${response.status}).`)
  }
  const totalHeader = Number(response.headers.get('content-length') || 0)
  const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : null
  if (!response.body) {
    const buf = new Uint8Array(await response.arrayBuffer())
    onProgress?.(1, buf.length)
    return buf
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      chunks.push(value)
      loaded += value.length
      onProgress?.(total ? loaded / total : null, loaded)
    }
  }
  const out = new Uint8Array(loaded)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

function bundledEntries(): CatalogEntry[] {
  return BUNDLED_BIBLES.map((b) => ({
    key: `bundled:${b.shortName}`,
    source: 'bundled' as const,
    id: b.shortName,
    name: b.name,
    shortName: b.shortName,
    language: 'es',
    languageLabel: 'Español',
    format: 'structured-json' as const,
    url: `/bibles/${b.file}`,
    downloadSizeKB: b.sizeKB,
    books: b.books,
  }))
}

async function customEntries(): Promise<{ entries: CatalogEntry[]; error?: string }> {
  const url = import.meta.env.VITE_BIBLE_CATALOG_URL as string | undefined
  if (!url || !url.trim()) return { entries: [] }
  try {
    const response = await fetch(url.trim())
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const raw = (await response.json()) as unknown
    const list = Array.isArray(raw)
      ? raw
      : isRecord(raw)
        ? ((raw.translations ?? raw.entries ?? raw.bibles ?? []) as unknown[])
        : []
    const entries: CatalogEntry[] = []
    for (const item of list) {
      if (!isRecord(item)) continue
      const id = typeof item.id === 'string' ? item.id.trim() : ''
      const name = typeof item.name === 'string' ? item.name.trim() : ''
      const downloadUrl = typeof item.url === 'string' ? item.url.trim() : ''
      if (!id || !name || !downloadUrl) continue
      const shortName =
        typeof item.shortName === 'string' && item.shortName.trim()
          ? item.shortName.trim()
          : id
      const lang = normalizeLanguage(item.language)
      entries.push({
        key: `custom:${id}`,
        source: 'custom',
        id,
        name,
        shortName,
        language: lang.code,
        languageLabel: lang.label,
        licenseInfo:
          typeof item.licenseInfo === 'string' && item.licenseInfo.trim()
            ? item.licenseInfo.trim()
            : undefined,
        format: 'structured-json',
        url: downloadUrl,
      })
    }
    return { entries }
  } catch {
    return {
      entries: [],
      error:
        'No se pudo cargar tu catálogo propio (VITE_BIBLE_CATALOG_URL). Las versiones incluidas y guardadas siguen disponibles.',
    }
  }
}

interface HelloaoTranslation {
  id: string
  name: string
  shortName: string
  language: string
  licenseInfo?: string
  completeUrl: string
}

async function helloaoTranslations(): Promise<{
  entries: HelloaoTranslation[]
  error?: string
}> {
  try {
    const response = await fetch('https://bible.helloao.org/api/available_translations.json')
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const raw = (await response.json()) as unknown
    const list = isRecord(raw) && Array.isArray(raw.translations) ? raw.translations : []
    const entries: HelloaoTranslation[] = []
    for (const item of list) {
      if (!isRecord(item)) continue
      const id = typeof item.id === 'string' ? item.id.trim() : ''
      const name = typeof item.name === 'string' ? item.name.trim() : ''
      if (!id || !name) continue
      const shortName =
        typeof item.shortName === 'string' && item.shortName.trim() ? item.shortName.trim() : id
      const license = isRecord(item.license) ? item.license : {}
      const attribution = license.attribution
      const licenseUrl = typeof item.licenseUrl === 'string' ? item.licenseUrl : ''
      const licenseInfo =
        attribution === 'required'
          ? `Atribución requerida${licenseUrl ? ` · ${licenseUrl}` : ''}`
          : attribution === 'not-required'
            ? 'Sin atribución requerida'
            : licenseUrl || undefined
      const complete =
        typeof item.completeTranslationApiLink === 'string'
          ? item.completeTranslationApiLink
          : `/api/${id}/complete.json`
      entries.push({
        id,
        name,
        shortName,
        language: typeof item.language === 'string' ? item.language : '',
        licenseInfo,
        completeUrl: complete.startsWith('http') ? complete : `https://bible.helloao.org${complete}`,
      })
    }
    return { entries }
  } catch {
    return {
      entries: [],
      error:
        'Sin conexión: necesitas internet solo para descargar una nueva versión; tus Biblias ya guardadas siguen funcionando offline.',
    }
  }
}

/** Catálogo unificado: incluidas + propio (si hay URL) + helloao. Nunca lanza. */
export async function fetchCatalog(): Promise<CatalogResult> {
  const [custom, helloao] = await Promise.all([customEntries(), helloaoTranslations()])
  const helloaoMapped: CatalogEntry[] = helloao.entries.map((t) => {
    const lang = normalizeLanguage(t.language)
    return {
      key: `helloao:${t.id}`,
      source: 'helloao' as const,
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      language: lang.code,
      languageLabel: lang.label,
      licenseInfo: t.licenseInfo,
      format: 'structured-json' as const,
      url: t.completeUrl,
    }
  })
  const activeLang = activeCatalogLang()
  const spanishFirst = (a: CatalogEntry, b: CatalogEntry) => {
    const rank = (e: CatalogEntry) => (e.language === activeLang ? 0 : e.language === 'es' ? 1 : 2)
    return rank(a) - rank(b) || a.name.localeCompare(b.name, activeLang)
  }
  return {
    entries: [...bundledEntries(), ...custom.entries, ...helloaoMapped].sort(spanishFirst),
    customError: custom.error,
    helloaoError: helloao.error,
  }
}

/**
 * Convierte el complete.json de helloao a la estructura interna.
 * Formato: { translation: {...}, books: [{ id: "GEN", name, order,
 * chapters: [{ chapter: { number, content: [{type:"verse", number, content:[textos]}] } }] }] }
 */
export function parseHelloaoBible(
  raw: unknown,
  meta: { shortName: string; name: string },
): ParsedStructuredBible {
  if (!isRecord(raw) || !Array.isArray(raw.books)) {
    throw new Error('La descarga no tiene el formato esperado de helloao (books[]).')
  }
  const booksIndex: ParsedStructuredBible['booksIndex'] = []
  const chapters: ParsedStructuredBible['chapters'] = []
  let totalVerses = 0
  let nextExtraBookId = 67
  const extraIds = new Map<string, number>()

  for (const bookRaw of raw.books) {
    if (!isRecord(bookRaw)) continue
    const code = typeof bookRaw.id === 'string' ? bookRaw.id.trim().toUpperCase() : ''
    const bookName =
      (typeof bookRaw.name === 'string' && bookRaw.name.trim()) ||
      (typeof bookRaw.commonName === 'string' && bookRaw.commonName.trim()) ||
      `Libro ${booksIndex.length + 1}`
    let bookId = code ? bookIdFromUsfm(code) : null
    if (bookId === null) {
      bookId = extraIds.get(code) ?? nextExtraBookId++
      if (code) extraIds.set(code, bookId)
    }
    const chaptersRaw = Array.isArray(bookRaw.chapters) ? bookRaw.chapters : []
    let chapterCount = 0
    for (const chapterEntry of chaptersRaw) {
      if (!isRecord(chapterEntry)) continue
      const chapterObj = isRecord(chapterEntry.chapter) ? chapterEntry.chapter : chapterEntry
      const content = Array.isArray(chapterObj.content) ? chapterObj.content : []
      const byVerse = new Map<number, string>()
      for (const item of content) {
        if (!isRecord(item) || item.type !== 'verse') continue
        const verseNumber = Number(item.number)
        if (!Number.isInteger(verseNumber) || verseNumber < 1) continue
        const parts = Array.isArray(item.content) ? item.content : [item.content]
        const text = parts
          .map((part) => {
            if (typeof part === 'string') return part.replace(/<[^>]+>/g, ' ')
            if (part && typeof part === 'object' && 'noteId' in (part as Record<string, unknown>)) {
              return ''
            }
            if (part && typeof part === 'object') {
              const rec = part as Record<string, unknown>
              const inner =
                rec.content ?? rec.parts ?? rec.nodes ?? rec.text ?? rec.value ?? ''
              if (typeof inner === 'string') return inner.replace(/<[^>]+>/g, ' ')
              if (Array.isArray(inner)) {
                return inner
                  .map((x) =>
                    typeof x === 'string'
                      ? x
                      : x && typeof x === 'object'
                        ? String(
                            (x as Record<string, unknown>).content ??
                              (x as Record<string, unknown>).text ??
                              '',
                          )
                        : String(x ?? ''),
                  )
                  .join(' ')
              }
            }
            return part == null ? '' : String(part)
          })
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim()
        if (text) byVerse.set(verseNumber, text)
      }
      if (byVerse.size === 0) continue
      const maxVerse = Math.max(...byVerse.keys())
      const verses = Array.from({ length: maxVerse }, (_, i) => byVerse.get(i + 1) ?? '')
      const chapterNumber = Number(chapterObj.number) || chapterCount + 1
      totalVerses += byVerse.size
      chapterCount += 1
      chapters.push({ bookId, bookName, chapter: chapterNumber, verses })
    }
    if (chapterCount > 0) booksIndex.push({ bookId, bookName, chapters: chapterCount })
  }

  if (totalVerses === 0) {
    throw new Error('La descarga de helloao no contiene versículos legibles.')
  }
  return {
    versionId: meta.shortName,
    shortName: meta.shortName,
    name: meta.name,
    booksIndex,
    chapters,
    totalVerses,
  }
}

function parseByShape(raw: unknown, entry: CatalogEntry): ParsedStructuredBible {
  if (isRecord(raw) && Array.isArray(raw.b)) {
    return parseCompactStructuredBible(raw)
  }
  if (isRecord(raw) && Array.isArray(raw.books)) {
    const firstBook = raw.books[0] as Record<string, unknown> | undefined
    const firstChapter = Array.isArray(firstBook?.chapters)
      ? (firstBook.chapters[0] as Record<string, unknown> | undefined)
      : undefined
    if (firstChapter && Array.isArray(firstChapter.items)) {
      return parseStructuredBible(raw)
    }
    return parseHelloaoBible(raw, { shortName: entry.shortName, name: entry.name })
  }
  throw new Error('Formato de Biblia no reconocido (se esperaba JSON estructurado, compacto o helloao).')
}

/**
 * Descarga una entrada del catálogo (con progreso), la convierte a la
 * estructura interna y la guarda en IndexedDB.
 */
export async function downloadCatalogEntry(
  entry: CatalogEntry,
  onProgress?: (fraction: number | null, loadedBytes: number) => void,
): Promise<ImportStructuredResult> {
  const bytes = await fetchBytesWithProgress(entry.url, onProgress)
  const isGzip = bytes[0] === 0x1f && bytes[1] === 0x8b
  const jsonText = isGzip
    ? await decompressGzip(bytes)
    : new TextDecoder().decode(bytes)
  let raw: unknown
  try {
    raw = JSON.parse(jsonText) as unknown
  } catch {
    throw new Error('La descarga llegó dañada (JSON inválido). Inténtalo de nuevo.')
  }
  const parsed = parseByShape(raw, entry)
  // Para helloao/custom, el id estable es el del catálogo (no el shortName):
  // garantiza que "instalada" se detecte buscando por ese id.
  if (entry.source !== 'bundled') {
    parsed.versionId = entry.id
  }
  return importParsedStructuredBible(parsed)
}
