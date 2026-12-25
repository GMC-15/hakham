import { parseCompactStructuredBible, type ParsedStructuredBible } from './bibleTextParser'
import {
  importParsedStructuredBible,
  type ImportStructuredResult,
} from './structuredBible'

export interface BundledBibleInfo {
  shortName: string
  name: string
  file: string
  sizeKB: number
  books: number
}

/**
 * Versiones incluidas en el paquete (public/bibles/*.json.gz), generadas desde
 * los JSON de backend/data/bibles. No van en el precaché del Service Worker:
 * se descargan una vez (~1,3 MB), se descomprimen y quedan en IndexedDB para
 * leerlas offline para siempre.
 */
export const BUNDLED_BIBLES: BundledBibleInfo[] = [
  { shortName: 'RVR1960', name: 'Biblia Reina Valera 1960', file: 'RVR1960.json.gz', sizeKB: 1205, books: 66 },
  { shortName: 'LBLA', name: 'La Biblia de las Américas', file: 'LBLA.json.gz', sizeKB: 1233, books: 66 },
  { shortName: 'NBLA', name: 'Nueva Biblia de las Américas', file: 'NBLA.json.gz', sizeKB: 1250, books: 66 },
  { shortName: 'NVI', name: 'Nueva Versión Internacional - Español', file: 'NVI.json.gz', sizeKB: 1285, books: 66 },
  { shortName: 'NTV', name: 'Nueva Traducción Viviente', file: 'NTV.json.gz', sizeKB: 1375, books: 66 },
  { shortName: 'RVA2015', name: 'Reina Valera Actualizada', file: 'RVA2015.json.gz', sizeKB: 1244, books: 66 },
  { shortName: 'RVC', name: 'Reina Valera Contemporánea', file: 'RVC.json.gz', sizeKB: 1288, books: 66 },
  { shortName: 'TLA', name: 'Traducción en Lenguaje Actual', file: 'TLA.json.gz', sizeKB: 1338, books: 66 },
  { shortName: 'DHH94I', name: 'Biblia Dios Habla Hoy', file: 'DHH94I.json.gz', sizeKB: 1511, books: 75 },
  { shortName: 'DHHS94', name: 'Dios habla Hoy Estándar', file: 'DHHS94.json.gz', sizeKB: 1511, books: 75 },
  { shortName: 'TLAI', name: 'Traducción en Lenguaje Actual Interconfesional', file: 'TLAI.json.gz', sizeKB: 1538, books: 78 },
]

export const DEFAULT_BUNDLED_SHORT = 'RVR1960'

async function decompressGzip(bytes: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(
      'Tu navegador no puede descomprimir la Biblia incluida. Actualiza el navegador o importa el JSON completo manualmente.',
    )
  }
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}

/**
 * Descarga una versión incluida, la descomprime, la parsea y la guarda en
 * IndexedDB (reemplazando una copia anterior de la misma versión).
 */
export async function downloadBundledBible(
  shortName: string,
): Promise<ImportStructuredResult> {
  const info = BUNDLED_BIBLES.find((b) => b.shortName === shortName)
  if (!info) throw new Error(`Versión incluida desconocida: ${shortName}`)

  const response = await fetch(`/bibles/${info.file}`)
  if (!response.ok) {
    throw new Error(`No se pudo descargar ${info.name} (HTTP ${response.status}).`)
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  const isGzip = bytes[0] === 0x1f && bytes[1] === 0x8b
  const jsonText = isGzip
    ? await decompressGzip(bytes)
    : new TextDecoder().decode(bytes)

  let raw: unknown
  try {
    raw = JSON.parse(jsonText) as unknown
  } catch {
    throw new Error('La descarga de la Biblia llegó dañada. Inténtalo de nuevo.')
  }
  const parsed: ParsedStructuredBible = parseCompactStructuredBible(raw)
  return importParsedStructuredBible(parsed)
}
