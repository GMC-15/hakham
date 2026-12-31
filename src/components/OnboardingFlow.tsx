import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BookOpen,
  Check,
  Download,
  Library,
  Minus,
  Plus,
  Search,
  Sun,
  TrendingUp,
} from 'lucide-react'
import { hakhamDB, updateSettings } from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { todayLocalISO } from '../lib/dates'
import { formatTargetDate } from '../lib/reading'
import { PLAN_2027_TITLE } from '../data/chronologicalPlan'
import { detectInstallVariant } from '../lib/installPrompt'
import { enableReminders } from '../lib/notify'
import {
  fetchCatalog,
  downloadCatalogEntry,
  type CatalogEntry,
} from '../services/bibleCatalog'

const STEP_COUNT = 5

interface OnboardingFlowProps {
  onComplete: () => void
  /** Valores ya guardados (App solo monta el flujo con settings cargados). */
  initialAnnualGoal: number
  initialActiveTextId: number | null
  initialPlanStartDate: string | null
  remindersEnabled: boolean
}

/**
 * Recorrido guiado de primera vez (máx. 5 pantallas): bienvenida, recorrido por
 * la app, configuración del Año Bíblico 2027, selección de Biblias y
 * preferencias finales. Al terminar guarda la configuración en Dexie
 * (onboardingCompleted, planStartDate, meta anual, versión activa) y cerrarse
 * deriva de ese flag en App. Nunca bloquea: se puede omitir y continuar sin
 * conexión (las descargas de Biblias se pueden hacer luego en Mis Biblias).
 */
