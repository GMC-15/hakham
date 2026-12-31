import { useEffect, useMemo, useRef, useState } from 'react'
import { marked } from 'marked'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Crop,
  List,
  Minus,
  Plus,
  Settings,
  Share2,
} from 'lucide-react'
import {
  hakhamDB,
  DEFAULT_SETTINGS,
  updateSettings,
  type BookChapter,
  type HakhamSettings,
  type ReaderTheme,
} from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { loadPdfDocument, type PdfDocumentProxy } from '../lib/pdf'
import { chunkMarkdown, clamp, extractMarkdownHeadings, getTodayEntry } from '../lib/reading'
import { BibleShareModal } from '../components/BibleShareModal'
import { recordBookAdvance } from '../lib/bookDailyProgress'

/** Temas del lector con los colores fijados para cada modo. */
const THEMES: Record<
  ReaderTheme,
  { label: string; bg: string; color: string; border: string }
> = {
  light: { label: 'Blanco', bg: '#ffffff', color: '#1A1513', border: '#e7e5e4' },
  sepia: { label: 'Sepia', bg: '#EFE5D3', color: '#44403c', border: '#e5d9bd' },
  charcoal: { label: 'Carbón', bg: '#222222', color: '#d4d4d4', border: '#3f3f46' },
  oled: { label: 'OLED', bg: '#000000', color: '#a3a3a3', border: '#27272a' },
}

/**
 * Filtro CSS para que el fondo blanco de las páginas PDF no deslumbre
 * en modo Sepia/Oscuro: invierte los valores y luego recolorea el matiz.
 * En tema claro no se toca la página (el atenuador cálido ya da el tono).
 */
const PDF_FILTERS: Record<ReaderTheme, string | undefined> = {
  light: undefined,
  sepia: 'sepia(0.38) brightness(0.97) contrast(0.96)',
  charcoal: 'invert(0.92) hue-rotate(180deg) brightness(0.88) contrast(0.94) saturate(0.75)',
  oled: 'invert(1) hue-rotate(180deg) brightness(0.8) contrast(0.96) saturate(0.85)',
}

/**
 * Recorte opcional de márgenes blancos (PDFs escaneados): muestrea el canvas a
 * baja resolución (saltando píxeles) y calcula el rectángulo del contenido útil
 * con un pequeño margen. Devuelve null si la página está en blanco o es muy
 * oscura (entonces se deja la página completa).
 */
