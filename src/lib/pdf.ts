import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

export type PdfDocumentProxy = Awaited<ReturnType<typeof loadPdfDocument>>

/** Carga un PDF desde un Blob/string y devuelve el documento de pdf.js. */
export async function loadPdfDocument(source: Blob | string) {
  const data = source instanceof Blob ? await source.arrayBuffer() : source
  return pdfjsLib.getDocument({ data }).promise
}

/** Cuenta las páginas reales de un PDF (para calcular la meta diaria). */
export async function getPdfPageCount(source: Blob | string): Promise<number> {
  const doc = await loadPdfDocument(source)
  return doc.numPages
}
