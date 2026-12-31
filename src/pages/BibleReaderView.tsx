import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eraser,
  MessageSquarePlus,
  Settings,
  Share2,
  Sparkles,
  StickyNote,
  X,
} from 'lucide-react'
import {
  hakhamDB,
  DEFAULT_SETTINGS,
  updateSettings,
  type HakhamSettings,
  type ReaderTheme,
} from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_LIST,
  buildReferenceLabel,
  deleteVerseNote,
  highlightByVerse,
  removeVersesFromHighlights,
  saveHighlight,
} from '../lib/highlights'
import { VerseNoteEditor } from '../components/VerseNoteEditor'
import type { HighlightColor } from '../db/hakhamDB'
import { BibleShareModal, type BibleShareEntry } from '../components/BibleShareModal'
import {
  evaluateBibleAutoComplete,
  saveChapterProgress,
} from '../lib/bibleAutoComplete'
import { awardNote } from '../services/rewards'

const THEMES: Record<
  ReaderTheme,
  { label: string; bg: string; color: string; border: string }
> = {
  light: { label: 'Blanco', bg: '#ffffff', color: '#1A1513', border: '#e7e5e4' },
  sepia: { label: 'Sepia', bg: '#EFE5D3', color: '#44403c', border: '#e5d9bd' },
  charcoal: { label: 'Carbón', bg: '#222222', color: '#d4d4d4', border: '#3f3f46' },
  oled: { label: 'OLED', bg: '#000000', color: '#a3a3a3', border: '#27272a' },
}

interface BibleReaderViewProps {
  textId: number
  initialBookId?: number
  initialChapter?: number
  onBack: () => void
}

