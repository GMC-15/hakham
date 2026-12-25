import { useRef, useState } from 'react'
import {
  BookOpen,
  FileText,
  BookMarked,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
import { hakhamDB, type BookCategory } from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { useRoleMode } from '../utils/roleMode'
import {
  buildMarkdownParts,
  dailyGoal,
  defaultTargetDate,
  formatTargetDate,
} from '../lib/reading'

const SAMPLE_MD = `# Guía de lectura — Muestra

Bienvenido a Hakham. Este es un libro de muestra en Markdown creado para que puedas probar el lector sin importar ningún archivo.

## Cómo usar esta muestra

Importa tus propios libros desde el formulario anterior: archivos \`.md\` / \`.txt\` se convierten en páginas virtuales y los \`.pdf\` conservan su paginación real.

## Tu ritmo diario

Si defines una fecha meta, Hakham calcula automáticamente cuántas páginas leer por día. En el lector puedes cambiar el tema (claro, sepia, carbón, OLED), el tamaño de letra, el interlineado, la familia tipográfica y la atenuación cálida.

## Nota final

Tu progreso se guarda localmente en este dispositivo (IndexedDB) y la aplicación funciona sin conexión una vez instalada en tu pantalla de inicio.
`

interface BooksViewProps {
  onOpenBook: (bookId: number) => void
}

export function BooksView({ onOpenBook }: BooksViewProps) {
  const { isAdmin } = useRoleMode()
  const books = useLiveQuery(() => hakhamDB.books.orderBy('createdAt').toArray(), [])
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [category, setCategory] = useState<BookCategory>('book')

  // Libros personales siempre se agregan como 'book' en modo usuario; el
  // selector de categoría (Libro/Biblia) solo aparece para el administrador.
  const effectiveCategory: BookCategory = isAdmin ? category : 'book'
  // Fecha límite por defecto: 31 de diciembre del año actual (editable/borrable).
  const [targetDate, setTargetDate] = useState<string>(() => defaultTargetDate())
  const [fileInfo, setFileInfo] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [isError, setIsError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const sorted = [...(books ?? [])].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))

  const fail = (message: string) => {
    setIsError(true)
    setStatus(message)
  }

  /** Al elegir archivo: clasifica el formato y, si es Markdown, precalcula páginas e índice. */
  const handleFileSelect = async (selected: File | null) => {
    setFile(selected)
    setFileInfo(null)
    if (!selected) return
    const lowerName = selected.name.toLowerCase()
    if (lowerName.endsWith('.pdf')) {
      setFileInfo('PDF: se contarán las páginas reales al importarlo.')
      return
    }
    if (
      lowerName.endsWith('.md') ||
      lowerName.endsWith('.markdown') ||
      lowerName.endsWith('.txt')
    ) {
      try {
        const parts = buildMarkdownParts(await selected.text())
        setFileInfo(
          `Markdown: ≈${parts.totalUnits} páginas virtuales (${parts.totalWords.toLocaleString('es-ES')} palabras ÷ 275)` +
            (parts.chapters.length > 0
              ? ` · ${parts.chapters.length} capítulos en el índice`
              : ' · sin encabezados (#)'),
        )
      } catch {
        setFileInfo('Markdown: se procesará al importarlo.')
      }
    }
  }

  const handleAdd = async () => {
    setStatus(null)
    if (!file) {
      fail('Elige primero un archivo .md, .txt o .pdf.')
      return
    }
    setBusy(true)
    setIsError(false)
    let successDetail = ''
    try {
      const lowerName = file.name.toLowerCase()
      const finalTitle =
        title.trim() || file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
      const finalAuthor = author.trim() || 'Desconocido'

      if (lowerName.endsWith('.pdf')) {
        let totalUnits = 1
        try {
          const { getPdfPageCount } = await import('../lib/pdf')
          totalUnits = await getPdfPageCount(file)
        } catch {
          totalUnits = 1 // el lector recalculará las páginas al abrirlo
        }
        await hakhamDB.books.add({
          title: finalTitle,
          author: finalAuthor,
          format: 'pdf',
          content: file,
          totalUnits: Math.max(1, totalUnits),
          currentUnit: 1,
          scrollRatio: 0,
          targetDate: targetDate || null,
          category: effectiveCategory,
          createdAt: Date.now(),
        })
        successDetail = ` · ${Math.max(1, totalUnits)} páginas`
      } else if (lowerName.endsWith('.md') || lowerName.endsWith('.txt') || lowerName.endsWith('.markdown')) {
        const text = await file.text()
        // Páginas virtuales = palabras / 275; índice = encabezados # y ##
        // mapeados a la página virtual donde aparecen.
        const parts = buildMarkdownParts(text)
        await hakhamDB.books.add({
          title: finalTitle,
          author: finalAuthor,
          format: 'md',
          content: text,
          totalUnits: parts.totalUnits,
          currentUnit: 1,
          chapters: parts.chapters,
          scrollRatio: 0,
          targetDate: targetDate || null,
          category: effectiveCategory,
          createdAt: Date.now(),
        })
        successDetail = ` · ${parts.totalUnits} páginas virtuales · ${parts.chapters.length} capítulos`
      } else {
        fail('Formato no compatible. Usa un .md, .txt o .pdf.')
        return
      }

      setStatus(`“${finalTitle}” añadido a tu biblioteca${successDetail}.`)
      setTitle('')
      setAuthor('')
      setTargetDate(defaultTargetDate())
      setFile(null)
      setFileInfo(null)
      if (fileRef.current) fileRef.current.value = ''
    } catch {
      fail('No se pudo leer el archivo. Inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  const addSample = async () => {
    const parts = buildMarkdownParts(SAMPLE_MD)
    await hakhamDB.books.add({
      title: 'Guía de lectura — Muestra',
      author: 'Hakham',
      format: 'md',
      content: SAMPLE_MD,
      totalUnits: parts.totalUnits,
      currentUnit: 1,
      chapters: parts.chapters,
      scrollRatio: 0,
      targetDate: defaultTargetDate(),
      category: 'book',
      createdAt: Date.now(),
    })
    setStatus('Libro de muestra añadido. Ábrelo desde la lista o desde Hoy.')
    setIsError(false)
  }

  const handleDelete = async (id: number) => {
    await hakhamDB.books.delete(id)
    setConfirmDeleteId(null)
  }

  const inputClass =
    'min-h-12 w-full rounded-xl border border-stone-200 bg-white px-3.5 text-base text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none'
  const labelClass = 'block text-xs font-semibold tracking-wide text-stone-500 uppercase'

  return (
    <div className="space-y-4">
      <div className="px-1 pt-1">
        <h1 className="font-serif text-3xl font-semibold text-stone-900">Libros</h1>
        <p className="mt-1 text-sm text-stone-500">
          Tu biblioteca personal, en este dispositivo y sin conexión.
        </p>
      </div>

      {/* Importar libro */}
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="font-serif text-lg font-semibold text-stone-900">Añadir un libro</h2>
        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50 px-4 text-sm font-semibold text-stone-700 active:border-amber-400 active:bg-amber-50"
          >
            <Upload className="h-5 w-5 shrink-0" />
            <span className="truncate">{file ? file.name : 'Elegir archivo .md, .txt o .pdf'}</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".md,.markdown,.txt,.pdf,text/markdown,text/plain,application/pdf"
            className="hidden"
            onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null)}
          />
          {fileInfo && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
              {fileInfo}
            </p>
          )}

          <div>
            <label htmlFor="book-title" className={labelClass}>Título</label>
            <input id="book-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Se toma del nombre del archivo si lo dejas vacío" className={`${inputClass} mt-1.5`} />
          </div>
          <div>
            <label htmlFor="book-author" className={labelClass}>Autor</label>
            <input id="book-author" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Desconocido" className={`${inputClass} mt-1.5`} />
          </div>

          <div className={isAdmin ? 'grid grid-cols-2 gap-3' : ''}>
            {isAdmin && (
              <div>
                <label htmlFor="book-category" className={labelClass}>Categoría</label>
                <select
                  id="book-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BookCategory)}
                  className={`${inputClass} mt-1.5`}
                >
                  <option value="book">Libro</option>
                  <option value="bible">Biblia</option>
                </select>
              </div>
            )}
            <div>
              <label htmlFor="book-target" className={labelClass}>Fecha límite</label>
              <input
                id="book-target"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className={`${inputClass} mt-1.5`}
              />
              <p className="mt-1 text-[11px] text-stone-400">Por defecto: 31 de diciembre</p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAdd()}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#1c1917] text-base font-semibold text-white active:bg-stone-800 disabled:opacity-50"
          >
            <Plus className="h-6 w-6" />
            {busy ? 'Importando…' : 'Añadir a la biblioteca'}
          </button>
          <button
            type="button"
            onClick={() => void addSample()}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-50 px-4 text-sm font-semibold text-amber-900 active:bg-amber-100"
          >
            <BookMarked className="h-5 w-5" />
            Probar con un libro de muestra
          </button>

          {status && (
            <p className={`rounded-xl px-3 py-2 text-sm ${isError ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}>
              {status}
            </p>
          )}
        </div>
      </section>

      {/* Lista */}
      {!books ? (
        <p className="py-8 text-center text-sm text-stone-500">Cargando tu biblioteca…</p>
      ) : sorted.length === 0 ? (
        <p className="rounded-3xl border border-stone-200 bg-white px-5 py-8 text-center text-sm text-stone-500">
          Tu biblioteca está vacía. Importa tu primer libro arriba.
        </p>
      ) : (
        <ul className="space-y-3">
          {sorted.map((book) => {
            const goal = dailyGoal(book)
            const percent =
              book.totalUnits > 0 ? Math.round((book.currentUnit / book.totalUnits) * 100) : 0
            const confirming = confirmDeleteId === book.id
            return (
              <li key={book.id} className="rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#faf6ee] text-stone-700">
                    {book.format === 'pdf' ? <FileText className="h-6 w-6" /> : <BookOpen className="h-6 w-6" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-serif text-lg leading-tight font-semibold text-stone-900">
                      {book.title}
                    </h3>
                    <p className="truncate text-sm text-stone-500">
                      {book.author} · {book.format === 'pdf' ? 'PDF' : 'Markdown'} ·{' '}
                      {book.category === 'bible' ? 'Biblia' : 'Libro'}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-stone-100 px-2 py-1 text-[11px] font-bold text-stone-600">
                    {percent}%
                  </span>
                </div>

                <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
                  <div className="h-full rounded-full bg-amber-500" style={{ width: `${percent}%` }} />
                </div>
                <p className="mt-2 text-xs text-stone-500">
                  Página {book.currentUnit} de {book.totalUnits}
                  {book.format === 'md' && book.chapters && book.chapters.length > 0
                    ? ` · ${book.chapters.length} capítulos`
                    : ''}
                  {book.targetDate && !goal.finished
                    ? ` · meta: ${formatTargetDate(book.targetDate)}${goal.perDay !== null ? ` · ~${goal.perDay} pág./día` : ''}`
                    : ''}
                  {goal.finished ? ' · Terminado' : ''}
                </p>

                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={book.id === undefined}
                    onClick={() => book.id !== undefined && onOpenBook(book.id)}
                    className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1c1917] text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-40"
                  >
                    <BookOpen className="h-5 w-5" />
                    {book.currentUnit > 1 ? 'Seguir leyendo' : 'Empezar a leer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (book.id === undefined) return
                      if (confirming) void handleDelete(book.id)
                      else setConfirmDeleteId(book.id)
                    }}
                    className={`flex min-h-12 items-center justify-center gap-1.5 rounded-2xl px-3 text-sm font-semibold ${
                      confirming ? 'bg-red-600 text-white active:bg-red-700' : 'bg-red-50 text-red-700 active:bg-red-100'
                    }`}
                  >
                    <Trash2 className="h-5 w-5" />
                    {confirming ? 'Confirmar' : 'Borrar'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
