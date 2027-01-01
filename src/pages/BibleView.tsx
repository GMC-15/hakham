import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  FileUp,
  NotebookPen,
  Search,
  Share2,
  ShieldCheck,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react'
import {
  hakhamDB,
  updateSettings,
  type BibleHighlight,
  type BiblePlanDay,
  type HighlightColor,
} from '../db/hakhamDB'
import {
  importFullYearPlan,
  parseFullYearPlanJson,
} from '../data/chronologicalPlan'
import { parseStructuredBibleJson, type ParsedStructuredBible } from '../lib/bibleTextParser'
import { importParsedStructuredBible } from '../lib/structuredBible'
import { markDayManual } from '../lib/bibleAutoComplete'
import { READING_PLANS, type ReadingPlanDef } from '../lib/readingPlans'
import { buildMarkdownParts, defaultTargetDate } from '../lib/reading'
import {
  fetchCatalog,
  downloadCatalogEntry,
  type CatalogEntry,
} from '../services/bibleCatalog'
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_LIST,
  deleteVerseNote,
} from '../lib/highlights'
import { VerseNoteEditor } from '../components/VerseNoteEditor'
import { BibleShareModal, type BibleShareEntry } from '../components/BibleShareModal'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { localizePlanDay } from '../lib/planPresentation'
import { activeLang } from '../i18n/format'
import { rememberBibleForLang } from '../services/biblePreload'
import { useRoleMode } from '../utils/roleMode'
import type { TabId } from '../components/Layout/BottomNav'

type DayFilter = 'all' | 'pending' | 'completed'
export type BibleSubtab = 'plan' | 'bibles' | 'highlights'
type ColorFilter = 'all' | 'with-note' | HighlightColor

const FILTERS: Array<{ id: DayFilter; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'pending', label: 'Pendientes' },
  { id: 'completed', label: 'Completados' },
]