export function BibleReaderView({
  textId,
  initialBookId,
  initialChapter,
  onBack,
}: BibleReaderViewProps) {
  const [activeTextId, setActiveTextId] = useState(textId)
  const allTexts = useLiveQuery(() => hakhamDB.bibleTexts.toArray(), [])
  const text = useLiveQuery(() => hakhamDB.bibleTexts.get(activeTextId), [activeTextId])
  const settings = useLiveQuery(() => hakhamDB.settings.get(1), [])
  const effective: HakhamSettings = settings ?? DEFAULT_SETTINGS
  const theme = THEMES[effective.theme]

  const [bookId, setBookId] = useState<number>(initialBookId ?? 1)
  const [chapter, setChapter] = useState<number>(initialChapter ?? 1)
  const [selection, setSelection] = useState<number[]>([])
  const [showSettings, setShowSettings] = useState(false)
  // Modo lectura inmersivo: la cabecera se oculta sola; un toque en el contenido la alterna.
  const [controlsVisible, setControlsVisible] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const [shareEntry, setShareEntry] = useState<BibleShareEntry | null>(null)
  const [noteOpen, setNoteOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const lastScrollTopRef = useRef(0)
  const verseRefs = useRef(new Map<number, HTMLButtonElement>())
  const chapterStartRef = useRef(0)
  const reachedEndRef = useRef(false)
  const completedRef = useRef(false)
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const chapterRecord = useLiveQuery(
    () => hakhamDB.bibleChapters.get(`${activeTextId}:${bookId}:${chapter}`),
    [activeTextId, bookId, chapter],
  )
  const highlights = useLiveQuery(
    () =>
      hakhamDB.bibleHighlights
        .where('[bookId+chapter]')
        .equals([bookId, chapter])
        .toArray(),
    [bookId, chapter],
  )

  const byVerse = useMemo(
    () => highlightByVerse(highlights ?? []),
    [highlights],
  )
  const selectedSorted = useMemo(
    () => [...selection].sort((a, b) => a - b),
    [selection],
  )
  const bookName = chapterRecord?.bookName ?? text?.booksIndex.find((b) => b.bookId === bookId)?.bookName ?? `Libro ${bookId}`
  const verses = chapterRecord?.verses ?? []
  const hasSavedInSelection = selectedSorted.some((v) => byVerse.has(v))
  const existingForSelection = selectedSorted
    .map((v) => byVerse.get(v))
    .find((h) => h !== undefined)

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 2200)
    return () => clearTimeout(timer)
  }, [notice])

  // Esta versión queda como Biblia activa para "Leer ahora" en Hoy.
  useEffect(() => {
    if (settings && settings.activeBibleTextId !== activeTextId) {
      void updateSettings({ activeBibleTextId: activeTextId })
    }
  }, [settings, activeTextId])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4500)
    return () => clearTimeout(timer)
  }, [toast])

  // Auto-oculta la cabecera si no se está ajustando nada (se reinicia al cambiar de capítulo/selección).
  useEffect(() => {
    if (!controlsVisible || showSettings) return
    const timer = setTimeout(() => setControlsVisible(false), 3500)
    return () => clearTimeout(timer)
  }, [controlsVisible, showSettings, activeTextId, bookId, chapter, selectedSorted.length])

  const toggleControls = () => {
    const next = !controlsVisible
    setControlsVisible(next)
    if (!next) setShowSettings(false)
  }

  const handleContentTap = (e: MouseEvent) => {
    // Tocar un versículo selecciona versículos; tocar el resto alterna la cabecera.
    if ((e.target as HTMLElement).closest('[data-verse]')) return
    toggleControls()
  }

  // Nueva sesión de lectura al cambiar de capítulo.
  useEffect(() => {
    chapterStartRef.current = Date.now()
    reachedEndRef.current = false
    completedRef.current = false
    if (completeTimerRef.current) {
      clearTimeout(completeTimerRef.current)
      completeTimerRef.current = null
    }
  }, [activeTextId, bookId, chapter])

  useEffect(() => {
    return () => {
      if (completeTimerRef.current) clearTimeout(completeTimerRef.current)
    }
  }, [])



  const toggleVerse = (verse: number) => {
    setSelection((prev) =>
      prev.includes(verse) ? prev.filter((v) => v !== verse) : [...prev, verse],
    )
  }

  /**
   * Criterio de capítulo leído: llegar al final (scroll ≥90 % o último
   * versículo visible) habiendo permanecido ≥5 s, o avanzar explícitamente
   * con "Siguiente capítulo" desde el final. Abrir y cerrar no cuenta.
   */
  const maybeCompleteChapter = async (explicit: boolean) => {
    if (completedRef.current) return
    if (!explicit && !reachedEndRef.current) return
    const dwellSeconds = (Date.now() - chapterStartRef.current) / 1000
    if (!explicit && dwellSeconds < 5) {
      if (!completeTimerRef.current) {
        completeTimerRef.current = setTimeout(
          () => {
            completeTimerRef.current = null
            void maybeCompleteChapter(false)
          },
          (5 - dwellSeconds) * 1000 + 150,
        )
      }
      return
    }
    completedRef.current = true
    const allVerses = verses
      .map((_, i) => i + 1)
      .filter((n) => Boolean(verses[n - 1]))
    await saveChapterProgress(activeTextId, bookId, chapter, allVerses)
    const marked = await evaluateBibleAutoComplete(activeTextId)
    if (marked.length > 0) {
      const labels = marked.map((d) => d.dateLabel)
      setToast(
        labels.length === 1
          ? `¡${labels[0]} completado automáticamente!`
          : `¡${labels.join(' y ')} completados!`,
      )
    }
  }

  // Último versículo visible (IntersectionObserver) = llegó al final.
  useEffect(() => {
    const root = scrollRef.current
    if (!chapterRecord || !root) return
    const lastVerse = chapterRecord.verses.length
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const verseNumber = Number(
            (entry.target as HTMLElement).dataset.verse ?? 0,
          )
          if (verseNumber === lastVerse && lastVerse > 0) {
            reachedEndRef.current = true
            void maybeCompleteChapter(false)
          }
        }
      },
      { root, threshold: 0.4 },
    )
    verseRefs.current.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
    // maybeCompleteChapter se recrea por render; el efecto se re-suscribe al cambiar capítulo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterRecord, bookId, chapter])

  const handleReaderScroll = () => {
    const el = scrollRef.current
    if (!el) return
    // Scroll hacia arriba (incl. rebote elástico de iOS): volver a mostrar la cabecera.
    const currentTop = el.scrollTop
    if (!controlsVisible && lastScrollTopRef.current - currentTop > 8) {
      setControlsVisible(true)
    }
    lastScrollTopRef.current = currentTop
    const max = el.scrollHeight - el.clientHeight
    if (max > 0 && el.scrollTop / max >= 0.9) {
      reachedEndRef.current = true
      void maybeCompleteChapter(false)
    }
  }

  const selectedText = () =>
    selectedSorted.map((v) => verses[v - 1] ?? '').filter(Boolean).join(' ')

  const selectionReference = () =>
    buildReferenceLabel(bookName, chapter, selectedSorted)

  const applyColor = async (color: (typeof HIGHLIGHT_COLOR_LIST)[number]) => {
    if (!text || selectedSorted.length === 0) return
    await saveHighlight({
      bookId,
      bookName,
      chapter,
      verses: selectedSorted,
      text: selectedText(),
      versionId: text.versionId,
      versionShortName: text.shortName,
      color,
    })
    setSelection([])
    setNotice('Resaltado guardado')
  }

  const clearSaved = async () => {
    await removeVersesFromHighlights(bookId, chapter, selectedSorted, (v) =>
      verses[v - 1] ?? '',
    )
    setSelection([])
    setNotice('Resaltado quitado')
  }

  const handleSaveNote = async (note: string, color: HighlightColor | null) => {
    if (!text || selectedSorted.length === 0) return
    await saveHighlight({
      bookId,
      bookName,
      chapter,
      verses: selectedSorted,
      text: selectedText(),
      versionId: text.versionId,
      versionShortName: text.shortName,
      color,
      note,
    })
    setNoteOpen(false)
    setSelection([])
    setNotice(note ? 'Nota guardada' : 'Resaltado guardado')
    if (note.trim().length > 0) {
      await awardNote().catch(() => undefined)
    }
  }

  const handleDeleteNote = async () => {
    if (existingForSelection?.id === undefined) return
    await deleteVerseNote(existingForSelection.id)
    setNoteOpen(false)
    setSelection([])
    setNotice('Nota eliminada')
  }

  const copySelection = async () => {
    if (!text) return
    const composed = `"${selectedText()}" — ${selectionReference()} (${text.shortName})`
    try {
      await navigator.clipboard.writeText(composed)
      setNotice('Copiado')
    } catch {
      setNotice('No se pudo copiar')
    }
  }

  const openShare = () => {
    if (!text) return
    setShareEntry({
      text: selectedText(),
      referenceLabel: selectionReference(),
      versionShortName: text.shortName,
    })
  }

  const fontFamily =
    effective.fontFamily === 'serif'
      ? 'Merriweather, Georgia, "Times New Roman", serif'
      : 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

  const booksIndexNow = text?.booksIndex ?? []
  const currentBookIdx = booksIndexNow.findIndex((b) => b.bookId === bookId)
  const isFirstChapter = currentBookIdx <= 0 && chapter <= 1
  const isLastChapter =
    currentBookIdx >= 0 &&
    currentBookIdx === booksIndexNow.length - 1 &&
    chapter >= (booksIndexNow[currentBookIdx]?.chapters ?? 1)

  const goToChapter = (nextBookId: number, nextChapter: number) => {
    setBookId(nextBookId)
    setChapter(nextChapter)
    setSelection([])
    scrollRef.current?.scrollTo({ top: 0 })
  }

  const handleNextChapter = async () => {
    await maybeCompleteChapter(true)
    if (isLastChapter || currentBookIdx < 0) return
    const currentBook = booksIndexNow[currentBookIdx]
    if (chapter < currentBook.chapters) {
      goToChapter(bookId, chapter + 1)
    } else {
      const nextBook = booksIndexNow[currentBookIdx + 1]
      if (nextBook) goToChapter(nextBook.bookId, 1)
    }
  }

  const handlePrevChapter = () => {
    void maybeCompleteChapter(false)
    if (isFirstChapter || currentBookIdx < 0) return
    if (chapter > 1) {
      goToChapter(bookId, chapter - 1)
    } else {
      const prevBook = booksIndexNow[currentBookIdx - 1]
      if (prevBook) goToChapter(prevBook.bookId, prevBook.chapters)
    }
  }

  if (!text) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#1A1513] text-stone-300">
        <p className="text-base">Cargando la Biblia…</p>
      </div>
    )
  }

  const booksIndex = text.booksIndex
  const chapterCount =
    booksIndex.find((b) => b.bookId === bookId)?.chapters ?? 1

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden"
      style={{ backgroundColor: theme.bg, color: theme.color }}
    >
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
            aria-label="Volver a Biblia"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:opacity-60"
          >
            <ArrowLeft className="h-6 w-6" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif text-base leading-tight font-semibold">
              {text.shortName} · {bookName} {chapter}
            </p>
            <p className="truncate text-xs opacity-60">
              {text.name}
              {selectedSorted.length > 0
                ? ` · ${selectedSorted.length} seleccionado${selectedSorted.length === 1 ? '' : 's'}`
                : ' · toca versículos para seleccionarlos'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            aria-expanded={showSettings}
            aria-label="Ajustes de lectura"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:opacity-60 ${showSettings ? 'bg-amber-500/20' : ''}`}
          >
            <Settings className="h-6 w-6" />
          </button>
        </div>

        <div
          className="mx-auto w-full max-w-md space-y-2 px-4 pt-1 pb-3"
          style={{ borderTop: `1px solid ${theme.border}` }}
        >
          <label className="sr-only" htmlFor="bible-version-select">Versión de la Biblia</label>
          <select
            id="bible-version-select"
            value={activeTextId}
            onChange={(e) => {
              const nextId = Number(e.target.value)
              const nextText = (allTexts ?? []).find((t) => t.id === nextId)
              setActiveTextId(nextId)
              setSelection([])
              if (nextText) {
                const book = nextText.booksIndex.find((b) => b.bookId === bookId)
                if (!book) {
                  setBookId(1)
                  setChapter(1)
                } else if (chapter > book.chapters) {
                  setChapter(book.chapters)
                }
              }
              scrollRef.current?.scrollTo({ top: 0 })
            }}
            className="min-h-11 w-full rounded-xl border px-3 text-base font-medium"
            style={{ backgroundColor: theme.bg, color: theme.color, borderColor: theme.border }}
          >
            {(allTexts ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.shortName} · {t.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-[1fr_auto] gap-2">
          <label className="sr-only" htmlFor="bible-book-select">Libro</label>
          <select
            id="bible-book-select"
            value={bookId}
            onChange={(e) => {
              setBookId(Number(e.target.value))
              setChapter(1)
              setSelection([])
            }}
            className="min-h-11 w-full rounded-xl border px-3 text-base"
            style={{ backgroundColor: theme.bg, color: theme.color, borderColor: theme.border }}
          >
            {booksIndex.map((b) => (
              <option key={b.bookId} value={b.bookId}>
                {b.bookId}. {b.bookName}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="bible-chapter-select">Capítulo</label>
          <select
            id="bible-chapter-select"
            value={chapter}
            onChange={(e) => {
              setChapter(Number(e.target.value))
              setSelection([])
            }}
            className="min-h-11 w-28 rounded-xl border px-3 text-base"
            style={{ backgroundColor: theme.bg, color: theme.color, borderColor: theme.border }}
          >
            {Array.from({ length: chapterCount }, (_, i) => i + 1).map((c) => (
              <option key={c} value={c}>
                Cap. {c}
              </option>
            ))}
          </select>
          </div>
        </div>

        {showSettings && (
          <div
            className="max-h-[calc(100dvh-190px)] overflow-y-auto overscroll-contain"
            style={{ borderTop: `1px solid ${theme.border}` }}
          >
            <div
              className="mx-auto w-full max-w-md space-y-3 px-5 pt-3"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)' }}
            >
              <div>
                <div className="flex items-baseline justify-between">
                  <label htmlFor="bible-warm" className="text-xs font-semibold tracking-widest uppercase opacity-60">Atenuador cálido</label>
                  <span className="text-sm font-medium">{effective.warmDimmer}%</span>
                </div>
                <input
                  id="bible-warm"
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
                  <label htmlFor="bible-font-size" className="text-xs font-semibold tracking-widest uppercase opacity-60">Tamaño de letra</label>
                  <span className="text-sm font-medium">{effective.fontSize}px</span>
                </div>
                <input
                  id="bible-font-size"
                  type="range"
                  min={14}
                  max={28}
                  step={1}
                  value={effective.fontSize}
                  onChange={(e) => void updateSettings({ fontSize: Number(e.target.value) })}
                  className="mt-1 min-h-8 w-full accent-amber-600"
                />
              </div>

              <div>
                <div className="flex items-baseline justify-between">
                  <label htmlFor="bible-line-height" className="text-xs font-semibold tracking-widest uppercase opacity-60">Interlineado</label>
                  <span className="text-sm font-medium">{effective.lineHeight.toFixed(1)}</span>
                </div>
                <input
                  id="bible-line-height"
                  type="range"
                  min={1.4}
                  max={2.1}
                  step={0.1}
                  value={effective.lineHeight}
                  onChange={(e) => void updateSettings({ lineHeight: Number(e.target.value) })}
                  className="mt-1 min-h-8 w-full accent-amber-600"
                />
              </div>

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

      <main
        ref={scrollRef}
        onScroll={handleReaderScroll}
        onClick={handleContentTap}
        className="min-h-0 flex-1 overflow-y-auto"
        style={{ overscrollBehaviorY: 'contain' }}
      >
        <div
          className="mx-auto w-full max-w-md px-3 py-4"
          style={{
            paddingBottom: selectedSorted.length > 0 ? 190 : 40,
            // Sin cabecera, el primer versículo queda bajo la isla dinámica:
            paddingTop: controlsVisible
              ? undefined
              : 'calc(env(safe-area-inset-top, 0px) + 52px)',
          }}
        >
          <h2 className="px-2 pb-3 text-center font-serif text-lg font-semibold">
            {bookName} {chapter}
          </h2>
          {!chapterRecord ? (
            <p className="py-10 text-center opacity-60">Cargando el capítulo…</p>
          ) : (
            <div
              style={{
                fontFamily,
                fontSize: effective.fontSize,
                lineHeight: effective.lineHeight,
              }}
            >
              {verses.map((verseText, i) => {
                const verseNumber = i + 1
                if (!verseText) return null
                const saved = byVerse.get(verseNumber)
                const selected = selection.includes(verseNumber)
                return (
                  <div key={verseNumber}>
                    <button
                      ref={(el) => {
                        if (el) verseRefs.current.set(verseNumber, el)
                        else verseRefs.current.delete(verseNumber)
                      }}
                      data-verse={verseNumber}
                      type="button"
                      onClick={() => toggleVerse(verseNumber)}
                      aria-pressed={selected}
                      aria-label={`Versículo ${verseNumber}`}
                      className="block w-full rounded-lg px-2.5 py-1.5 text-left transition-colors"
                      style={{
                        backgroundColor: saved?.color
                          ? HIGHLIGHT_COLORS[saved.color].bg
                          : selected
                            ? 'rgba(127, 127, 127, 0.18)'
                            : 'transparent',
                        boxShadow: selected ? 'inset 0 0 0 2px #d97706' : undefined,
                      }}
                    >
                      <sup className="mr-1.5 font-sans text-[0.62em] font-bold" style={{ color: '#d97706' }}>
                        {verseNumber}
                        {saved?.note && (
                          <span
                            aria-hidden
                            className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-500 align-middle"
                          />
                        )}
                      </sup>
                      {verseText}
                    </button>
                    {saved?.note && (
                      <button
                        type="button"
                        data-verse={saved.verses[0]}
                        onClick={() => {
                          setSelection(saved.verses)
                          setNoteOpen(true)
                        }}
                        aria-label={`Nota en ${saved.referenceLabel}: editar`}
                        className="mt-0.5 mb-1 ml-3 block w-[calc(100%-0.75rem)] border-l-2 py-1 pr-2 pl-3 text-left"
                        style={{
                          borderColor: saved.color
                            ? HIGHLIGHT_COLORS[saved.color].hex
                            : '#d97706',
                          backgroundColor: saved.color
                            ? `${HIGHLIGHT_COLORS[saved.color].hex}14`
                            : 'rgba(217, 119, 6, 0.08)',
                        }}
                      >
                        <span
                          className="flex items-center gap-1 text-[11px] font-bold tracking-wide uppercase"
                          style={{
                            color: saved.color
                              ? HIGHLIGHT_COLORS[saved.color].hex
                              : '#b45309',
                          }}
                        >
                          <StickyNote className="h-3.5 w-3.5" />
                          Nota
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-[0.82em] leading-snug opacity-90">
                          {saved.note}
                        </span>
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {chapterRecord && (
            <div className="mt-8 flex gap-2 px-1">
              <button
                type="button"
                disabled={isFirstChapter}
                onClick={handlePrevChapter}
                className="flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl border text-base font-semibold disabled:opacity-35"
                style={{ borderColor: theme.border }}
              >
                <ChevronLeft className="h-5 w-5" />
                Capítulo anterior
              </button>
              <button
                type="button"
                disabled={isLastChapter}
                onClick={() => void handleNextChapter()}
                className="flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl bg-amber-500 text-base font-bold text-stone-900 active:bg-amber-400 disabled:opacity-35"
              >
                Siguiente capítulo
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>
      </main>

      {toast && (
        <div
          className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4"
          style={{ top: 'calc(env(safe-area-inset-top) + 4.5rem)' }}
          role="status"
        >
          <div className="flex max-w-md items-center gap-2 rounded-full bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xl">
            <Sparkles className="h-4 w-4 shrink-0" />
            {toast}
          </div>
        </div>
      )}

      {selectedSorted.length > 0 && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-40">
          <div className="mx-auto w-full max-w-md px-3 pb-3">
            <div className="rounded-3xl bg-[#1A1513] p-2.5 text-white shadow-2xl">
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span className="px-1.5 text-xs font-semibold text-stone-300">
                  {notice ?? `${selectedSorted.length} versículo${selectedSorted.length === 1 ? '' : 's'}`}
                </span>
                <button
                  type="button"
                  onClick={() => setSelection([])}
                  className="flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-stone-200 active:bg-stone-800"
                >
                  <X className="h-4 w-4" />
                  Limpiar
                </button>
                {HIGHLIGHT_COLOR_LIST.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => void applyColor(color)}
                    aria-label={`Resaltar ${HIGHLIGHT_COLORS[color].label}`}
                    title={HIGHLIGHT_COLORS[color].label}
                    className="h-10 w-10 rounded-full border-2 border-white/40 active:scale-95"
                    style={{ backgroundColor: HIGHLIGHT_COLORS[color].hex }}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => setNoteOpen(true)}
                  className="flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-amber-200 active:bg-stone-800"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  Nota
                </button>
                {hasSavedInSelection && (
                  <button
                    type="button"
                    onClick={() => void clearSaved()}
                    className="flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-red-200 active:bg-stone-800"
                  >
                    <Eraser className="h-4 w-4" />
                    Quitar resaltado
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void copySelection()}
                  className="flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-stone-100 active:bg-stone-800"
                >
                  <Copy className="h-4 w-4" />
                  Copiar
                </button>
                <button
                  type="button"
                  onClick={openShare}
                  className="flex min-h-11 items-center gap-1 rounded-full bg-amber-500 px-3.5 text-sm font-bold text-stone-900 active:bg-amber-400"
                >
                  <Share2 className="h-4 w-4" />
                  Compartir
                </button>
              </div>
              {notice === 'Copiado' && (
                <p className="mt-1 flex items-center justify-center gap-1 text-center text-xs font-semibold text-emerald-300">
                  <Check className="h-3.5 w-3.5" /> Copiado
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {noteOpen && (
        <VerseNoteEditor
          key={`${activeTextId}:${bookId}:${chapter}:${selectedSorted.join('-')}:${existingForSelection?.id ?? 'new'}`}
          referenceLabel={selectionReference()}
          initialNote={existingForSelection?.note ?? ''}
          initialColor={existingForSelection?.color ?? null}
          hasNote={Boolean(existingForSelection?.note)}
          themeBg={theme.bg}
          themeColor={theme.color}
          themeBorder={theme.border}
          onClose={() => setNoteOpen(false)}
          onSave={handleSaveNote}
          onDeleteNote={handleDeleteNote}
        />
      )}

      {shareEntry && (
        <BibleShareModal
          entry={shareEntry}
          initialTheme={effective.theme}
          onClose={() => setShareEntry(null)}
        />
      )}
    </div>
  )
}