function computeTrimCrop(source: HTMLCanvasElement): { sx: number; sy: number; sw: number; sh: number } | null {
  const SAMPLE_W = 180
  const sampleW = SAMPLE_W
  const sampleH = Math.max(1, Math.round((source.height * SAMPLE_W) / source.width))
  const sample = document.createElement('canvas')
  sample.width = sampleW
  sample.height = sampleH
  const sctx = sample.getContext('2d', { willReadFrequently: true })
  if (!sctx) return null
  sctx.drawImage(source, 0, 0, sampleW, sampleH)
  let data: Uint8ClampedArray
  try {
    data = sctx.getImageData(0, 0, sampleW, sampleH).data
  } catch {
    return null
  }
  let minX = sampleW
  let maxX = -1
  let minY = sampleH
  let maxY = -1
  let ink = 0
  let lumSum = 0
  const total = sampleW * sampleH
  for (let y = 0; y < sampleH; y++) {
    for (let x = 0; x < sampleW; x++) {
      const i = (y * sampleW + x) * 4
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      lumSum += 0.2126 * r + 0.7152 * g + 0.0722 * b
      const isNearWhite = r >= 242 && g >= 242 && b >= 242
      if (!isNearWhite) {
        ink++
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < 0) return null
  const meanLum = lumSum / total
  if (ink / total < 0.005 || meanLum < 35) return null
  const padX = Math.max(2, Math.round(sampleW * 0.015))
  const padY = Math.max(2, Math.round(sampleH * 0.015))
  const x0 = Math.max(0, minX - padX)
  const x1 = Math.min(sampleW - 1, maxX + padX)
  const y0 = Math.max(0, minY - padY)
  const y1 = Math.min(sampleH - 1, maxY + padY)
  const scaleX = source.width / sampleW
  const scaleY = source.height / sampleH
  return {
    sx: x0 * scaleX,
    sy: y0 * scaleY,
    sw: (x1 - x0 + 1) * scaleX,
    sh: (y1 - y0 + 1) * scaleY,
  }
}

const FONT_MIN = 14
const FONT_MAX = 28

interface ReaderViewProps {
  bookId: number
  onBack: () => void
}

export function ReaderView({ bookId, onBack }: ReaderViewProps) {
  const book = useLiveQuery(() => hakhamDB.books.get(bookId), [bookId])
  const settings = useLiveQuery(() => hakhamDB.settings.get(1), [])
  // Solo se usa para el botón "Compartir referencia" en Biblias (.md/.pdf).
  const plan = useLiveQuery(() => hakhamDB.biblePlan.orderBy('id').toArray(), [])
  const effective: HakhamSettings = settings ?? DEFAULT_SETTINGS
  const theme = THEMES[effective.theme]

  const [page, setPage] = useState<number | null>(null)
  const pageInitialized = useRef(false)
  const initialScrollRatio = useRef(0)
  const [showSettings, setShowSettings] = useState(false)
  const [showShare, setShowShare] = useState(false)
  const [showIndex, setShowIndex] = useState(false)
  // Sin distracciones: un toque en el contenido muestra/oculta los controles.
  const [controlsVisible, setControlsVisible] = useState(true)

  const [pdfDoc, setPdfDoc] = useState<PdfDocumentProxy | null>(null)
  const [pdfPageCount, setPdfPageCount] = useState<number>(0)
  const [pdfReadyPage, setPdfReadyPage] = useState(0)
  const [pdfError, setPdfError] = useState<string | null>(null)
  const [renderNonce, setRenderNonce] = useState(0)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const lastScrollTopRef = useRef(0)
  const pdfLoadedFor = useRef<number | null>(null)
  const fullscreenRequested = useRef(false)
  const pendingRestore = useRef(true)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingRatio = useRef<number | null>(null)
  const lastTapAtRef = useRef(0)
  const lastSavedRatio = useRef<number | null>(null)

  const isPdf = book?.format === 'pdf'
  const mdSource =
    !isPdf && book && typeof book.content === 'string' ? book.content : null
  const mdPages = useMemo(
    () => (mdSource ? chunkMarkdown(mdSource) : []),
    [mdSource],
  )

  // Índice: el guardado al importar, o se recalcula para libros antiguos.
  const storedChaptersKey = useMemo(
    () => (book?.chapters ? JSON.stringify(book.chapters) : ''),
    [book],
  )
  const chapters = useMemo<BookChapter[]>(() => {
    if (isPdf) return []
    if (storedChaptersKey) {
      return JSON.parse(storedChaptersKey) as BookChapter[]
    }
    return mdSource ? extractMarkdownHeadings(mdSource, mdPages) : []
  }, [isPdf, storedChaptersKey, mdSource, mdPages])

  const totalUnits = isPdf
    ? pdfPageCount || book?.totalUnits || 1
    : mdPages.length || book?.totalUnits || 1

  /** Restaura la posición exacta de scroll guardada (solo al abrir el libro). */
  const restoreScroll = () => {
    const el = scrollRef.current
    if (!el || !pendingRestore.current) return
    const max = el.scrollHeight - el.clientHeight
    const ratio = clamp(initialScrollRatio.current, 0, 1)
    el.scrollTop = max > 0 ? ratio * max : 0
    lastSavedRatio.current = ratio
    pendingRestore.current = false
  }

  // Pantalla completa al abrir (Android/desktop; en iOS Safari no existe
  // requestFullscreen en iPhone y se ignora en silencio). Se sale al volver.
  useEffect(() => {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => void
    }
    try {
      if (!document.fullscreenElement) {
        if (typeof el.requestFullscreen === 'function') {
          el.requestFullscreen()
            .then(() => {
              fullscreenRequested.current = true
            })
            .catch(() => undefined)
        } else if (typeof el.webkitRequestFullscreen === 'function') {
          el.webkitRequestFullscreen()
          fullscreenRequested.current = true
        }
      }
    } catch {
      // Sin permisos de pantalla completa: se lee en modo normal.
    }
    return () => {
      if (fullscreenRequested.current && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined)
      }
      fullscreenRequested.current = false
    }
  }, [])

  // Inicializa la página y el scroll desde el progreso guardado (solo una vez).
  useEffect(() => {
    if (book && !pageInitialized.current) {
      pageInitialized.current = true
      initialScrollRatio.current = clamp(book.scrollRatio ?? 0, 0, 1)
      setPage(clamp(book.currentUnit || 1, 1, Math.max(1, book.totalUnits)))
      // Este es el libro "actual": Hoy debe seguir leyendo este al pulsar Continuar.
      void updateSettings({
        lastOpenedBookId: book.id ?? bookId,
        lastOpenedAt: Date.now(),
      })
    }
  }, [book, bookId])

  // Carga el PDF una sola vez por libro (solo se lee el índice y la página visible).
  useEffect(() => {
    if (!book || book.format !== 'pdf' || !(book.content instanceof Blob)) return
    if (pdfLoadedFor.current === bookId) return
    pdfLoadedFor.current = bookId
    let cancelled = false
    let completed = false
    ;(async () => {
      try {
        const doc = await loadPdfDocument(book.content as Blob)
        if (cancelled) return
        completed = true
        setPdfDoc(doc)
        setPdfPageCount(doc.numPages)
        if (doc.numPages !== book.totalUnits) {
          await hakhamDB.books.update(bookId, { totalUnits: doc.numPages })
        }
      } catch {
        pdfLoadedFor.current = null
        if (!cancelled) setPdfError('No se pudo abrir este PDF.')
      }
    })()
    return () => {
      cancelled = true
      // En StrictMode (dev) el efecto se monta dos veces: si la carga se
      // canceló antes de completar, permitimos reintentarla en el remonte.
      if (!completed && pdfLoadedFor.current === bookId) {
        pdfLoadedFor.current = null
      }
    }
  }, [book, bookId])

  const currentPage = page !== null ? clamp(page, 1, Math.max(1, totalUnits)) : 1
  const percent = totalUnits > 0 ? Math.round((currentPage / totalUnits) * 100) : 0
  const pdfZoom = clamp(effective.pdfZoom ?? 100, 100, 250)
  const pdfTrim = effective.pdfTrimMargins === true
  const setPdfZoom = (z: number) => {
    void updateSettings({ pdfZoom: clamp(Math.round(z / 25) * 25, 100, 250) })
  }

  // Re-renderiza la página del PDF al cambiar de página o al girar la pantalla.
  useEffect(() => {
    const onResize = () => setRenderNonce((n) => n + 1)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (!pdfDoc || !isPdf) return
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    interface PdfRenderTask {
      cancel: () => void
      promise: Promise<unknown>
    }
    let renderTask: PdfRenderTask | null = null

    ;(async () => {
      try {
        const pdfPage = await pdfDoc.getPage(currentPage)
        if (cancelled || !canvas.isConnected) return
        const baseViewport = pdfPage.getViewport({ scale: 1 })
        // Ancho útil completo del contenedor (sin restar márgenes); el zoom
        // multiplica ese ancho (100 % = ajustar al ancho de pantalla).
        // Se mide desde el abuelo (contenedor max-w-md): el padre directo se
        // ensancha con el canvas cuando hay zoom y retroalimentaría el cálculo.
        const fitWidth = Math.max(
          260,
          canvas.parentElement?.parentElement?.clientWidth ??
            canvas.parentElement?.clientWidth ??
            360,
        )
        const zoom = clamp(effective.pdfZoom ?? 100, 100, 250)
        const targetWidth = (fitWidth * zoom) / 100
        const scale = targetWidth / baseViewport.width
        const viewport = pdfPage.getViewport({ scale })
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
        canvas.width = Math.floor(viewport.width * dpr)
        canvas.height = Math.floor(viewport.height * dpr)
        canvas.style.width = `${viewport.width}px`
        canvas.style.height = `${viewport.height}px`
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        renderTask = pdfPage.render({ canvas, viewport }) as unknown as PdfRenderTask
        await renderTask.promise.catch(() => undefined)
        if (cancelled) return
        if (effective.pdfTrimMargins) {
          const crop = computeTrimCrop(canvas)
          if (crop && (crop.sw < canvas.width * 0.98 || crop.sh < canvas.height * 0.98)) {
            const src = document.createElement('canvas')
            src.width = canvas.width
            src.height = canvas.height
            const srcCtx = src.getContext('2d')
            if (srcCtx) {
              srcCtx.drawImage(canvas, 0, 0)
              const cssW = targetWidth
              const cssH = (cssW * crop.sh) / crop.sw
              canvas.width = Math.round(cssW * dpr)
              canvas.height = Math.round(cssH * dpr)
              canvas.style.width = `${cssW}px`
              canvas.style.height = `${cssH}px`
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
              ctx.drawImage(src, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, cssW, cssH)
            }
          }
        }
        setPdfReadyPage(currentPage)
        // Libera los recursos de la página ya dibujada: solo vive un bitmap a la vez,
        // así un PDF de 1.000-2.000 páginas no consume RAM creciente.
        const cleanup = (
          pdfPage as unknown as { cleanup?: () => Promise<unknown> }
        ).cleanup
        if (cleanup) await cleanup.call(pdfPage).catch(() => undefined)
      } catch {
        // Cancelaciones por cambio rápido de página: se ignoran.
      }
    })()

    return () => {
      cancelled = true
      try {
        renderTask?.cancel()
      } catch {
        // La tarea ya terminó.
      }
    }
    // renderNonce fuerza el re-render al cambiar el tamaño.
  }, [pdfDoc, currentPage, isPdf, renderNonce, effective.pdfZoom, effective.pdfTrimMargins])

  const [bookToast, setBookToast] = useState<string | null>(null)

  useEffect(() => {
    if (!bookToast) return
    const timer = setTimeout(() => setBookToast(null), 4500)
    return () => clearTimeout(timer)
  }, [bookToast])

  const goToPage = (next: number) => {
    const clamped = clamp(next, 1, Math.max(1, totalUnits))
    const fromUnit = currentPage
    setPage(clamped)
    pageInitialized.current = true
    // Nueva página: sin restauración de scroll (empieza arriba) y sin
    // guardar el ratio pendiente de la página anterior en esta página.
    pendingRestore.current = false
    pendingRatio.current = null
    lastSavedRatio.current = null
    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
      saveTimer.current = null
    }
    scrollRef.current?.scrollTo({ top: 0 })
    void hakhamDB.books.update(bookId, { currentUnit: clamped, scrollRatio: 0 })
    if (clamped !== fromUnit) {
      void (async () => {
        const res = await recordBookAdvance({
          bookId,
          totalUnits,
          targetDate: book?.targetDate ?? null,
          fromUnit,
          toUnit: clamped,
        })
        if (res.finishedNow) {
          setBookToast(`¡Libro terminado! ${book?.title ?? ''}`)
        } else if (res.creditedDays > res.prevCredited) {
          if (res.creditedDays >= 2) {
            const extra = res.creditedDays - 1
            setBookToast(
              `¡Meta de hoy + ${extra} día${extra === 1 ? '' : 's'} adelantado${extra === 1 ? '' : 's'}!`,
            )
          } else {
            setBookToast(`¡Meta diaria de ${book?.title ?? 'tu libro'} completada!`)
          }
        }
      })()
    }
  }

  // Flechas del teclado (útil en escritorio/tablet): pasar página.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') goToPage(currentPage + 1)
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') goToPage(currentPage - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // goToPage se recrea en cada render con la página actual ya cerrada.
  })

  // Guardado automático de la posición exacta de scroll (con debounce).
  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    // Scroll hacia arriba (incl. rebote elástico de iOS): volver a mostrar la cabecera.
    const currentTop = el.scrollTop
    if (!controlsVisible && lastScrollTopRef.current - currentTop > 8) {
      setControlsVisible(true)
    }
    lastScrollTopRef.current = currentTop
    const max = el.scrollHeight - el.clientHeight
    const ratio = max > 0 ? el.scrollTop / max : 0
    if (lastSavedRatio.current !== null && Math.abs(ratio - lastSavedRatio.current) < 0.01) {
      return
    }
    pendingRatio.current = ratio
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null
      pendingRatio.current = null
      lastSavedRatio.current = ratio
      void hakhamDB.books.update(bookId, { scrollRatio: ratio })
    }, 400)
  }

  // Al salir, vuelca cualquier ratio pendiente que no dio tiempo a guardar.
  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      if (pendingRatio.current !== null) {
        void hakhamDB.books.update(bookId, { scrollRatio: pendingRatio.current })
      }
    }
  }, [bookId])

  const mdHtml = useMemo(() => {
    if (!isPdf) {
      const text = mdPages[currentPage - 1] ?? ''
      if (!text) return ''
      return String(marked.parse(text, { async: false }))
    }
    return ''
  }, [isPdf, mdPages, currentPage])

  // Restaura el scroll guardado tras pintar la página (MD o PDF ya renderizado).
  useEffect(() => {
    if (isPdf) return
    const raf = requestAnimationFrame(() => restoreScroll())
    return () => cancelAnimationFrame(raf)
  }, [isPdf, mdHtml, currentPage])

  useEffect(() => {
    if (!isPdf || pdfReadyPage !== currentPage) return
    const raf = requestAnimationFrame(() => restoreScroll())
    return () => cancelAnimationFrame(raf)
  }, [isPdf, pdfReadyPage, currentPage])

  // Auto-oculta los controles si no se está ajustando nada.
  useEffect(() => {
    if (!controlsVisible || showSettings || showIndex) return
    const timer = setTimeout(() => setControlsVisible(false), 3500)
    return () => clearTimeout(timer)
  }, [controlsVisible, showSettings, showIndex, currentPage])

  const toggleControls = () => {
    const next = !controlsVisible
    setControlsVisible(next)
    if (!next) {
      setShowSettings(false)
      setShowIndex(false)
    }
  }

  // Toque simple: alterna controles. Doble toque en PDF: alterna zoom 100 % ↔ 175 %.
  const handleMainTap = () => {
    if (isPdf) {
      const now = Date.now()
      if (now - lastTapAtRef.current < 300) {
        lastTapAtRef.current = 0
        setPdfZoom(pdfZoom > 100 ? 100 : 175)
        return
      }
      lastTapAtRef.current = now
    }
    toggleControls()
  }

  const adjustFont = (delta: number) => {
    void updateSettings({
      fontSize: clamp(effective.fontSize + delta, FONT_MIN, FONT_MAX),
    })
  }

  const fontFamily =
    effective.fontFamily === 'serif'
      ? 'Merriweather, Georgia, "Times New Roman", serif'
      : 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

  // Capítulo actual: el último encabezado en una página <= actual.
  const currentChapterIndex = useMemo(() => {
    let idx = -1
    chapters.forEach((chapter, i) => {
      if (chapter.page <= currentPage) idx = i
    })
    return idx
  }, [chapters, currentPage])

  if (!book) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#1A1513] text-stone-300">
        <p className="text-base">Cargando el libro…</p>
      </div>
    )
  }

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden"
      style={{ backgroundColor: theme.bg, color: theme.color }}
    >
      {/* Atenuador cálido: velo ámbar sobre toda la pantalla, sin interceptar toques */}
      {effective.warmDimmer > 0 && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-[70]"
          style={{
            backgroundColor: '#92400e',
            opacity: effective.warmDimmer / 100,
            mixBlendMode:
              effective.theme === 'light' || effective.theme === 'sepia'
                ? 'multiply'
                : 'overlay',
          }}
        />
      )}

      {controlsVisible && (
        <header
          className="pt-safe-plus relative z-30 shrink-0 shadow-[0_1px_0_0_rgba(0,0,0,0.06)]"
          style={{ backgroundColor: theme.bg, borderBottom: `1px solid ${theme.border}` }}
        >
          <div className="mx-auto flex h-14 w-full max-w-md items-center gap-1 px-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Volver a la biblioteca"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:opacity-60"
            >
              <ArrowLeft className="h-6 w-6" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate font-serif text-base leading-tight font-semibold">{book.title}</p>
              <p className="truncate text-xs opacity-60">
                {book.author} · Página {currentPage} de {totalUnits} · {percent}%
              </p>
            </div>
            {book.category === 'bible' && (
              <button
                type="button"
                onClick={() => setShowShare(true)}
                aria-label="Compartir referencia"
                title="Compartir referencia"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:opacity-60"
              >
                <Share2 className="h-5 w-5" />
              </button>
            )}
            {!isPdf && (
              <>
                <button
                  type="button"
                  onClick={() => adjustFont(-1)}
                  disabled={effective.fontSize <= FONT_MIN}
                  aria-label="Reducir tamaño de letra"
                  className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold active:opacity-60 disabled:opacity-30"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => adjustFont(1)}
                  disabled={effective.fontSize >= FONT_MAX}
                  aria-label="Aumentar tamaño de letra"
                  className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-lg font-bold active:opacity-60 disabled:opacity-30"
                >
                  A+
                </button>
              </>
            )}
            {!isPdf && chapters.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowIndex((v) => !v)
                  setShowSettings(false)
                }}
                aria-expanded={showIndex}
                aria-label="Índice de capítulos"
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:opacity-60 ${showIndex ? 'bg-amber-500/20' : ''}`}
              >
                <List className="h-6 w-6" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowSettings((v) => !v)
                setShowIndex(false)
              }}
              aria-expanded={showSettings}
              aria-label="Ajustes de lectura"
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:opacity-60 ${showSettings ? 'bg-amber-500/20' : ''}`}
            >
              <Settings className="h-6 w-6" />
            </button>
          </div>

          {showIndex && !isPdf && (
            <div style={{ borderTop: `1px solid ${theme.border}` }}>
              <nav
                className="mx-auto max-h-[45dvh] w-full max-w-md overflow-y-auto px-3 py-2"
                aria-label="Índice de capítulos"
              >
                <p className="px-2 pt-1 pb-2 text-xs font-semibold tracking-widest uppercase opacity-60">
                  Índice · {chapters.length} capítulos
                </p>
                {chapters.map((chapter, i) => (
                  <button
                    key={`${chapter.page}-${i}`}
                    type="button"
                    onClick={() => {
                      goToPage(chapter.page)
                      setShowIndex(false)
                    }}
                    className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-[15px] ${
                      i === currentChapterIndex ? 'bg-amber-500/15 font-semibold' : ''
                    } ${chapter.level === 2 ? 'pl-7 text-sm opacity-80' : ''}`}
                  >
                    <span className="min-w-0 truncate">{chapter.title}</span>
                    <span className="shrink-0 text-xs opacity-60">pág. {chapter.page}</span>
                  </button>
                ))}
              </nav>
            </div>
          )}

          {showSettings && (
            <div
              className="max-h-[calc(100dvh-170px)] overflow-y-auto overscroll-contain"
              style={{ borderTop: `1px solid ${theme.border}` }}
            >
              <div
                className="mx-auto w-full max-w-md space-y-3 px-5 pt-3"
                style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)' }}
              >
                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="warm-dimmer" className="text-xs font-semibold tracking-widest uppercase opacity-60">Atenuador cálido</label>
                    <span className="text-sm font-medium">{effective.warmDimmer}%</span>
                  </div>
                  <input
                    id="warm-dimmer"
                    type="range"
                    min={0}
                    max={60}
                    step={1}
                    value={effective.warmDimmer}
                    onChange={(e) => void updateSettings({ warmDimmer: Number(e.target.value) })}
                    className="mt-1 min-h-8 w-full accent-amber-600"
                  />
                </div>

                <div>
                  <p className="text-xs font-semibold tracking-widest uppercase opacity-60">Tema</p>
                  <div className="mt-1.5 grid grid-cols-4 gap-2">
                    {(Object.keys(THEMES) as ReaderTheme[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => void updateSettings({ theme: key })}
                        className={`min-h-11 rounded-xl border text-sm font-semibold ${effective.theme === key ? 'ring-2 ring-amber-500' : ''}`}
                        style={{
                          backgroundColor: THEMES[key].bg,
                          color: THEMES[key].color,
                          borderColor: THEMES[key].border,
                        }}
                      >
                        {THEMES[key].label}
                      </button>
                    ))}
                  </div>
                </div>

                {!isPdf && (
                  <>
                    <div>
                      <p className="text-xs font-semibold tracking-widest uppercase opacity-60">Fuente</p>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void updateSettings({ fontFamily: 'serif' })}
                          className={`min-h-11 rounded-xl border text-base ${effective.fontFamily === 'serif' ? 'ring-2 ring-amber-500' : ''}`}
                          style={{ borderColor: theme.border, fontFamily: 'Georgia, serif' }}
                        >
                          Serif
                        </button>
                        <button
                          type="button"
                          onClick={() => void updateSettings({ fontFamily: 'sans' })}
                          className={`min-h-11 rounded-xl border text-base ${effective.fontFamily === 'sans' ? 'ring-2 ring-amber-500' : ''}`}
                          style={{ borderColor: theme.border, fontFamily: 'system-ui, sans-serif' }}
                        >
                          Sans
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between">
                        <label htmlFor="font-size" className="text-xs font-semibold tracking-widest uppercase opacity-60">Tamaño de letra</label>
                        <span className="text-sm font-medium">{effective.fontSize}px</span>
                      </div>
                      <input
                        id="font-size"
                        type="range"
                        min={FONT_MIN}
                        max={FONT_MAX}
                        step={1}
                        value={effective.fontSize}
                        onChange={(e) => void updateSettings({ fontSize: Number(e.target.value) })}
                        className="mt-1 min-h-8 w-full accent-amber-600"
                      />
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between">
                        <label htmlFor="line-height" className="text-xs font-semibold tracking-widest uppercase opacity-60">Interlineado</label>
                        <span className="text-sm font-medium">{effective.lineHeight.toFixed(1)}</span>
                      </div>
                      <input
                        id="line-height"
                        type="range"
                        min={1.4}
                        max={2.1}
                        step={0.1}
                        value={effective.lineHeight}
                        onChange={(e) => void updateSettings({ lineHeight: Number(e.target.value) })}
                        className="mt-1 min-h-8 w-full accent-amber-600"
                      />
                    </div>
                  </>
                )}

              </div>
            </div>
          )}
        </header>
      )}

      {!controlsVisible && (
        <button
          type="button"
          aria-label="Mostrar opciones de lectura"
          onClick={() => setControlsVisible(true)}
          className="fixed inset-x-0 top-0 z-30 w-full"
          style={{ height: 'calc(env(safe-area-inset-top, 0px) + 44px)' }}
        />
      )}

      {/* Contenido desplazable: un toque en cualquier parte alterna los controles */}
      <main
        ref={scrollRef}
        onScroll={handleScroll}
        onClick={handleMainTap}
        className={`min-h-0 flex-1 ${isPdf && pdfZoom > 100 ? 'overflow-auto' : 'overflow-y-auto'}`}
        style={{ overscrollBehaviorY: 'contain' }}
      >
        <div
          className={isPdf ? 'mx-auto w-full max-w-md py-5' : 'mx-auto w-full max-w-md px-4 py-5'}
          style={
            controlsVisible
              ? undefined
              : { paddingTop: 'calc(env(safe-area-inset-top, 0px) + 52px)' }
          }
        >
          {isPdf ? (
            <div
              className={pdfZoom > 100 ? 'mx-auto w-max' : 'flex justify-center'}
              style={{ filter: PDF_FILTERS[effective.theme] }}
            >
              {pdfError ? (
                <p className="py-10 text-center opacity-70">{pdfError}</p>
              ) : (
                <canvas ref={canvasRef} className="h-auto rounded-lg bg-white shadow-lg" />
              )}
            </div>
          ) : (
            <article
              className="relative rounded-3xl px-5 py-6"
              style={{
                fontFamily,
                fontSize: effective.fontSize,
                lineHeight: effective.lineHeight,
                border: `1px solid ${theme.border}`,
              }}
            >
              {mdHtml ? (
                <div className="reader-content" dangerouslySetInnerHTML={{ __html: mdHtml }} />
              ) : (
                <p className="opacity-60">Este libro no tiene contenido legible.</p>
              )}
            </article>
          )}
        </div>
      </main>

      {controlsVisible && (
        <footer
          className="pb-safe relative z-30 shrink-0"
          style={{ backgroundColor: theme.bg, borderTop: `1px solid ${theme.border}` }}
        >
          <div className="mx-auto w-full max-w-md px-4 py-3">
            {isPdf && (
              <div className="mb-2 flex items-center justify-center gap-1.5">
                <button
                  type="button"
                  disabled={pdfZoom <= 100}
                  onClick={() => setPdfZoom(pdfZoom - 25)}
                  aria-label="Reducir zoom"
                  className="flex h-11 w-11 items-center justify-center rounded-full border disabled:opacity-35"
                  style={{ borderColor: theme.border }}
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="w-12 shrink-0 text-center text-sm font-semibold">{pdfZoom} %</span>
                <button
                  type="button"
                  onClick={() => setPdfZoom(100)}
                  aria-pressed={pdfZoom === 100}
                  className={`min-h-11 rounded-full border px-3.5 text-[13px] font-semibold ${
                    pdfZoom === 100 ? 'bg-amber-500/20 ring-1 ring-amber-500' : ''
                  }`}
                  style={{ borderColor: theme.border }}
                >
                  Ajustar al ancho
                </button>
                <button
                  type="button"
                  disabled={pdfZoom >= 250}
                  onClick={() => setPdfZoom(pdfZoom + 25)}
                  aria-label="Aumentar zoom"
                  className="flex h-11 w-11 items-center justify-center rounded-full border disabled:opacity-35"
                  style={{ borderColor: theme.border }}
                >
                  <Plus className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-pressed={pdfTrim}
                  aria-label="Recortar márgenes blancos"
                  title="Recortar márgenes blancos"
                  onClick={() => void updateSettings({ pdfTrimMargins: !pdfTrim })}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border ${
                    pdfTrim ? 'bg-amber-500/20 ring-1 ring-amber-500' : ''
                  }`}
                  style={{ borderColor: theme.border }}
                >
                  <Crop className="h-5 w-5" />
                </button>
              </div>
            )}
            <input
              type="range"
              min={1}
              max={Math.max(1, totalUnits)}
              step={1}
              value={currentPage}
              onChange={(e) => goToPage(Number(e.target.value))}
              aria-label="Ir a la página"
              className="min-h-8 w-full accent-amber-600"
            />
            <div className="mt-1 flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
                className="flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl border text-base font-semibold disabled:opacity-35"
                style={{ borderColor: theme.border }}
              >
                <ChevronLeft className="h-5 w-5" />
                Anterior
              </button>
              <span className="w-28 shrink-0 text-center text-sm font-medium opacity-70">
                {currentPage} / {totalUnits} · {percent}%
              </span>
              <button
                type="button"
                disabled={currentPage >= totalUnits}
                onClick={() => goToPage(currentPage + 1)}
                className="flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl border text-base font-semibold disabled:opacity-35"
                style={{ borderColor: theme.border }}
              >
                Siguiente
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        </footer>
      )}

      {bookToast && (
        <div
          className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4"
          style={{
            bottom: controlsVisible
              ? 'calc(6.5rem + env(safe-area-inset-bottom))'
              : 'calc(1rem + env(safe-area-inset-bottom))',
          }}
          role="status"
        >
          <div className="flex max-w-md items-center gap-2 rounded-full bg-emerald-700 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-xl">
            <Check className="h-4 w-4 shrink-0" />
            {bookToast}
          </div>
        </div>
      )}

      {showShare && book.category === 'bible' && (
        <BibleShareModal
          entry={{
            text: (() => {
              const today = plan ? getTodayEntry(plan) : undefined
              return today ? today.passages.join(' · ') : book.title
            })(),
            referenceLabel: (() => {
              const today = plan ? getTodayEntry(plan) : undefined
              return today ? today.dateLabel : book.title
            })(),
            versionShortName:
              book.author && book.author !== 'Desconocido' ? book.author : '',
          }}
          initialTheme={effective.theme}
          onClose={() => setShowShare(false)}
        />
      )}
    </div>
  )
}