export function OnboardingFlow({
  onComplete,
  initialAnnualGoal,
  initialActiveTextId,
  initialPlanStartDate,
  remindersEnabled,
}: OnboardingFlowProps) {
  const { t } = useTranslation()
  const installedTexts = useLiveQuery(() => hakhamDB.bibleTexts.toArray(), [])
  const [step, setStep] = useState(0)
  const [startMode, setStartMode] = useState<'day1' | 'today'>(
    initialPlanStartDate && initialPlanStartDate !== '2027-01-01' ? 'today' : 'day1',
  )
  const [annualGoal, setAnnualGoal] = useState(initialAnnualGoal)
  const [selectedTextId, setSelectedTextId] = useState<number | null>(initialActiveTextId)
  const [reminderMsg, setReminderMsg] = useState<string | null>(null)
  const [reminderBusy, setReminderBusy] = useState(false)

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
  const [downloadError, setDownloadError] = useState<string | null>(null)

  // Catálogo al llegar al paso de Biblias (y al reabrirlo).
  useEffect(() => {
    if (step !== 3) return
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
            'Sin conexión: necesitas internet solo para descargar una nueva versión; tus Biblias ya guardadas siguen funcionando offline. Puedes continuar y descargarla luego.',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setCatalogSettled(true)
      })
    return () => {
      cancelled = true
    }
  }, [step])

  const handleToggleReminders = async () => {
    if (reminderBusy) return
    if (remindersEnabled) {
      await updateSettings({ remindersEnabled: false })
      setReminderMsg('Recordatorios desactivados.')
      return
    }
    setReminderBusy(true)
    try {
      setReminderMsg(await enableReminders())
    } finally {
      setReminderBusy(false)
    }
  }

  const handleDownload = async (entry: CatalogEntry) => {
    setDownloadingKey(entry.key)
    setDownloadProgress(null)
    setDownloadError(null)
    try {
      const result = await downloadCatalogEntry(entry, (fraction, loadedBytes) => {
        setDownloadProgress({ fraction, loadedBytes })
      })
      setSelectedTextId(result.textId)
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : 'No se pudo descargar la Biblia. Revisa tu conexión e inténtalo de nuevo.',
      )
    } finally {
      setDownloadingKey(null)
      setDownloadProgress(null)
    }
  }

  const complete = async () => {
    await updateSettings({
      onboardingCompleted: true,
      onboardingCompletedAt: Date.now(),
      planStartDate: startMode === 'day1' ? '2027-01-01' : todayLocalISO(),
      annualBookGoal: annualGoal,
      ...(selectedTextId
        ? { activeBibleTextId: selectedTextId, activeBibleBookId: null }
        : {}),
    })
    onComplete()
  }

  const isIOS = detectInstallVariant(
    navigator.userAgent,
    navigator.platform,
    navigator.maxTouchPoints,
  )
  const showIOSHint =
    isIOS === 'safari' &&
    !window.matchMedia('(display-mode: standalone)').matches &&
    (navigator as Navigator & { standalone?: boolean }).standalone !== true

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

  const selectedTextName =
    (installedTexts ?? []).find((t) => t.id === selectedTextId)?.name ??
    (installedTexts ?? []).find((t) => t.id === initialActiveTextId)?.name ??
    null

  const planStartLabel =
    startMode === 'day1' ? formatTargetDate('2027-01-01') : formatTargetDate(todayLocalISO())

  const tourAreas = [
    {
      Icon: Sun,
      title: t('nav.home'),
      text: 'Leer ahora y Continuar lectura, con auto-marcado inteligente y un recordatorio amable si llevas 2 días sin leer.',
    },
    {
      Icon: BookOpen,
      title: t('nav.bible'),
      text: 'Tu plan Año Cronológico 2027, cambio entre versiones offline, resaltado y comentarios por versículo, y tarjetas para compartir.',
    },
    {
      Icon: Library,
      title: t('nav.books'),
      text: 'Tu biblioteca personal en MD/PDF, totalmente independiente del plan bíblico.',
    },
    {
      Icon: TrendingUp,
      title: t('nav.progress'),
      text: 'Estadísticas de tu año, racha y respaldo local en JSON.',
    },
  ]

  return (
    <div className="pt-safe pb-safe fixed inset-0 z-[80] overflow-y-auto bg-[#F9F6F0] text-stone-900">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-5 py-6">
        {/* Indicador de progreso + Omitir */}
        <div className="flex items-center justify-between">
          <div className="flex gap-1.5" aria-label={`Paso ${step + 1} de ${STEP_COUNT}`}>
            {Array.from({ length: STEP_COUNT }, (_, i) => (
              <span
                key={i}
                className={`h-2 rounded-full transition-all ${
                  i === step ? 'w-6 bg-amber-600' : i < step ? 'w-2 bg-amber-600/60' : 'w-2 bg-stone-300'
                }`}
              />
            ))}
          </div>
          {step < STEP_COUNT - 1 && (
            <button
              type="button"
              onClick={() => void complete()}
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-stone-500 active:bg-stone-200/60"
            >
              Omitir
            </button>
          )}
        </div>

        <div className="flex-1 py-6">
          {step === 0 && (
            <div className="flex flex-col items-center pt-6 text-center">
              <span className="flex h-24 w-24 items-center justify-center rounded-3xl bg-[#1A1513] p-3 shadow-lg">
                <img src="/logo.png" alt="" className="h-full w-full object-contain" />
              </span>
              <h1 className="mt-6 font-serif text-4xl font-bold tracking-[0.18em]">HAKHAM</h1>
              <p className="mt-1 text-[11px] font-semibold tracking-[0.34em] text-[#997706]">
                SABIDURÍA DIARIA
              </p>
              <p className="mt-5 max-w-xs text-base leading-relaxed text-stone-600">
                Tu Año Cronológico 2027 y tu reto personal de lectura, paso a paso cada día —
                100 % local y offline, en tu dispositivo.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-1.5">
                {['365 días', '11 versiones', '100 % offline'].map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-stone-600 shadow-sm"
                  >
                    {chip}
                  </span>
                ))}
              </div>
              {showIOSHint && (
                <p className="mt-6 w-full rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-left text-sm leading-relaxed text-amber-950">
                  En iPhone puedes añadir Hakham a tu pantalla de inicio: toca{' '}
                  <strong>Compartir</strong> →{' '}
                  <strong>Añadir a pantalla de inicio</strong>.
                </p>
              )}
            </div>
          )}

          {step === 1 && (
            <div>
              <h2 className="font-serif text-2xl font-semibold">Tu lectura, cada día</h2>
              <p className="mt-1 text-sm text-stone-500">
                Cuatro áreas sencillas, sin distracciones.
              </p>
              <ul className="mt-5 space-y-3">
                {tourAreas.map(({ Icon, title, text }) => (
                  <li
                    key={title}
                    className="flex gap-3 rounded-3xl border border-stone-200 bg-white p-4 shadow-sm"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-[#997706]">
                      <Icon className="h-6 w-6" />
                    </span>
                    <span>
                      <span className="block font-serif text-base font-semibold">{title}</span>
                      <span className="mt-0.5 block text-sm leading-relaxed text-stone-600">
                        {text}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {step === 2 && (
            <div>
              <h2 className="font-serif text-2xl font-semibold">Configura tu Año Bíblico 2027</h2>
              <div className="mt-4 rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
                <p className="font-serif text-lg font-semibold">{PLAN_2027_TITLE}</p>
                <p className="mt-1 text-sm leading-relaxed text-stone-600">
                  De Génesis a Apocalipsis siguiendo el desarrollo de la historia bíblica: 365
                  días · 66 libros · 1.189 capítulos.
                </p>
              </div>

              <p className="mt-5 text-xs font-semibold tracking-wide text-stone-500 uppercase">
                ¿Cuándo quieres empezar?
              </p>
              <div className="mt-2 space-y-2" role="radiogroup" aria-label="Inicio del plan">
                {(
                  [
                    {
                      id: 'day1',
                      title: 'Día 1 · 1 de enero de 2027',
                      text: 'Empiezas desde el principio, a tu ritmo.',
                    },
                    {
                      id: 'today',
                      title: 'Sincronizado desde hoy',
                      text: `Hoy será tu Día 1 (${formatTargetDate(todayLocalISO())}).`,
                    },
                  ] as const
                ).map((opt) => {
                  const selected = startMode === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setStartMode(opt.id)}
                      className={`flex w-full items-start gap-3 rounded-2xl border-2 p-4 text-left ${
                        selected
                          ? 'border-amber-500 bg-amber-50'
                          : 'border-stone-200 bg-white'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                          selected ? 'border-amber-600 bg-amber-600 text-white' : 'border-stone-300'
                        }`}
                      >
                        {selected && <Check className="h-4 w-4" strokeWidth={3} />}
                      </span>
                      <span>
                        <span className="block font-semibold">{opt.title}</span>
                        <span className="mt-0.5 block text-sm text-stone-500">{opt.text}</span>
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="mt-5 flex items-center justify-between gap-3 rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
                <div>
                  <p className="font-semibold">Meta anual de libros</p>
                  <p className="mt-0.5 text-sm text-stone-500">
                    Libros personales terminados en el año (las Biblias no cuentan).
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={annualGoal <= 1}
                    onClick={() => setAnnualGoal((g) => Math.max(1, g - 1))}
                    aria-label="Reducir meta anual de libros"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-200 active:bg-stone-100 disabled:opacity-35"
                  >
                    <Minus className="h-5 w-5" />
                  </button>
                  <span className="w-8 text-center font-serif text-xl font-semibold">{annualGoal}</span>
                  <button
                    type="button"
                    disabled={annualGoal >= 30}
                    onClick={() => setAnnualGoal((g) => Math.min(30, g + 1))}
                    aria-label="Aumentar meta anual de libros"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-200 active:bg-stone-100 disabled:opacity-35"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2 className="font-serif text-2xl font-semibold">Selecciona tus Biblias</h2>
              <p className="mt-1 text-sm leading-relaxed text-stone-500">
                Descarga una o varias versiones para leerlas sin conexión y marca cuál será tu
                versión activa para «Leer ahora». Puedes hacerlo luego en Mis Biblias.
              </p>

              {catalogNotice && (
                <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {catalogNotice}
                </p>
              )}
              {downloadError && (
                <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
                  {downloadError}
                </p>
              )}

              <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-stone-400" />
                  <input
                    value={catalogQuery}
                    onChange={(e) => setCatalogQuery(e.target.value)}
                    placeholder="Buscar versión…"
                    inputMode="search"
                    aria-label="Buscar en el catálogo"
                    className="min-h-12 w-full rounded-2xl border border-stone-200 bg-white pr-3 pl-11 text-base text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
                  />
                </div>
                <select
                  value={langFilter}
                  onChange={(e) => setLangFilter(e.target.value)}
                  aria-label="Filtrar por idioma"
                  className="min-h-12 rounded-2xl border border-stone-200 bg-white px-3 text-base text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
                >
                  {languageOptions.map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                  <option value="all">Todos</option>
                </select>
              </div>

              {!catalogSettled ? (
                <p className="mt-5 text-sm text-stone-500">Cargando el catálogo…</p>
              ) : filteredCatalog.length === 0 ? (
                <p className="mt-5 text-sm leading-relaxed text-stone-500">
                  Sin conexión por ahora: puedes continuar y descargar tu Biblia luego desde
                  Biblia → Mis Biblias cuando tengas internet.
                </p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {filteredCatalog.map((entry) => {
                    const installed = (installedTexts ?? []).find(
                      (t) => t.versionId === entry.id || t.shortName === entry.shortName,
                    )
                    const busy = downloadingKey === entry.key
                    const isSelected = installed !== undefined && selectedTextId === installed.id
                    return (
                      <li
                        key={entry.key}
                        className={`rounded-2xl px-3.5 py-2.5 ${
                          isSelected
                            ? 'bg-amber-50 ring-2 ring-amber-500'
                            : 'bg-white shadow-sm'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#1A1513] px-2 font-serif text-[11px] font-bold text-amber-100">
                            {entry.shortName}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-serif text-base font-semibold">
                              {entry.name}
                            </span>
                            <span className="block truncate text-xs text-stone-500">
                              {entry.languageLabel}
                              {entry.books ? ` · ${entry.books} libros` : ''}
                              {entry.downloadSizeKB
                                ? ` · ~${(entry.downloadSizeKB / 1024).toFixed(1).replace('.', ',')} MB`
                                : ''}
                              {installed ? ' · Instalada' : ''}
                            </span>
                          </span>
                          {installed && installed.id !== undefined ? (
                            <button
                              type="button"
                              onClick={() => setSelectedTextId(installed.id ?? null)}
                              aria-pressed={isSelected}
                              className={`min-h-11 shrink-0 rounded-xl px-3.5 text-sm font-semibold ${
                                isSelected
                                  ? 'bg-emerald-700 text-white'
                                  : 'border border-stone-300 bg-white text-stone-700 active:bg-stone-100'
                              }`}
                            >
                              {isSelected ? 'Activa' : 'Usar esta'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy || downloadingKey !== null}
                              onClick={() => void handleDownload(entry)}
                              className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-amber-100 px-3.5 text-sm font-semibold text-stone-900 active:bg-amber-200 disabled:opacity-50"
                            >
                              <Download className="h-4 w-4" />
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
                                    downloadProgress?.fraction !== null &&
                                    downloadProgress?.fraction !== undefined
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
            </div>
          )}

          {step === 4 && (
            <div>
              <h2 className="font-serif text-2xl font-semibold">Preferencias y listo</h2>

              <div className="mt-4 rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
                <button
                  type="button"
                  role="switch"
                  aria-checked={remindersEnabled}
                  disabled={reminderBusy}
                  onClick={() => void handleToggleReminders()}
                  className="flex min-h-12 w-full items-center justify-between gap-3 text-left disabled:opacity-50"
                >
                  <span>
                    <span className="block font-semibold">Recordatorios de lectura</span>
                    <span className="mt-0.5 block text-sm text-stone-500">
                      Un aviso amable si llevas 2 días sin leer.
                    </span>
                  </span>
                  <span
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                      remindersEnabled ? 'bg-amber-600' : 'bg-stone-300'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
                        remindersEnabled ? 'left-[22px]' : 'left-0.5'
                      }`}
                    />
                  </span>
                </button>
                <p className="mt-1 text-[11px] leading-relaxed text-stone-400">
                  Sin servidor: el aviso dentro de la app siempre funciona; las notificaciones
                  con la app cerrada dependen del navegador y del sistema.
                </p>
                {reminderMsg && (
                  <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                    {reminderMsg}
                  </p>
                )}
              </div>

              <div className="mt-4 rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
                  Tu configuración
                </p>
                <dl className="mt-2.5 space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Plan</dt>
                    <dd className="text-right font-medium">{PLAN_2027_TITLE}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Inicio</dt>
                    <dd className="text-right font-medium">{planStartLabel}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Biblia activa</dt>
                    <dd className="text-right font-medium">
                      {selectedTextName ?? 'La descargarás luego desde Biblia'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-stone-500">Meta anual de libros</dt>
                    <dd className="text-right font-medium">{annualGoal} libros</dd>
                  </div>
                </dl>
              </div>
            </div>
          )}
        </div>

        {/* Navegación del recorrido */}
        <div className="flex items-center gap-2 pt-2">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="min-h-12 rounded-2xl border-2 border-stone-300 bg-white px-5 text-sm font-semibold text-stone-700 active:bg-stone-100"
            >
              Atrás
            </button>
          ) : (
            <span className="flex-1" />
          )}
          <div className="flex-1" />
          {step < STEP_COUNT - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEP_COUNT - 1, s + 1))}
              className="min-h-12 flex-1 rounded-2xl bg-[#1A1513] px-6 text-base font-semibold text-white active:bg-stone-800"
            >
              Siguiente
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void complete()}
              className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-6 text-base font-bold text-stone-900 active:bg-amber-400"
            >
              <BookOpen className="h-5 w-5" />
              Comenzar mi lectura
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
