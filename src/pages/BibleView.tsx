import { useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  FileUp,
  NotebookPen,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import {
  hakhamDB,
  updateSettings,
  type BiblePlanDay,
  type HighlightColor,
} from '../db/hakhamDB'
import {
  importFullYearPlan,
  parseFullYearPlanJson,
} from '../data/chronologicalPlan'
import { importStructuredBibleJson } from '../lib/structuredBible'
import { markDayManual } from '../lib/bibleAutoComplete'
import { BUNDLED_BIBLES, downloadBundledBible } from '../lib/bundledBibles'
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_LIST,
} from '../lib/highlights'
import { BibleShareModal, type BibleShareEntry } from '../components/BibleShareModal'
import { useLiveQuery } from '../hooks/useLiveQuery'
import type { TabId } from '../components/Layout/BottomNav'

type DayFilter = 'all' | 'pending' | 'completed'
export type BibleSubtab = 'plan' | 'bibles' | 'highlights'
type ColorFilter = 'all' | HighlightColor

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
        className="mt-2 min-h-11 rounded-xl bg-[#1c1917] px-5 text-sm font-semibold text-white active:bg-stone-800"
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
  const plan = useLiveQuery(() => hakhamDB.biblePlan.orderBy('id').toArray(), [])
  const bibleBooks = useLiveQuery(
    () => hakhamDB.books.where('category').equals('bible').toArray(),
    [],
  )
  const structuredTexts = useLiveQuery(() => hakhamDB.bibleTexts.toArray(), [])
  const allHighlights = useLiveQuery(() => hakhamDB.bibleHighlights.toArray(), [])
  const settings = useLiveQuery(() => hakhamDB.settings.get(1), [])

  const setSubtab = onSubtabChange
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<DayFilter>('all')
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [isError, setIsError] = useState(false)
  const [structuredStatus, setStructuredStatus] = useState<string | null>(null)
  const [structuredError, setStructuredError] = useState(false)
  const [structuredBusy, setStructuredBusy] = useState(false)
  const [downloadingShort, setDownloadingShort] = useState<string | null>(null)
  const [bundledStatus, setBundledStatus] = useState<string | null>(null)
  const [bundledError, setBundledError] = useState(false)
  const [colorFilter, setColorFilter] = useState<ColorFilter>('all')
  const [confirmDeleteHighlightId, setConfirmDeleteHighlightId] = useState<number | null>(null)
  const [shareEntry, setShareEntry] = useState<BibleShareEntry | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const structuredFileRef = useRef<HTMLInputElement>(null)

  const completedCount = plan?.filter((d) => d.completed).length ?? 0
  const pendingCount = (plan?.length ?? 0) - completedCount
  const total = plan?.length ?? 0
  const seededPercent = total > 0 ? Math.round((completedCount / total) * 100) : 0
  const annualPercent = (completedCount / 365) * 100
  const annualLabel = annualPercent.toFixed(1).replace('.', ',')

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
    return (
      d.passages.some((p) => p.toLowerCase().includes(q)) ||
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

  const sortedHighlights = [...(allHighlights ?? [])].sort(
    (a, b) => b.createdAt - a.createdAt,
  )
  const filteredHighlights =
    colorFilter === 'all'
      ? sortedHighlights
      : sortedHighlights.filter((h) => h.color === colorFilter)
  const highlightCounts: Record<ColorFilter, number> = {
    all: sortedHighlights.length,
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
      setStatus(`Plan completo importado: ${count} días. Tu progreso anterior se conservó.`)
    } catch (err) {
      setIsError(true)
      setStatus(err instanceof Error ? err.message : 'No se pudo importar el plan.')
    }
  }

  const handleImportStructured = async (file: File) => {
    setStructuredBusy(true)
    setStructuredError(false)
    setStructuredStatus(null)
    try {
      const result = await importStructuredBibleJson(await file.text())
      setStructuredStatus(
        `${result.name} (${result.shortName}) importada: ${result.books} libros · ${result.chapters.toLocaleString('es-ES')} capítulos · ${result.verses.toLocaleString('es-ES')} versículos.` +
          (result.replaced ? ' Reemplazó la copia anterior; tus resaltados se conservan.' : ''),
      )
    } catch (err) {
      setStructuredError(true)
      setStructuredStatus(
        err instanceof Error ? err.message : 'No se pudo importar la Biblia estructurada.',
      )
    } finally {
      setStructuredBusy(false)
    }
  }

  const handleDownloadBundled = async (shortName: string) => {
    setDownloadingShort(shortName)
    setBundledError(false)
    setBundledStatus(null)
    try {
      const result = await downloadBundledBible(shortName)
      await updateSettings({ activeBibleTextId: result.textId })
      setBundledStatus(
        `${result.name} (${result.shortName}) descargada y guardada en este dispositivo. Es tu versión activa para «Leer ahora»; ábrela cuando quieras.`,
      )
    } catch (err) {
      setBundledError(true)
      setBundledStatus(
        err instanceof Error ? err.message : 'No se pudo descargar la versión.',
      )
    } finally {
      setDownloadingShort(null)
    }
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
    { id: 'plan', label: 'Plan Cronológico', count: total },
    { id: 'bibles', label: 'Mis Biblias', count: biblesCount },
    { id: 'highlights', label: 'Resaltados', count: sortedHighlights.length },
  ]

  return (
    <div className="space-y-4">
      <div className="px-1 pt-1">
        <h1 className="font-serif text-3xl font-semibold text-stone-900">Biblia</h1>
        <p className="mt-1 text-sm text-stone-500">
          Plan cronológico · {completedCount} de {total} días ({seededPercent}%)
          {total < 365 && (
            <span className="text-stone-400"> · {annualLabel} % del año (365)</span>
          )}
        </p>
        <div
          className="mt-3 h-2.5 overflow-hidden rounded-full bg-stone-200"
          role="progressbar"
          aria-valuenow={Math.round(annualPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progreso del año bíblico"
        >
          <div
            className="h-full rounded-full bg-amber-500 transition-all"
            style={{ width: `${total >= 365 ? annualPercent : seededPercent}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11px] text-stone-400">
          {completedCount} de 365 días del año · {pendingCount} pendientes
        </p>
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
                  ? 'bg-[#1c1917] text-white'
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
          {/* Importar plan cronológico propio (JSON de 365 días) */}
          <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="font-serif text-lg font-semibold text-stone-900">Mi plan cronológico</h2>
            <p className="mt-1 text-sm leading-relaxed text-stone-500">
              Ahora tienes sembrados los primeros {total} días (Génesis y Job). Importa tu propia
              estructura de 365 días en JSON para reemplazar el plan; tu progreso y notas se
              conservan.
            </p>
            <p className="mt-2 rounded-xl bg-stone-50 px-3 py-2 font-mono text-[11px] leading-relaxed break-all text-stone-500">
              {`[{"day":1,"passages":["Génesis 1:1–2:25"]}, …]`}
            </p>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1c1917] px-4 text-sm font-semibold text-white active:bg-stone-800"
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

          {/* Filtros + buscador */}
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
                        ? 'bg-[#1c1917] text-white'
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

          {/* Lista de días */}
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
                            {day.dateLabel}
                          </span>
                          <span className="mt-0.5 block truncate font-serif text-base text-stone-900">
                            {day.passages.join(' · ')}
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
                Para leer el pasaje de hoy primero elige una Biblia: abajo puedes descargar una
                de las versiones incluidas, importar una estructurada (JSON) o subir una
                .md/.pdf desde Libros.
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

          {/* Versiones incluidas en el paquete: descarga bajo demanda a IndexedDB */}
          <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
              <BookOpen className="h-5 w-5 text-amber-700" />
              Versiones incluidas
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-stone-500">
              {BUNDLED_BIBLES.length} traducciones en español listas para descargar una vez
              (~1,3 MB) y leer siempre sin conexión. La que descargues queda como tu versión
              activa para «Leer ahora» y podrás cambiar entre versiones dentro del lector.
            </p>
            {bundledStatus && (
              <p
                className={`mt-3 rounded-xl px-3 py-2 text-sm ${
                  bundledError ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'
                }`}
              >
                {bundledStatus}
              </p>
            )}
            <ul className="mt-4 space-y-2">
              {BUNDLED_BIBLES.map((info) => {
                const imported = sortedTexts.find((t) => t.versionId === info.shortName)
                const busy = downloadingShort === info.shortName
                return (
                  <li
                    key={info.shortName}
                    className="flex items-center gap-3 rounded-2xl bg-[#faf6ee] px-3.5 py-2.5"
                  >
                    <span className="flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#1c1917] px-2 font-serif text-[11px] font-bold text-amber-100">
                      {info.shortName}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-serif text-base font-semibold text-stone-900">
                        {info.name}
                      </span>
                      <span className="block truncate text-xs text-stone-500">
                        {info.books} libros · ~{(info.sizeKB / 1024).toFixed(1).replace('.', ',')} MB ·{' '}
                        {imported ? 'guardada en este dispositivo' : 'no descargada'}
                      </span>
                    </span>
                    {imported && imported.id !== undefined ? (
                      <button
                        type="button"
                        onClick={() => onOpenStructuredBible(imported.id as number, 1, 1)}
                        className="min-h-11 shrink-0 rounded-xl bg-[#1c1917] px-4 text-sm font-semibold text-white active:bg-stone-800"
                      >
                        Abrir
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || downloadingShort !== null}
                        onClick={() => void handleDownloadBundled(info.shortName)}
                        className="min-h-11 shrink-0 rounded-xl bg-amber-100 px-4 text-sm font-semibold text-stone-900 active:bg-amber-200 disabled:opacity-50"
                      >
                        {busy ? 'Descargando…' : 'Descargar'}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>

          {/* Importar Biblia estructurada (JSON tipo YouVersion) */}
          <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
              <BookOpen className="h-5 w-5 text-amber-700" />
              Biblias estructuradas (JSON)
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-stone-500">
              Importa una versión por versículos (JSON tipo YouVersion, ej. RVR1960, NVI, LBLA)
              para leer por libro y capítulo, resaltar versículos y compartirlos. Se guarda en
              este dispositivo, sin conexión.
            </p>
            <button
              type="button"
              disabled={structuredBusy}
              onClick={() => structuredFileRef.current?.click()}
              className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1c1917] px-4 text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-50"
            >
              <FileUp className="h-5 w-5" />
              {structuredBusy ? 'Importando Biblia…' : 'Importar Biblia estructurada (JSON)'}
            </button>
            <input
              ref={structuredFileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void handleImportStructured(file)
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

            {sortedTexts.length > 0 && (
              <ul className="mt-4 space-y-2">
                {sortedTexts.map((textRecord) => {
                  const chapterTotal = textRecord.booksIndex.reduce(
                    (sum, b) => sum + b.chapters,
                    0,
                  )
                  return (
                    <li key={textRecord.id}>
                      <button
                        type="button"
                        disabled={textRecord.id === undefined}
                        onClick={() =>
                          textRecord.id !== undefined &&
                          onOpenStructuredBible(textRecord.id, 1, 1)
                        }
                        className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-[#faf6ee] px-3.5 py-2.5 text-left active:bg-amber-100 disabled:opacity-50"
                      >
                        <span className="flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#1c1917] px-2 font-serif text-xs font-bold text-amber-100">
                          {textRecord.shortName}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-serif text-base font-semibold text-stone-900">
                            {textRecord.name}
                          </span>
                          <span className="block truncate text-xs text-stone-500">
                            {textRecord.booksIndex.length} libros · {chapterTotal.toLocaleString('es-ES')} capítulos ·
                            versículos resaltables
                          </span>
                        </span>
                        <ChevronRight className="h-5 w-5 shrink-0 text-stone-400" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {/* Biblias .md/.pdf subidas por el usuario (categoría 'bible') */}
          <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
                <BookOpen className="h-5 w-5 text-amber-700" />
                Biblias subidas (.md / .pdf)
              </h2>
              <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-bold text-stone-600">
                {sortedBibles.length}
              </span>
            </div>

            {!bibleBooks ? (
              <p className="mt-3 text-sm text-stone-500">Cargando tus Biblias…</p>
            ) : sortedBibles.length === 0 ? (
              <>
                <p className="mt-2 text-sm leading-relaxed text-stone-500">
                  Todavía no has subido ninguna Biblia en archivo. Importa un .md o .pdf y
                  clasifícalo como «Biblia» para leerlo desde aquí.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('books')}
                  className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-50 px-4 text-sm font-semibold text-amber-900 active:bg-amber-100"
                >
                  <FileUp className="h-5 w-5" />
                  Subir una Biblia (.md o .pdf)
                </button>
              </>
            ) : (
              <ul className="mt-3 space-y-2">
                {sortedBibles.map((book) => {
                  const percent =
                    book.totalUnits > 0
                      ? Math.round((book.currentUnit / book.totalUnits) * 100)
                      : 0
                  return (
                    <li key={book.id}>
                      <button
                        type="button"
                        disabled={book.id === undefined}
                        onClick={() => book.id !== undefined && onOpenBook(book.id)}
                        className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-[#faf6ee] px-3.5 py-2.5 text-left active:bg-amber-100 disabled:opacity-50"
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
                            {book.currentUnit} de {book.totalUnits} ({percent}%)
                          </span>
                          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-stone-200">
                            <span
                              className="block h-full rounded-full bg-amber-500"
                              style={{ width: `${percent}%` }}
                            />
                          </span>
                        </span>
                        <ChevronRight className="h-5 w-5 shrink-0 text-stone-400" />
                      </button>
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
          {/* Filtro por color */}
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
                  ? 'bg-[#1c1917] text-white'
                  : 'border border-stone-200 bg-white text-stone-600 active:bg-stone-100'
              }`}
            >
              Todos ({highlightCounts.all})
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
                      ? 'bg-[#1c1917] text-white'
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
                ? 'Aún no tienes resaltados. Abre una Biblia estructurada en «Mis Biblias», toca algunos versículos y guárdalos con un color.'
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
                        style={{ backgroundColor: HIGHLIGHT_COLORS[highlight.color].bg }}
                      />
                      <div className="min-w-0 flex-1 p-4">
                        <p className="line-clamp-3 font-serif text-base leading-relaxed text-stone-800">
                          “{highlight.text}”
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-bold text-stone-900">{highlight.referenceLabel}</span>
                          {highlight.versionShortName && (
                            <span className="rounded-full bg-stone-100 px-2 py-0.5 font-semibold text-stone-600">
                              {highlight.versionShortName}
                            </span>
                          )}
                          <span
                            className="flex items-center gap-1 font-medium text-stone-500"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-black/10"
                              style={{ backgroundColor: HIGHLIGHT_COLORS[highlight.color].hex }}
                            />
                            {HIGHLIGHT_COLORS[highlight.color].label}
                          </span>
                          <span className="text-stone-400">
                            {new Date(highlight.createdAt).toLocaleDateString('es-ES', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>

                        <div className="mt-3 flex gap-2">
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
                            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1c1917] px-3 text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-40"
                          >
                            <BookOpen className="h-5 w-5" />
                            Ir al capítulo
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