function DayNotesEditor({ day }: { day: BiblePlanDay }) {
  const [draft, setDraft] = useState(day.notes)
  const [saved, setSaved] = useState(false)

  const save = async () => {
    await hakhamDB.biblePlan.update(day.id, { notes: draft })
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="border-t border-stone-100 px-4 pt-3 pb-4">
      <label
        htmlFor={`notes-${day.id}`}
        className="flex items-center gap-1.5 text-xs font-semibold text-stone-500 uppercase"
      >
        <NotebookPen className="h-4 w-4 text-amber-700" />
        Nota rápida del día
      </label>
      <textarea
        id={`notes-${day.id}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={3}
        placeholder="Una frase: observación, pregunta o oración…"
        className="mt-2 w-full resize-y rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-base text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
      />
      <button
        type="button"
        onClick={() => void save()}
        className="mt-2 min-h-11 rounded-xl bg-[#1A1513] px-5 text-sm font-semibold text-white active:bg-stone-800"
      >
        {saved ? 'Guardado' : 'Guardar notas'}
      </button>
    </div>
  )
}

interface BibleViewProps {
  onOpenBook: (bookId: number) => void
  onNavigate: (tab: TabId) => void
  onOpenStructuredBible: (textId: number, bookId?: number, chapter?: number) => void
  subtab: BibleSubtab
  onSubtabChange: (tab: BibleSubtab) => void
  importHint: boolean
  onCloseImportHint: () => void
}

export function BibleView({
  onOpenBook,
  onNavigate,
  onOpenStructuredBible,
  subtab,
  onSubtabChange,
  importHint,
  onCloseImportHint,
}: BibleViewProps) {
  const { t } = useTranslation()
  const { isAdmin } = useRoleMode()
  const plan = useLiveQuery(() => hakhamDB.biblePlan.orderBy('id').toArray(), [])
  const bibleBooks = useLiveQuery(
    () => hakhamDB.books.where('category').equals('bible').toArray(),
    [],
  )
  const structuredTexts = useLiveQuery(() => hakhamDB.bibleTexts.toArray(), [])
  const allHighlights = useLiveQuery(() => hakhamDB.bibleHighlights.toArray(), [])
  const settings = useLiveQuery(() => hakhamDB.settings.get(1), [])

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<DayFilter>('all')
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [isError, setIsError] = useState(false)
  const [colorFilter, setColorFilter] = useState<ColorFilter>('all')
  const [confirmDeleteHighlightId, setConfirmDeleteHighlightId] = useState<number | null>(null)
  const [shareEntry, setShareEntry] = useState<BibleShareEntry | null>(null)
  const [editingHighlight, setEditingHighlight] = useState<BibleHighlight | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const setSubtab = onSubtabChange

  // --- Catálogo descargable (usuario) ---
  const [catalogEntries, setCatalogEntries] = useState<CatalogEntry[]>([])
  const [catalogSettled, setCatalogSettled] = useState(false)
  const [catalogNotice, setCatalogNotice] = useState<string | null>(null)
  const [catalogQuery, setCatalogQuery] = useState('')
  const [langFilter, setLangFilter] = useState('es')
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null)
  const [downloadProgress, setDownloadProgress] = useState<{
    fraction: number | null
    loadedBytes: number
  } | null>(null)
  const [catalogStatus, setCatalogStatus] = useState<string | null>(null)
  const [catalogStatusError, setCatalogStatusError] = useState(false)
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null)

  // --- Panel administrador ---
  const [structuredPreview, setStructuredPreview] = useState<{
    parsed: ParsedStructuredBible
    fileName: string
  } | null>(null)
  const [structuredBusy, setStructuredBusy] = useState(false)
  const [structuredStatus, setStructuredStatus] = useState<string | null>(null)
  const [structuredError, setStructuredError] = useState(false)
  const structuredFileRef = useRef<HTMLInputElement>(null)
  const adminPlanFileRef = useRef<HTMLInputElement>(null)
  const [adminBibleFile, setAdminBibleFile] = useState<File | null>(null)
  const [adminBibleInfo, setAdminBibleInfo] = useState<string | null>(null)
  const [adminBibleTitle, setAdminBibleTitle] = useState('')
  const [adminBibleAuthor, setAdminBibleAuthor] = useState('')
  const [adminBibleStatus, setAdminBibleStatus] = useState<string | null>(null)
  const [adminBibleError, setAdminBibleError] = useState(false)
  const [adminBibleBusy, setAdminBibleBusy] = useState(false)
  const adminBibleFileRef = useRef<HTMLInputElement>(null)
  const [catalogTextId, setCatalogTextId] = useState<string>('')
  const [catalogEntryPreview, setCatalogEntryPreview] = useState<string | null>(null)
  const [confirmPlanId, setConfirmPlanId] = useState<string | null>(null)
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null)
  const [activatingPlanId, setActivatingPlanId] = useState<string | null>(null)
  const [planCatalogStatus, setPlanCatalogStatus] = useState<string | null>(null)

  useEffect(() => {
    if (subtab !== 'bibles') return
    let cancelled = false
    fetchCatalog()
      .then((res) => {
        if (cancelled) return
        setCatalogEntries(res.entries)
        const notes = [res.customError, res.helloaoError].filter(Boolean)
        setCatalogNotice(notes.length > 0 ? notes.join(' ') : null)
      })
      .catch(() => {
        if (!cancelled) {
          setCatalogNotice(
            'Sin conexión: necesitas internet solo para descargar una nueva versión; tus Biblias ya guardadas siguen funcionando offline.',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setCatalogSettled(true)
      })
    return () => {
      cancelled = true
    }
  }, [subtab])

  const catalogLoading = subtab === 'bibles' && !catalogSettled

  const completedCount = plan?.filter((d) => d.completed).length ?? 0
  const pendingCount = (plan?.length ?? 0) - completedCount
  const total = plan?.length ?? 0


  const counts: Record<DayFilter, number> = {
    all: total,
    pending: pendingCount,
    completed: completedCount,
  }

  const filteredPlan = (plan ?? []).filter((d) => {
    if (filter === 'pending' && d.completed) return false
    if (filter === 'completed' && !d.completed) return false
    const q = query.trim().toLowerCase()
    if (!q) return true
    const localized = localizePlanDay(d)
    return (
      localized.passages.some((p) => p.toLowerCase().includes(q)) ||
      d.passages.some((p) => p.toLowerCase().includes(q)) ||
      localized.dateLabel.toLowerCase().includes(q) ||
      d.dateLabel.toLowerCase().includes(q) ||
      String(d.id) === q
    )
  })

  const sortedBibles = [...(bibleBooks ?? [])].sort(
    (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0),
  )
  const sortedTexts = [...(structuredTexts ?? [])].sort(
    (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0),
  )
  const textsByVersionId = new Map(
    (structuredTexts ?? []).filter((t) => t.id !== undefined).map((t) => [t.versionId, t]),
  )
  const activeTextId = settings?.activeBibleTextId ?? null
  const activeBookId = settings?.activeBibleBookId ?? null

  const sortedHighlights = [...(allHighlights ?? [])].sort(
    (a, b) => b.createdAt - a.createdAt,
  )
  const filteredHighlights =
    colorFilter === 'all'
      ? sortedHighlights
      : colorFilter === 'with-note'
        ? sortedHighlights.filter((h) => h.note?.trim())
        : sortedHighlights.filter((h) => h.color === colorFilter)
  const highlightCounts: Record<ColorFilter, number> = {
    all: sortedHighlights.length,
    'with-note': sortedHighlights.filter((h) => h.note?.trim()).length,
    amber: sortedHighlights.filter((h) => h.color === 'amber').length,
    sage: sortedHighlights.filter((h) => h.color === 'sage').length,
    sky: sortedHighlights.filter((h) => h.color === 'sky').length,
    rose: sortedHighlights.filter((h) => h.color === 'rose').length,
  }

  const handleImportPlan = async (file: File) => {
    setIsError(false)
    try {
      const text = await file.text()
      const days = parseFullYearPlanJson(text)
      const count = await importFullYearPlan(days, hakhamDB)
      await updateSettings({ activePlanId: null })
      setStatus(`Plan completo importado: ${count} días. Tu progreso anterior se conservó.`)
    } catch (err) {
      setIsError(true)
      setStatus(err instanceof Error ? err.message : 'No se pudo importar el plan.')
    }
  }

  const activateReadingPlan = async (def: ReadingPlanDef) => {
    if (confirmPlanId !== def.id) {
      setConfirmPlanId(def.id)
      return
    }
    setActivatingPlanId(def.id)
    try {
      const days = def.generate()
      await hakhamDB.transaction('rw', hakhamDB.biblePlan, async () => {
        await hakhamDB.biblePlan.clear()
        await hakhamDB.biblePlan.bulkAdd(days)
      })
      await updateSettings({ activePlanId: def.id })
      setConfirmPlanId(null)
      setPlanCatalogStatus(
        `Plan «${def.name}» activado: ${days.length} días. Tu progreso de este plan empieza hoy. ¡Buen comienzo!`,
      )
    } finally {
      setActivatingPlanId(null)
    }
  }

  const handleStructuredFile = async (file: File) => {
    setStructuredError(false)
    setStructuredStatus(null)
    setStructuredBusy(true)
    try {
      const parsed = parseStructuredBibleJson(await file.text())
      setStructuredPreview({ parsed, fileName: file.name })
      setStructuredStatus(
        `Vista previa de ${file.name}: se encontró ${parsed.name} (${parsed.shortName}) con ${parsed.booksIndex.length} libros, ${parsed.chapters.length.toLocaleString('es-ES')} capítulos y ${parsed.totalVerses.toLocaleString('es-ES')} versículos. Confirma para guardarla.`,
      )
    } catch (err) {
      setStructuredPreview(null)
      setStructuredError(true)
      setStructuredStatus(
        err instanceof Error ? err.message : 'No se pudo leer la Biblia estructurada.',
      )
    } finally {
      setStructuredBusy(false)
    }
  }

  const confirmStructuredImport = async () => {
    if (!structuredPreview) return
    setStructuredBusy(true)
    setStructuredError(false)
    try {
      const result = await importParsedStructuredBible(structuredPreview.parsed)
      await updateSettings({ activeBibleTextId: result.textId, activeBibleBookId: null })
      setStructuredStatus(
        `${result.name} (${result.shortName}) importada: ${result.books} libros · ${result.chapters.toLocaleString('es-ES')} capítulos · ${result.verses.toLocaleString('es-ES')} versículos. Es tu versión activa.` +
          (result.replaced ? ' Reemplazó la copia anterior; tus resaltados se conservan.' : ''),
      )
      setStructuredPreview(null)
    } catch {
      setStructuredError(true)
      setStructuredStatus('No se pudo guardar la Biblia estructurada.')
    } finally {
      setStructuredBusy(false)
    }
  }

  const handleAdminBibleFile = async (file: File | null) => {
    setAdminBibleFile(file)
    setAdminBibleInfo(null)
    setAdminBibleStatus(null)
    if (!file) return
    setAdminBibleTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '))
    const lower = file.name.toLowerCase()
    if (lower.endsWith('.pdf')) {
      setAdminBibleInfo('PDF: se contarán las páginas reales al guardarla.')
      return
    }
    try {
      const parts = buildMarkdownParts(await file.text())
      setAdminBibleInfo(
        `Markdown: ≈${parts.totalUnits} páginas virtuales · ${parts.chapters.length} capítulos en el índice.`,
      )
    } catch {
      setAdminBibleInfo('Markdown: se procesará al guardar.')
    }
  }

  const saveAdminBible = async () => {
    if (!adminBibleFile) return
    setAdminBibleBusy(true)
    setAdminBibleError(false)
    setAdminBibleStatus(null)
    try {
      const lowerName = adminBibleFile.name.toLowerCase()
      const title = adminBibleTitle.trim() || adminBibleFile.name.replace(/\.[^.]+$/, '')
      const author = adminBibleAuthor.trim() || 'Desconocido'
      if (lowerName.endsWith('.pdf')) {
        let totalUnits = 1
        try {
          const { getPdfPageCount } = await import('../lib/pdf')
          totalUnits = await getPdfPageCount(adminBibleFile)
        } catch {
          totalUnits = 1
        }
        await hakhamDB.books.add({
          title,
          author,
          format: 'pdf',
          content: adminBibleFile,
          totalUnits: Math.max(1, totalUnits),
          currentUnit: 1,
          scrollRatio: 0,
          targetDate: defaultTargetDate(),
          category: 'bible',
          createdAt: Date.now(),
        })
      } else {
        const textContent = await adminBibleFile.text()
        const parts = buildMarkdownParts(textContent)
        await hakhamDB.books.add({
          title,
          author,
          format: 'md',
          content: textContent,
          totalUnits: parts.totalUnits,
          currentUnit: 1,
          chapters: parts.chapters,
          scrollRatio: 0,
          targetDate: defaultTargetDate(),
          category: 'bible',
          createdAt: Date.now(),
        })
      }
      setAdminBibleStatus(`«${title}» guardada en este dispositivo, lista offline en {t('bible.installedTitle')}.`)
      setAdminBibleFile(null)
      setAdminBibleInfo(null)
      setAdminBibleTitle('')
      setAdminBibleAuthor('')
      if (adminBibleFileRef.current) adminBibleFileRef.current.value = ''
    } catch {
      setAdminBibleError(true)
      setAdminBibleStatus('No se pudo guardar la Biblia. Inténtalo de nuevo.')
    } finally {
      setAdminBibleBusy(false)
    }
  }

  const exportCatalogEntry = () => {
    const textRecord =
      sortedTexts.find((t) => String(t.id) === catalogTextId) ?? sortedTexts[0]
    if (!textRecord) return
    const entry = {
      id: textRecord.versionId,
      name: textRecord.name,
      shortName: textRecord.shortName,
      language: 'es',
      licenseInfo: '',
      format: 'structured-json',
      url: `https://TU-DOMINIO/bibles/${textRecord.shortName}.json.gz`,
    }
    const json = JSON.stringify(entry, null, 2)
    setCatalogEntryPreview(json)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'catalog-entry.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const handleDownloadCatalog = async (entry: CatalogEntry) => {
    setDownloadingKey(entry.key)
    setDownloadProgress(null)
    setCatalogStatusError(false)
    setCatalogStatus(null)
    try {
      const result = await downloadCatalogEntry(entry, (fraction, loadedBytes) => {
        setDownloadProgress({ fraction, loadedBytes })
      })
      await updateSettings({ activeBibleTextId: result.textId, activeBibleBookId: null })
      rememberBibleForLang(activeLang() as never, entry.id)
      setCatalogStatus(
        `${result.name} (${result.shortName}) descargada y guardada offline. Es tu versión activa para «Leer ahora».`,
      )
    } catch (err) {
      setCatalogStatusError(true)
      setCatalogStatus(
        err instanceof Error
          ? err.message
          : 'No se pudo descargar la Biblia. Revisa tu conexión e inténtalo de nuevo.',
      )
    } finally {
      setDownloadingKey(null)
      setDownloadProgress(null)
    }
  }

  const deleteInstalledText = async (id: number) => {
    await hakhamDB.transaction('rw', [hakhamDB.bibleTexts, hakhamDB.bibleChapters], async () => {
      await hakhamDB.bibleChapters.where('textId').equals(id).delete()
      await hakhamDB.bibleTexts.delete(id)
    })
    if (activeTextId === id) {
      await updateSettings({ activeBibleTextId: null })
    }
    setConfirmDeleteKey(null)
  }

  const deleteInstalledBook = async (id: number) => {
    await hakhamDB.books.delete(id)
    if (activeBookId === id) {
      await updateSettings({ activeBibleBookId: null })
    }
    setConfirmDeleteKey(null)
  }

  const toggleDay = async (day: BiblePlanDay) => {
    await markDayManual(day.id, !day.completed)
  }

  const deleteHighlight = async (id: number) => {
    await hakhamDB.bibleHighlights.delete(id)
    setConfirmDeleteHighlightId(null)
  }

  const biblesCount = sortedBibles.length + sortedTexts.length

  const subtabs: Array<{ id: BibleSubtab; label: string; count?: number }> = [
    { id: 'plan', label: t('bible.planTab'), count: total },
    { id: 'bibles', label: t('bible.myBibles'), count: biblesCount },
    { id: 'highlights', label: t('bible.highlights'), count: sortedHighlights.length },
  ]

  const languageOptions = (() => {
    const map = new Map<string, string>()
    for (const e of catalogEntries) map.set(e.language, e.languageLabel)
    if (!map.has('es')) map.set('es', 'Español')
    return [...map.entries()]
  })()

  const filteredCatalog = catalogEntries.filter((e) => {
    if (langFilter !== 'all' && e.language !== langFilter) return false
    const q = catalogQuery.trim().toLowerCase()
    if (!q) return true
    return (
      e.name.toLowerCase().includes(q) ||
      e.shortName.toLowerCase().includes(q) ||
      e.id.toLowerCase().includes(q)
    )
  })

  const installedTextFor = (entry: CatalogEntry) =>
    sortedTexts.find((t) => t.versionId === entry.id || t.shortName === entry.shortName)

  const adminInputClass =
    'min-h-12 w-full rounded-xl border border-stone-200 bg-white px-3.5 text-base text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none'

  return (
    <div className="space-y-4">
      <div className="px-1 pt-1">
        <h1 className="font-serif text-3xl font-semibold text-stone-900">Biblia</h1>
      </div>

      {/* Subpestañas: Plan Cronológico / Mis Biblias / Resaltados */}
      <div
        className="grid grid-cols-3 gap-1 rounded-2xl border border-stone-200 bg-white p-1 shadow-sm"
        role="tablist"
        aria-label="Secciones de Biblia"
      >
        {subtabs.map(({ id, label, count }) => {
          const active = subtab === id
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubtab(id)}
              className={`min-h-12 rounded-xl px-1.5 text-[13px] leading-tight font-semibold transition-colors ${
                active
                  ? 'bg-[#1A1513] text-white'
                  : 'text-stone-500 active:bg-stone-100 active:text-stone-900'
              }`}
            >
              {label}
              {count !== undefined && (
                <span className={active ? 'text-amber-200' : 'text-stone-400'}> ({count})</span>
              )}
            </button>
          )
        })}
      </div>

      {subtab === 'plan' && (
        <>
          {/* Catálogo de planes de lectura (usuario): elegir reemplaza el plan actual */}
          <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
              <BookOpen className="h-5 w-5 text-amber-700" />
              {t('bible.choosePlan')}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-stone-500">
              {t('bible.choosePlanDesc')}
            </p>
            {planCatalogStatus && (
              <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                {planCatalogStatus}
              </p>
            )}
            <ul className="mt-4 space-y-2">
              {READING_PLANS.map((def) => {
                const isActive = settings?.activePlanId === def.id
                const confirming = confirmPlanId === def.id
                const busy = activatingPlanId === def.id
                const expanded = expandedPlanId === def.id
                return (
                  <li
                    key={def.id}
                    className="rounded-2xl bg-[#faf6ee] px-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedPlanId(expanded ? null : def.id)}
                      aria-expanded={expanded}
                      className="flex min-h-11 w-full items-center gap-2 py-3 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="font-serif text-base font-semibold text-stone-900">
                            {def.name}
                          </span>
                          {isActive && (
                            <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white">
                              Activo
                            </span>
                          )}
                        </span>
                        <span className="block text-xs font-medium text-stone-500">
                          {t('bible.daysLabel', { count: def.durationDays })} · {def.categoryLabel}
                        </span>
                      </span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-stone-400 transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
                        aria-hidden
                      />
                    </button>
                    <div
                      className={`grid transition-all duration-300 motion-reduce:transition-none ${expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                    >
                      <div className="overflow-hidden">
                        <div className="pb-3.5">
                          <p className="text-xs leading-relaxed text-stone-500">
                            {def.description}
                          </p>
                          <p className="mt-0.5 text-[10px] text-stone-400">{def.sourceNote}</p>
                          {!isActive && (
                            <button
                              type="button"
                              disabled={busy || activatingPlanId !== null}
                              onClick={() => void activateReadingPlan(def)}
                              className={`mt-2.5 min-h-11 rounded-xl px-3.5 text-sm font-semibold disabled:opacity-50 ${
                                confirming
                                  ? 'bg-red-600 text-white active:bg-red-700'
                                  : 'bg-amber-100 text-stone-900 active:bg-amber-200'
                              }`}
                            >
                              {busy ? t('bible.activating') : confirming ? t('bible.confirmReplace') : t('bible.usePlan')}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>

          {isAdmin && (
            <section className="rounded-3xl border border-amber-300 bg-amber-50/60 p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
                  <ShieldCheck className="h-5 w-5 text-amber-700" />
                  Mi plan cronológico
                </h2>
                <span className="rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-bold tracking-widest text-stone-900">
                  ADMIN
                </span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-stone-600">
                Importa tu propia estructura de 365 días en JSON para reemplazar el plan; tu
                progreso y notas se conservan.
              </p>
              <p className="mt-2 rounded-xl bg-white/70 px-3 py-2 font-mono text-[11px] leading-relaxed break-all text-stone-500">
                {`[{"day":1,"passages":["Génesis 1:1–2:25"]}, …]`}
              </p>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] px-4 text-sm font-semibold text-white active:bg-stone-800"
              >
                <FileUp className="h-5 w-5" />
                Importar mi plan cronológico (JSON)
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void handleImportPlan(file)
                  e.target.value = ''
                }}
              />
              {status && (
                <p
                  className={`mt-3 rounded-xl px-3 py-2 text-sm ${
                    isError ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {status}
                </p>
              )}
            </section>
          )}

          <div className="space-y-2.5">
            <div
              className="grid grid-cols-3 gap-1 rounded-2xl border border-stone-200 bg-white p-1 shadow-sm"
              role="group"
              aria-label="Filtro de días del plan"
            >
              {FILTERS.map(({ id, label }) => {
                const active = filter === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFilter(id)}
                    aria-pressed={active}
                    className={`min-h-11 rounded-xl px-2 text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-[#1A1513] text-white'
                        : 'text-stone-500 active:bg-stone-100 active:text-stone-900'
                    }`}
                  >
                    {label} <span className={active ? 'text-amber-200' : 'text-stone-400'}>({counts[id]})</span>
                  </button>
                )
              })}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-stone-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar pasaje o día (ej. Job, 12)…"
                inputMode="search"
                className="min-h-12 w-full rounded-2xl border border-stone-200 bg-white pr-4 pl-11 text-base text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
              />
            </div>
          </div>

          {!plan ? (
            <p className="py-8 text-center text-sm text-stone-500">Cargando el plan…</p>
          ) : filteredPlan.length === 0 ? (
            <p className="rounded-3xl border border-stone-200 bg-white px-5 py-8 text-center text-sm text-stone-500">
              {query.trim()
                ? `No hay días que coincidan con “${query}”.`
                : filter === 'pending'
                  ? 'No quedan días pendientes en el plan cargado. ¡Plan al día! 🎉'
                  : 'Todavía no has completado ningún día. Marca el primero desde Hoy o con el ✓ de cada día.'}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {filteredPlan.map((day) => {
                const expanded = expandedId === day.id
                return (
                  <li
                    key={day.id}
                    className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm"
                  >
                    <div className="flex items-stretch">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : day.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left"
                        aria-expanded={expanded}
                      >
                        <span
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                            day.completed
                              ? 'bg-emerald-700 text-white'
                              : 'bg-stone-100 text-stone-700'
                          }`}
                        >
                          {day.completed ? <Check className="h-5 w-5" strokeWidth={3} /> : day.id}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-semibold tracking-widest text-stone-400 uppercase">
                            {localizePlanDay(day).dateLabel}
                          </span>
                          <span className="mt-0.5 block truncate font-serif text-base text-stone-900">
                            {localizePlanDay(day).passages.join(' · ')}
                          </span>
                          {day.notes.trim() && (
                            <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-stone-400 italic">
                              <NotebookPen className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                              <span className="truncate">“{day.notes.trim()}”</span>
                            </span>
                          )}
                        </span>
                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-stone-400 transition-transform ${expanded ? 'rotate-180' : ''}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleDay(day)}
                        aria-label={day.completed ? `Desmarcar día ${day.id}` : `Marcar día ${day.id}`}
                        className={`flex w-14 shrink-0 items-center justify-center border-l border-stone-100 text-sm font-semibold ${
                          day.completed ? 'bg-emerald-50 text-emerald-700' : 'text-stone-400 active:bg-stone-50'
                        }`}
                      >
                        <Check className="h-6 w-6" strokeWidth={day.completed ? 3 : 2} />
                      </button>
                    </div>
                    {expanded && <DayNotesEditor key={day.id} day={day} />}
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {subtab === 'bibles' && (
        <>
          {importHint && (
            <div className="flex items-start gap-3 rounded-3xl border border-amber-200 bg-amber-50 p-4">
              <p className="flex-1 text-sm leading-relaxed text-amber-950">
                Para leer el pasaje de hoy primero elige una Biblia: descarga una versión de
                abajo o ábrela si ya está instalada en este dispositivo.
              </p>
              <button
                type="button"
                onClick={onCloseImportHint}
                aria-label="Descartar aviso"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-amber-800 active:bg-amber-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          )}

          {isAdmin && (
            <section className="rounded-3xl border-2 border-dashed border-amber-300 bg-amber-50/60 p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
                  <ShieldCheck className="h-5 w-5 text-amber-700" />
                  Administración de Biblias y Plan
                </h2>
                <span className="rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-bold tracking-widest text-stone-900">
                  ADMIN
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-stone-500">
                Herramientas de administrador de este dispositivo. Nada de esto es visible en
                modo usuario.
              </p>

              {/* 1) Biblia estructurada (JSON) con vista previa y confirmación */}
              <div className="mt-5 border-t border-amber-200 pt-4">
                <h3 className="font-serif text-base font-semibold text-stone-900">
                  Importar Biblia estructurada (JSON)
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-stone-600">
                  JSON tipo YouVersion (con `books[].chapters[].items[]`). Primero se valida y
                  se muestra el resumen; nada se guarda hasta confirmar.
                </p>
                <button
                  type="button"
                  disabled={structuredBusy}
                  onClick={() => structuredFileRef.current?.click()}
                  className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] px-4 text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-50"
                >
                  <FileUp className="h-5 w-5" />
                  {structuredBusy ? 'Procesando…' : 'Elegir archivo JSON estructurado'}
                </button>
                <input
                  ref={structuredFileRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void handleStructuredFile(file)
                    e.target.value = ''
                  }}
                />
                {structuredStatus && (
                  <p
                    className={`mt-3 rounded-xl px-3 py-2 text-sm ${
                      structuredError ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {structuredStatus}
                  </p>
                )}
                {structuredPreview && (
                  <div className="mt-3 rounded-2xl border border-amber-200 bg-white p-3.5">
                    <p className="text-sm leading-relaxed text-stone-700">
                      <strong>{structuredPreview.parsed.name}</strong> ({structuredPreview.parsed.shortName}) ·{' '}
                      {structuredPreview.parsed.booksIndex.length} libros ·{' '}
                      {structuredPreview.parsed.chapters.length.toLocaleString('es-ES')} capítulos ·{' '}
                      {structuredPreview.parsed.totalVerses.toLocaleString('es-ES')} versículos
                    </p>
                    {structuredPreview.parsed.chapters.length !== 1189 && (
                      <p className="mt-1.5 text-sm text-amber-800">
                        ⚠️ El conteo de capítulos difiere de 1.189 (esperado en una Biblia de 66
                        libros): puede ser una edición con deuterocanónicos o textos extra.
                        Puedes importarla igualmente.
                      </p>
                    )}
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        disabled={structuredBusy}
                        onClick={() => void confirmStructuredImport()}
                        className="min-h-11 flex-1 rounded-xl bg-[#1A1513] px-4 text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-50"
                      >
                        Confirmar importación
                      </button>
                      <button
                        type="button"
                        disabled={structuredBusy}
                        onClick={() => {
                          setStructuredPreview(null)
                          setStructuredStatus(null)
                        }}
                        className="min-h-11 rounded-xl border border-stone-200 px-4 text-sm font-semibold text-stone-600 active:bg-stone-100"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 2) Subir Biblia en archivo local (PDF/MD) */}
              <div className="mt-5 border-t border-amber-200 pt-4">
                <h3 className="font-serif text-base font-semibold text-stone-900">
                  Subir Biblia en archivo local (PDF / MD)
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-stone-600">
                  Se guarda como Biblia en este dispositivo (no se mezcla con tus libros
                  personales de Libros).
                </p>
                <button
                  type="button"
                  onClick={() => adminBibleFileRef.current?.click()}
                  className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-300 bg-white/70 px-4 text-sm font-semibold text-stone-700 active:bg-amber-100"
                >
                  <FileUp className="h-5 w-5 shrink-0" />
                  <span className="truncate">
                    {adminBibleFile ? adminBibleFile.name : 'Elegir archivo .pdf, .md o .txt'}
                  </span>
                </button>
                <input
                  ref={adminBibleFileRef}
                  type="file"
                  accept=".pdf,.md,.markdown,.txt,application/pdf,text/markdown,text/plain"
                  className="hidden"
                  onChange={(e) => void handleAdminBibleFile(e.target.files?.[0] ?? null)}
                />
                {adminBibleInfo && (
                  <p className="mt-2 rounded-xl bg-white/70 px-3 py-2 text-xs leading-relaxed text-stone-600">
                    {adminBibleInfo}
                  </p>
                )}
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="admin-bible-title" className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
                      Título
                    </label>
                    <input
                      id="admin-bible-title"
                      value={adminBibleTitle}
                      onChange={(e) => setAdminBibleTitle(e.target.value)}
                      className={`${adminInputClass} mt-1.5`}
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-bible-author" className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
                      Autor / versión
                    </label>
                    <input
                      id="admin-bible-author"
                      value={adminBibleAuthor}
                      onChange={(e) => setAdminBibleAuthor(e.target.value)}
                      placeholder="Ej. RVR1960"
                      className={`${adminInputClass} mt-1.5`}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!adminBibleFile || adminBibleBusy}
                  onClick={() => void saveAdminBible()}
                  className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] px-4 text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-40"
                >
                  {adminBibleBusy ? 'Guardando Biblia…' : 'Guardar Biblia en este dispositivo'}
                </button>
                {adminBibleStatus && (
                  <p
                    className={`mt-3 rounded-xl px-3 py-2 text-sm ${
                      adminBibleError ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {adminBibleStatus}
                  </p>
                )}
              </div>

              {/* 3) Plan cronológico (también disponible en la subpestaña Plan) */}
              <div className="mt-5 border-t border-amber-200 pt-4">
                <h3 className="font-serif text-base font-semibold text-stone-900">
                  Importar / reemplazar plan cronológico (JSON)
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-stone-600">
                  Reemplaza la estructura de 365 días conservando tu progreso y notas.
                </p>
                <button
                  type="button"
                  onClick={() => adminPlanFileRef.current?.click()}
                  className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 active:bg-stone-100"
                >
                  <FileUp className="h-5 w-5" />
                  Importar plan cronológico (JSON)
                </button>
                <input
                  ref={adminPlanFileRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void handleImportPlan(file)
                    e.target.value = ''
                  }}
                />
                {status && (
                  <p
                    className={`mt-3 rounded-xl px-3 py-2 text-sm ${
                      isError ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {status}
                  </p>
                )}
              </div>

              {/* 4) Helper de catálogo propio */}
              <div className="mt-5 border-t border-amber-200 pt-4">
                <h3 className="font-serif text-base font-semibold text-stone-900">
                  Exportar metadatos de catálogo
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-stone-600">
                  Genera una entrada `catalog-entry.json` lista para alojar en tu propio
                  servidor/CDN y servirla a otros dispositivos vía `VITE_BIBLE_CATALOG_URL`.
                </p>
                {sortedTexts.length === 0 ? (
                  <p className="mt-2 text-sm text-stone-500">
                    Importa primero una Biblia estructurada para exportar su entrada.
                  </p>
                ) : (
                  <>
                    <label htmlFor="catalog-entry-text" className="mt-3 block text-xs font-semibold tracking-wide text-stone-500 uppercase">
                      Versión instalada
                    </label>
                    <select
                      id="catalog-entry-text"
                      value={catalogTextId || String(sortedTexts[0].id ?? '')}
                      onChange={(e) => setCatalogTextId(e.target.value)}
                      className={`${adminInputClass} mt-1.5`}
                    >
                      {sortedTexts.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.shortName} · {t.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={exportCatalogEntry}
                      className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] px-4 text-sm font-semibold text-white active:bg-stone-800"
                    >
                      <Download className="h-5 w-5" />
                      Exportar metadatos de catálogo (catalog-entry.json)
                    </button>
                    {catalogEntryPreview && (
                      <pre className="mt-3 overflow-x-auto rounded-2xl bg-stone-900 p-3.5 text-[11px] leading-relaxed text-stone-100">
                        {catalogEntryPreview}
                      </pre>
                    )}
                  </>
                )}
              </div>
            </section>
          )}

          {/* Instaladas (offline) */}
          <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
                <BookOpen className="h-5 w-5 text-amber-700" />
                {t('bible.installedTitle')}
              </h2>
              <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-bold text-stone-600">
                {biblesCount}
              </span>
            </div>
            <p className="mt-1 text-xs text-stone-400">
              {t('bible.installedDesc')}
            </p>

            {!structuredTexts || !bibleBooks ? (
              <p className="mt-3 text-sm text-stone-500">Cargando tus Biblias…</p>
            ) : sortedTexts.length === 0 && sortedBibles.length === 0 ? (
              <>
                <p className="mt-3 text-sm leading-relaxed text-stone-500">
                  {t('bible.noBiblesYet')}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('books')}
                  className="mt-3 flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-50 px-4 text-sm font-semibold text-amber-900 active:bg-amber-100"
                >
                  Tus libros personales están en Libros
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                {sortedTexts.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {sortedTexts.map((textRecord) => {
                      const isActive = activeTextId === textRecord.id
                      const deleteKey = `text-${textRecord.id}`
                      const confirming = confirmDeleteKey === deleteKey
                      return (
                        <li
                          key={textRecord.id}
                          className="flex items-center gap-3 rounded-2xl bg-[#faf6ee] px-3.5 py-2.5"
                        >
                          <span className="flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#1A1513] px-2 font-serif text-xs font-bold text-amber-100">
                            {textRecord.shortName}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-serif text-base font-semibold text-stone-900">
                              {textRecord.name}
                            </span>
                            <span className="block truncate text-xs text-stone-500">
                              {textRecord.booksIndex.length} libros · Lista offline
                            </span>
                          </span>
                          {isActive ? (
                            <span className="shrink-0 rounded-full bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white">
                              Activa
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                rememberBibleForLang(activeLang() as never, textRecord.versionId)
                                void updateSettings({
                                  activeBibleTextId: textRecord.id ?? null,
                                  activeBibleBookId: null,
                                })
                              }}
                              className="min-h-11 shrink-0 rounded-xl border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-700 active:bg-stone-100"
                            >
                              Usar esta
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={textRecord.id === undefined}
                            onClick={() =>
                              textRecord.id !== undefined &&
                              onOpenStructuredBible(textRecord.id, 1, 1)
                            }
                            className="min-h-11 shrink-0 rounded-xl bg-[#1A1513] px-3.5 text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-40"
                          >
                            Abrir
                          </button>
                          <button
                            type="button"
                            aria-label={
                              confirming ? 'Confirmar eliminar copia local' : 'Eliminar copia local'
                            }
                            onClick={() => {
                              if (textRecord.id === undefined) return
                              if (confirming) void deleteInstalledText(textRecord.id)
                              else setConfirmDeleteKey(deleteKey)
                            }}
                            className={`flex min-h-11 shrink-0 items-center justify-center rounded-xl px-2.5 text-sm font-semibold ${
                              confirming
                                ? 'bg-red-600 px-3.5 text-white active:bg-red-700'
                                : 'text-red-600 active:bg-red-50'
                            }`}
                          >
                            {confirming ? (
                              'Confirmar'
                            ) : (
                              <Trash2 className="h-5 w-5" aria-hidden />
                            )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}

                {sortedBibles.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {sortedBibles.map((book) => {
                      const percent =
                        book.totalUnits > 0
                          ? Math.round((book.currentUnit / book.totalUnits) * 100)
                          : 0
                      const isActive = activeBookId === book.id
                      const deleteKey = `book-${book.id}`
                      const confirming = confirmDeleteKey === deleteKey
                      return (
                        <li
                          key={book.id}
                          className="flex items-center gap-3 rounded-2xl bg-[#faf6ee] px-3.5 py-2.5"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-stone-700">
                            {book.format === 'pdf' ? (
                              <FileText className="h-5 w-5" />
                            ) : (
                              <BookOpen className="h-5 w-5" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-serif text-base font-semibold text-stone-900">
                              {book.title}
                            </span>
                            <span className="block truncate text-xs text-stone-500">
                              {book.author} · {book.format === 'pdf' ? 'PDF' : 'Markdown'} · página{' '}
                              {book.currentUnit} de {book.totalUnits} ({percent}%) · Lista offline
                            </span>
                          </span>
                          {isActive ? (
                            <span className="shrink-0 rounded-full bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white">
                              Activa
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void updateSettings({
                                  activeBibleBookId: book.id ?? null,
                                  activeBibleTextId: null,
                                })
                              }
                              className="min-h-11 shrink-0 rounded-xl border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-700 active:bg-stone-100"
                            >
                              Usar esta
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={book.id === undefined}
                            onClick={() => book.id !== undefined && onOpenBook(book.id)}
                            className="min-h-11 shrink-0 rounded-xl bg-[#1A1513] px-3.5 text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-40"
                          >
                            Abrir
                          </button>
                          <button
                            type="button"
                            aria-label={
                              confirming ? 'Confirmar eliminar copia local' : 'Eliminar copia local'
                            }
                            onClick={() => {
                              if (book.id === undefined) return
                              if (confirming) void deleteInstalledBook(book.id)
                              else setConfirmDeleteKey(deleteKey)
                            }}
                            className={`flex min-h-11 shrink-0 items-center justify-center rounded-xl px-2.5 text-sm font-semibold ${
                              confirming
                                ? 'bg-red-600 px-3.5 text-white active:bg-red-700'
                                : 'text-red-600 active:bg-red-50'
                            }`}
                          >
                            {confirming ? (
                              'Confirmar'
                            ) : (
                              <Trash2 className="h-5 w-5" aria-hidden />
                            )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </>
            )}
          </section>

          {/* Disponibles para descargar */}
          <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
              <Download className="h-5 w-5 text-amber-700" />
              {t('bible.catalogTitle')}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-stone-500">
              {t('bible.catalogDesc')}
            </p>

            {catalogNotice && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {catalogNotice}
              </p>
            )}
            {catalogStatus && (
              <p
                className={`mt-3 rounded-xl px-3 py-2 text-sm ${
                  catalogStatusError ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'
                }`}
              >
                {catalogStatus}
              </p>
            )}

            <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-stone-400" />
                <input
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  placeholder={t('bible.searchPlaceholder')}
                  inputMode="search"
                  aria-label={t('bible.searchAria')}
                  className="min-h-12 w-full rounded-2xl border border-stone-200 bg-white pr-3 pl-11 text-base text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
                />
              </div>
              <select
                value={langFilter}
                onChange={(e) => setLangFilter(e.target.value)}
                aria-label={t('bible.filterLanguageAria')}
                className="min-h-12 rounded-2xl border border-stone-200 bg-white px-3 text-base text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
              >
                {languageOptions.map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
                <option value="all">{t('bible.allLanguages')}</option>
              </select>
            </div>

            {catalogLoading ? (
              <p className="mt-4 text-sm text-stone-500">{t('bible.catalogLoading')}</p>
            ) : filteredCatalog.length === 0 ? (
              <p className="mt-4 text-sm text-stone-500">
                {t('bible.catalogEmpty')}
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {filteredCatalog.map((entry) => {
                  const installed = installedTextFor(entry)
                  const isActiveInstalled =
                    installed !== undefined && activeTextId === installed.id
                  const busy = downloadingKey === entry.key
                  return (
                    <li
                      key={entry.key}
                      className="rounded-2xl bg-[#faf6ee] px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#1A1513] px-2 font-serif text-[11px] font-bold text-amber-100">
                          {entry.shortName}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-serif text-base font-semibold text-stone-900">
                            {entry.name}
                          </span>
                          <span className="block truncate text-xs text-stone-500">
                            {entry.languageLabel}
                            {entry.books ? ` · ${entry.books} libros` : ''}
                            {entry.downloadSizeKB
                              ? ` · ~${(entry.downloadSizeKB / 1024).toFixed(1).replace('.', ',')} MB`
                              : ''}
                            {entry.licenseInfo ? ` · ${entry.licenseInfo}` : ''}
                          </span>
                        </span>
                        {installed && installed.id !== undefined ? (
                          isActiveInstalled ? (
                            <span className="shrink-0 rounded-full bg-emerald-700 px-3 py-2 text-[11px] font-bold text-white">
                              Activa
                            </span>
                          ) : (
                            <span className="flex shrink-0 items-center gap-1.5">
                              <span className="rounded-full bg-stone-200 px-2.5 py-1.5 text-[11px] font-bold text-stone-600">
                                Instalada
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  rememberBibleForLang(activeLang() as never, entry.id)
                                  void updateSettings({
                                    activeBibleTextId: installed.id ?? null,
                                    activeBibleBookId: null,
                                  })
                                }}
                                className="min-h-11 rounded-xl border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-700 active:bg-stone-100"
                              >
                                Usar esta
                              </button>
                            </span>
                          )
                        ) : (
                          <button
                            type="button"
                            disabled={busy || downloadingKey !== null}
                            onClick={() => void handleDownloadCatalog(entry)}
                            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-amber-100 px-3.5 text-sm font-semibold text-stone-900 active:bg-amber-200 disabled:opacity-50"
                          >
                            <Download className="h-5 w-5" />
                            {busy ? 'Descargando…' : 'Descargar'}
                          </button>
                        )}
                      </div>
                      {busy && (
                        <div className="mt-2">
                          <div className="h-2 overflow-hidden rounded-full bg-stone-200">
                            <div
                              className="h-full rounded-full bg-amber-500 transition-all"
                              style={{
                                width: `${
                                  downloadProgress?.fraction !== null && downloadProgress?.fraction !== undefined
                                    ? Math.round(downloadProgress.fraction * 100)
                                    : 35
                                }%`,
                              }}
                            />
                          </div>
                          <p className="mt-1 text-[11px] text-stone-500">
                            {downloadProgress?.fraction !== null &&
                            downloadProgress?.fraction !== undefined
                              ? `${Math.round(downloadProgress.fraction * 100)} % · ${(downloadProgress.loadedBytes / 1048576).toFixed(1).replace('.', ',')} MB`
                              : `${((downloadProgress?.loadedBytes ?? 0) / 1048576).toFixed(1).replace('.', ',')} MB descargados…`}
                          </p>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </>
      )}

      {subtab === 'highlights' && (
        <>
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Filtrar resaltados por color"
          >
            <button
              type="button"
              onClick={() => setColorFilter('all')}
              aria-pressed={colorFilter === 'all'}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
                colorFilter === 'all'
                  ? 'bg-[#1A1513] text-white'
                  : 'border border-stone-200 bg-white text-stone-600 active:bg-stone-100'
              }`}
            >
              Todos ({highlightCounts.all})
            </button>
            <button
              type="button"
              onClick={() => setColorFilter('with-note')}
              aria-pressed={colorFilter === 'with-note'}
              className={`flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ${
                colorFilter === 'with-note'
                  ? 'bg-[#1A1513] text-white'
                  : 'border border-stone-200 bg-white text-stone-600 active:bg-stone-100'
              }`}
            >
              <StickyNote className="h-4 w-4" />
              Con nota ({highlightCounts['with-note']})
            </button>
            {HIGHLIGHT_COLOR_LIST.map((color) => {
              const active = colorFilter === color
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => setColorFilter(color)}
                  aria-pressed={active}
                  className={`flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ${
                    active
                      ? 'bg-[#1A1513] text-white'
                      : 'border border-stone-200 bg-white text-stone-600 active:bg-stone-100'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-black/10"
                    style={{ backgroundColor: HIGHLIGHT_COLORS[color].hex }}
                  />
                  {HIGHLIGHT_COLORS[color].label} ({highlightCounts[color]})
                </button>
              )
            })}
          </div>

          {!allHighlights ? (
            <p className="py-8 text-center text-sm text-stone-500">Cargando tus resaltados…</p>
          ) : filteredHighlights.length === 0 ? (
            <p className="rounded-3xl border border-stone-200 bg-white px-5 py-8 text-center text-sm text-stone-500">
              {colorFilter === 'all'
                ? 'Aún no tienes resaltados. Abre una Biblia estructurada en «Mis Biblias», toca algunos versículos y guárdalos con un color o una nota.'
                : colorFilter === 'with-note'
                  ? 'No hay resaltados con nota todavía. Toca versículos en el lector y pulsa «Nota» para comentar en el momento.'
                  : `No hay resaltados de color ${HIGHLIGHT_COLORS[colorFilter].label.toLowerCase()}.`}
            </p>
          ) : (
            <ul className="space-y-3">
              {filteredHighlights.map((highlight) => {
                const textRecord =
                  highlight.id !== undefined || highlight.versionId
                    ? textsByVersionId.get(highlight.versionId)
                    : undefined
                const confirming = confirmDeleteHighlightId === highlight.id
                return (
                  <li
                    key={highlight.id}
                    className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm"
                  >
                    <div className="flex">
                      <span
                        aria-hidden
                        className="w-2 shrink-0"
                        style={{
                          backgroundColor: highlight.color
                            ? HIGHLIGHT_COLORS[highlight.color].bg
                            : 'rgba(217, 119, 6, 0.18)',
                        }}
                      />
                      <div className="min-w-0 flex-1 p-4">
                        <p className="line-clamp-3 font-serif text-base leading-relaxed text-stone-800">
                          “{highlight.text}”
                        </p>
                        {highlight.note && (
                          <div
                            className="mt-2.5 border-l-2 py-0.5 pl-3"
                            style={{
                              borderColor: highlight.color
                                ? HIGHLIGHT_COLORS[highlight.color].hex
                                : '#d97706',
                            }}
                          >
                            <span
                              className="flex items-center gap-1 text-[11px] font-bold tracking-wide uppercase"
                              style={{
                                color: highlight.color
                                  ? HIGHLIGHT_COLORS[highlight.color].hex
                                  : '#b45309',
                              }}
                            >
                              <StickyNote className="h-3.5 w-3.5" />
                              Nota
                            </span>
                            <p className="mt-0.5 line-clamp-3 text-sm leading-snug text-stone-700">
                              {highlight.note}
                            </p>
                          </div>
                        )}
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-bold text-stone-900">{highlight.referenceLabel}</span>
                          {highlight.versionShortName && (
                            <span className="rounded-full bg-stone-100 px-2 py-0.5 font-semibold text-stone-600">
                              {highlight.versionShortName}
                            </span>
                          )}
                          {highlight.color ? (
                            <span className="flex items-center gap-1 font-medium text-stone-500">
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-black/10"
                                style={{ backgroundColor: HIGHLIGHT_COLORS[highlight.color].hex }}
                              />
                              {HIGHLIGHT_COLORS[highlight.color].label}
                            </span>
                          ) : (
                            <span className="rounded-full bg-stone-100 px-2 py-0.5 font-semibold text-stone-500">
                              Solo nota
                            </span>
                          )}
                          <span className="text-stone-400">
                            {new Date(highlight.createdAt).toLocaleDateString('es-ES', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={!textRecord || textRecord.id === undefined}
                            onClick={() =>
                              textRecord?.id !== undefined &&
                              onOpenStructuredBible(
                                textRecord.id,
                                highlight.bookId,
                                highlight.chapter,
                              )
                            }
                            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1A1513] px-3 text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-40"
                          >
                            <BookOpen className="h-5 w-5" />
                            Ir al capítulo
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingHighlight(highlight)}
                            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-stone-200 px-3.5 text-sm font-semibold text-stone-700 active:bg-stone-100"
                          >
                            <StickyNote className="h-5 w-5" />
                            Editar nota
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setShareEntry({
                                text: highlight.text,
                                referenceLabel: highlight.referenceLabel,
                                versionShortName: highlight.versionShortName,
                              })
                            }
                            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-stone-200 px-3.5 text-sm font-semibold text-stone-700 active:bg-stone-100"
                          >
                            <Share2 className="h-5 w-5" />
                            Compartir
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (highlight.id === undefined) return
                              if (confirming) void deleteHighlight(highlight.id)
                              else setConfirmDeleteHighlightId(highlight.id)
                            }}
                            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold ${
                              confirming
                                ? 'bg-red-600 text-white active:bg-red-700'
                                : 'bg-red-50 text-red-700 active:bg-red-100'
                            }`}
                          >
                            <Trash2 className="h-5 w-5" />
                            {confirming ? 'Confirmar' : 'Eliminar'}
                          </button>
                        </div>
                        {!textRecord && (
                          <p className="mt-2 text-[11px] text-stone-400">
                            La versión {highlight.versionShortName || 'original'} ya no está
                            importada; el resaltado se conserva, pero no se puede abrir el
                            capítulo.
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {editingHighlight && (
        <VerseNoteEditor
          key={editingHighlight.id ?? editingHighlight.referenceLabel}
          referenceLabel={editingHighlight.referenceLabel}
          initialNote={editingHighlight.note ?? ''}
          initialColor={editingHighlight.color}
          hasNote={Boolean(editingHighlight.note)}
          themeBg="#ffffff"
          themeColor="#1A1513"
          themeBorder="#e7e5e4"
          onClose={() => setEditingHighlight(null)}
          onSave={async (note, color) => {
            const id = editingHighlight.id
            if (id === undefined) return
            if (!note.trim() && color === null) {
              await hakhamDB.bibleHighlights.delete(id)
            } else {
              await hakhamDB.bibleHighlights.update(id, {
                note: note.trim() ? note.trim() : undefined,
                color,
                updatedAt: Date.now(),
              })
            }
            setEditingHighlight(null)
          }}
          onDeleteNote={async () => {
            const id = editingHighlight.id
            if (id === undefined) return
            await deleteVerseNote(id)
            setEditingHighlight(null)
          }}
        />
      )}

      {shareEntry && (
        <BibleShareModal
          entry={shareEntry}
          initialTheme={settings?.theme ?? 'sepia'}
          onClose={() => setShareEntry(null)}
        />
      )}
    </div>
  )
}
