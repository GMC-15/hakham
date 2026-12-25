import { useRef, useState } from 'react'
import {
  BellRing,
  BookOpen,
  CalendarCheck,
  Download,
  FileUp,
  Flame,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  Target,
  Type,
} from 'lucide-react'
import { hakhamDB, DEFAULT_SETTINGS, updateSettings } from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  computeStreak,
  formatTargetDate,
} from '../lib/reading'
import {
  DEFAULT_ANNUAL_BOOK_GOAL,
  downloadBackup,
  parseBackupJson,
  restoreBackup,
  type HakhamBackup,
} from '../lib/backup'
import { daysBetweenLocalISO, todayLocalISO } from '../lib/dates'
import { trySendInactivityNotification } from '../lib/notify'
import {
  isAdminPinConfigured,
  useRoleMode,
  verifyAdminPin,
} from '../utils/roleMode'

const THEME_LABELS: Record<string, string> = {
  light: 'Blanco',
  sepia: 'Sepia',
  charcoal: 'Carbón',
  oled: 'OLED',
}

function formatPercent(value: number): string {
  return `${value.toFixed(1).replace('.', ',')} %`
}

export function ProgressView() {
  const plan = useLiveQuery(() => hakhamDB.biblePlan.orderBy('id').toArray(), [])
  const books = useLiveQuery(() => hakhamDB.books.orderBy('createdAt').toArray(), [])
  const settings = useLiveQuery(() => hakhamDB.settings.get(1), [])
  const todayLogs = useLiveQuery(
    () => hakhamDB.bookDailyLogs.where('date').equals(todayLocalISO()).toArray(),
    [],
  )

  const [backupStatus, setBackupStatus] = useState<string | null>(null)
  const [backupIsError, setBackupIsError] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)
  const [pendingBackup, setPendingBackup] = useState<HakhamBackup | null>(null)
  const [reminderStatus, setReminderStatus] = useState<string | null>(null)
  const { isAdmin, setRole } = useRoleMode()
  const [showPinEntry, setShowPinEntry] = useState(false)
  const [pinValue, setPinValue] = useState('')
  const [pinError, setPinError] = useState<string | null>(null)
  const versionTapCount = useRef(0)
  const lastVersionTapAt = useRef(0)
  const pinConfigured = isAdminPinConfigured()
  const backupFileRef = useRef<HTMLInputElement>(null)

  if (!plan || !books) {
    return <p className="py-10 text-center text-sm text-stone-500">Cargando tu progreso…</p>
  }

  const completed = plan.filter((d) => d.completed)
  const streak = computeStreak(plan)
  const total = plan.length
  const annualPercent = (completed.length / 365) * 100
  const seededPercent = total > 0 ? Math.round((completed.length / total) * 100) : 0
  // La meta anual cuenta SOLO libros personales; las Biblias nunca suman aquí.
  const personalBooks = books.filter((b) => b.category === 'book')
  const finishedBooks = personalBooks.filter(
    (b) => b.completedAt != null || b.currentUnit >= b.totalUnits,
  )
  const todayLogByBook = new Map(
    (todayLogs ?? []).map((log) => [log.bookId, log] as const),
  )
  // Páginas leídas: libro terminado = todas sus páginas; en curso = hasta la anterior.
  const pagesRead = books.reduce(
    (sum, b) => sum + (b.currentUnit >= b.totalUnits ? b.totalUnits : Math.max(0, b.currentUnit - 1)),
    0,
  )
  const effectiveSettings = settings ?? DEFAULT_SETTINGS
  const annualGoal = effectiveSettings.annualBookGoal ?? DEFAULT_ANNUAL_BOOK_GOAL
  const goalPercent = annualGoal > 0 ? Math.round((finishedBooks.length / annualGoal) * 100) : 0
  const remainingSeeded = total - completed.length
  const suggestedPerWeek = remainingSeeded > 0 ? Math.ceil(remainingSeeded / 7) : 0

  const stats = [
    {
      Icon: CalendarCheck,
      label: '% Año Bíblico',
      value: formatPercent(annualPercent),
      hint: `${completed.length} de 365 días`,
    },
    {
      Icon: Flame,
      label: 'Racha actual',
      value: `${streak} ${streak === 1 ? 'día' : 'días'}`,
      hint: streak > 0 ? 'Sigue así, no rompas la cadena' : 'Completa hoy para empezar',
    },
    {
      Icon: BookOpen,
      label: 'Libros · meta anual',
      value: `${finishedBooks.length}/${annualGoal}`,
      hint: `${goalPercent} % de la meta · ${personalBooks.length} en biblioteca`,
    },
    {
      Icon: Target,
      label: 'Páginas leídas',
      value: String(pagesRead),
      hint: 'Totales en todos tus libros',
    },
  ]

  const changeAnnualGoal = (next: number) => {
    const clamped = Math.min(99, Math.max(1, next))
    void updateSettings({ annualBookGoal: clamped })
  }

  // Acceso discreto al modo administrador: 5 toques en el texto de versión o el botón.
  const startAdminActivation = () => {
    setShowPinEntry(true)
    setPinError(null)
    setPinValue('')
  }

  const handleVersionTap = () => {
    const now = Date.now()
    if (now - lastVersionTapAt.current > 1500) versionTapCount.current = 0
    lastVersionTapAt.current = now
    versionTapCount.current += 1
    if (versionTapCount.current >= 5) {
      versionTapCount.current = 0
      if (!isAdmin) startAdminActivation()
    }
  }

  const handleActivateAdmin = async () => {
    setPinError(null)
    if (!pinConfigured) {
      setRole('admin')
      setShowPinEntry(false)
      return
    }
    if (!pinValue) {
      setPinError('Escribe el PIN de administrador.')
      return
    }
    const ok = await verifyAdminPin(pinValue).catch(() => false)
    if (ok) {
      setRole('admin')
      setShowPinEntry(false)
      setPinValue('')
    } else {
      setPinError('PIN incorrecto.')
    }
  }

  const remindersEnabled = effectiveSettings.remindersEnabled === true

  const handleToggleReminders = async () => {
    if (remindersEnabled) {
      await updateSettings({ remindersEnabled: false })
      setReminderStatus('Recordatorios desactivados. El aviso dentro de la app seguirá apareciendo si pasas 2 días sin leer.')
      return
    }
    // El permiso se pide únicamente al activar, y solo si la API existe.
    if (typeof Notification === 'undefined') {
      setReminderStatus(
        'Este navegador no soporta notificaciones locales (en iPhone, instala la PWA desde Compartir → Añadir a pantalla de inicio). El aviso dentro de la app seguirá funcionando.',
      )
      return
    }
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      await updateSettings({ remindersEnabled: false })
      setReminderStatus(
        'Permiso denegado: solo verás el aviso dentro de la app (tarjeta «¡Te extrañamos!» en Hoy).',
      )
      return
    }
    await updateSettings({ remindersEnabled: true })
    const fresh = await hakhamDB.settings.get(1)
    const today = todayLocalISO()
    const sent = await trySendInactivityNotification(
      { ...effectiveSettings, ...fresh, remindersEnabled: true },
      {
        daysSinceActive: fresh?.lastActiveDate
          ? daysBetweenLocalISO(fresh.lastActiveDate, today)
          : null,
        daysSinceBibleRead: fresh?.lastBibleReadDate
          ? daysBetweenLocalISO(fresh.lastBibleReadDate, today)
          : null,
      },
    )
    setReminderStatus(
      sent
        ? 'Recordatorios activados. Te enviamos el aviso de hoy.'
        : 'Recordatorios activados. Si pasas 2 días sin abrir la app o sin leer, te avisaremos (máx. 1 vez al día).',
    )
  }

  const handleExport = async () => {
    setBackupBusy(true)
    setBackupIsError(false)
    try {
      const bytes = await downloadBackup()
      const kb = Math.round((bytes / 1024) * 10) / 10
      setBackupStatus(`Respaldo exportado (${kb} KB). Guárdalo en un lugar seguro.`)
    } catch {
      setBackupIsError(true)
      setBackupStatus('No se pudo generar el respaldo.')
    } finally {
      setBackupBusy(false)
    }
  }

  const handleBackupFile = async (file: File) => {
    setBackupBusy(true)
    setBackupIsError(false)
    setBackupStatus(null)
    try {
      const parsed = parseBackupJson(await file.text())
      setPendingBackup(parsed)
      setBackupStatus(
        `Respaldo del ${new Date(parsed.exportedAt).toLocaleDateString('es-ES')} · ${parsed.biblePlan.length} días · ${parsed.books.length} libros. Revisa y confirma para restaurarlo.`,
      )
    } catch (err) {
      setBackupIsError(true)
      setBackupStatus(err instanceof Error ? err.message : 'No se pudo leer el respaldo.')
    } finally {
      setBackupBusy(false)
    }
  }

  const handleRestore = async () => {
    if (!pendingBackup) return
    setBackupBusy(true)
    setBackupIsError(false)
    try {
      const summary = await restoreBackup(pendingBackup)
      setPendingBackup(null)
      setBackupStatus(
        `Respaldo restaurado: ${summary.planDays} días del plan, ${summary.books} libros y ${summary.highlights} resaltados.` +
          (summary.pdfBooks > 0
            ? ` Los ${summary.pdfBooks} PDF no viajan en el respaldo: reimporta sus archivos; su progreso quedó guardado en la ficha.`
            : ''),
      )
    } catch {
      setBackupIsError(true)
      setBackupStatus('No se pudo restaurar el respaldo.')
    } finally {
      setBackupBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="px-1 pt-1">
        <h1 className="font-serif text-3xl font-semibold text-stone-900">Progreso</h1>
        <p className="mt-1 text-sm text-stone-500">Tu constancia, día tras día.</p>
      </div>

      <section className="grid grid-cols-2 gap-3">
        {stats.map(({ Icon, label, value, hint }) => (
          <div key={label} className="rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
            <Icon className="h-6 w-6 text-amber-700" />
            <p className="mt-2 font-serif text-2xl font-semibold text-stone-900">{value}</p>
            <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">{label}</p>
            <p className="mt-1 text-xs text-stone-400">{hint}</p>
          </div>
        ))}
      </section>

      {/* Año Bíblico: barra anual + mapa de días */}
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-serif text-lg font-semibold text-stone-900">Año Bíblico</h2>
          <span className="font-serif text-xl font-semibold text-stone-900">
            {formatPercent(annualPercent)}
          </span>
        </div>
        <p className="mt-1 text-sm text-stone-500">
          {completed.length} de 365 días completados
          {total < 365
            ? ` · plan cargado: ${total} días (${seededPercent} % de lo cargado)`
            : ''}
          .
        </p>
        <div
          className="mt-3 h-2.5 overflow-hidden rounded-full bg-stone-200"
          role="progressbar"
          aria-valuenow={Math.round(annualPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Porcentaje del Año Bíblico completado"
        >
          <div
            className="h-full rounded-full bg-amber-500 transition-all"
            style={{ width: `${total >= 365 ? annualPercent : seededPercent}%` }}
          />
        </div>
        <div
          className="mt-4 flex flex-wrap gap-1.5"
          aria-label={`${completed.length} de ${total} días completados`}
        >
          {plan.map((day) => (
            <span
              key={day.id}
              title={`Día ${day.id}: ${day.passages.join(' · ')}`}
              className={`flex h-8 w-8 items-center justify-center rounded-lg text-[10px] font-bold ${
                day.completed ? 'bg-emerald-700 text-white' : 'bg-stone-100 text-stone-500'
              }`}
            >
              {day.id}
            </span>
          ))}
        </div>
        {remainingSeeded > 0 && (
          <p className="mt-4 rounded-2xl bg-[#faf6ee] px-4 py-3 text-sm text-stone-700">
            Para terminar lo sembrado esta semana, lee unos{' '}
            <strong className="text-stone-900">{suggestedPerWeek}</strong> días.
          </p>
        )}
      </section>

      {/* Libros vs meta anual */}
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-lg font-semibold text-stone-900">Libros</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
              Meta anual
            </span>
            <button
              type="button"
              onClick={() => changeAnnualGoal(annualGoal - 1)}
              disabled={annualGoal <= 1}
              aria-label="Reducir meta anual de libros"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-200 text-stone-700 active:bg-stone-100 disabled:opacity-35"
            >
              <Minus className="h-5 w-5" />
            </button>
            <span className="w-8 text-center font-serif text-lg font-semibold text-stone-900">
              {annualGoal}
            </span>
            <button
              type="button"
              onClick={() => changeAnnualGoal(annualGoal + 1)}
              disabled={annualGoal >= 99}
              aria-label="Aumentar meta anual de libros"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-200 text-stone-700 active:bg-stone-100 disabled:opacity-35"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuenow={Math.min(goalPercent, 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Libros terminados frente a la meta anual">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all"
            style={{ width: `${Math.min(goalPercent, 100)}%` }}
          />
        </div>
        <p className="mt-1.5 text-xs text-stone-400">
          {finishedBooks.length} terminado{finishedBooks.length === 1 ? '' : 's'} de {annualGoal}{' '}
          este año ({goalPercent} %) · Las Biblias no cuentan para la meta anual.
        </p>

        {books.length === 0 ? (
          <p className="mt-3 text-sm text-stone-500">
            Todavía no tienes libros. Añade el primero en la pestaña Libros.
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {books.map((book) => {
              const percentBook =
                book.totalUnits > 0 ? Math.round((book.currentUnit / book.totalUnits) * 100) : 0
              return (
                <li key={book.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 truncate font-serif text-base font-semibold text-stone-900">
                      {book.title}
                    </p>
                    <span className="shrink-0 text-xs font-bold text-stone-500">{percentBook}%</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-stone-800"
                      style={{ width: `${percentBook}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-stone-400">
                    {book.currentUnit}/{book.totalUnits} páginas
                    {book.targetDate ? ` · meta ${formatTargetDate(book.targetDate)}` : ''}
                    {(() => {
                      const log = book.id !== undefined ? todayLogByBook.get(book.id) : undefined
                      if (!log || log.creditedDays < 1) return null
                      return (
                        <span className="font-semibold text-emerald-700">
                          {' · Meta de hoy ✓'}
                          {log.creditedDays >= 2 &&
                            ` (+${log.creditedDays - 1} adelantado)`}
                        </span>
                      )
                    })()}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Respaldo local */}
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
          <ShieldCheck className="h-5 w-5 text-amber-700" />
          Respaldo local
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-stone-500">
          Exporta un JSON ligero con tu progreso del plan, notas, configuración, tus resaltados
          de versículos y el progreso de tus libros. Los archivos PDF no se incluyen (son
          pesados): al restaurarlos, reimporta los PDF y su avance quedará guardado.
        </p>

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            disabled={backupBusy}
            onClick={() => void handleExport()}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1c1917] px-4 text-base font-semibold text-white active:bg-stone-800 disabled:opacity-50"
          >
            <Download className="h-6 w-6" />
            Exportar respaldo (.json)
          </button>
          <button
            type="button"
            disabled={backupBusy}
            onClick={() => backupFileRef.current?.click()}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-stone-200 px-4 text-base font-semibold text-stone-800 active:bg-stone-100 disabled:opacity-50"
          >
            <FileUp className="h-6 w-6" />
            Importar respaldo (.json)
          </button>
          <input
            ref={backupFileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleBackupFile(file)
              e.target.value = ''
            }}
          />
        </div>

        {backupStatus && (
          <p
            className={`mt-3 rounded-xl px-3 py-2 text-sm ${
              backupIsError ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'
            }`}
          >
            {backupStatus}
          </p>
        )}

        {pendingBackup && (
          <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-sm leading-relaxed text-amber-900">
              Restaurar este respaldo <strong>reemplazará</strong> tu progreso actual ({pendingBackup.biblePlan.length} días ·{' '}
              {pendingBackup.books.length} libros · {pendingBackup.bibleHighlights?.length ?? 0} resaltados del {new Date(pendingBackup.exportedAt).toLocaleDateString('es-ES')}). Esta acción no se puede deshacer.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => void handleRestore()}
                className="min-h-11 flex-1 rounded-xl bg-[#1c1917] px-4 text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-50"
              >
                Sí, restaurar respaldo
              </button>
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => {
                  setPendingBackup(null)
                  setBackupStatus(null)
                }}
                className="min-h-11 rounded-xl border border-amber-300 px-4 text-sm font-semibold text-amber-900 active:bg-amber-100"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Recordatorios por inactividad */}
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
          <BellRing className="h-5 w-5 text-amber-700" />
          Recordatorios
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-stone-500">
          Si pasas <strong className="text-stone-700">2 o más días</strong> sin abrir la app o sin
          leer la Biblia, Hakham puede avisarte. El aviso dentro de la app (tarjeta «¡Te
          extrañamos!» en Hoy) siempre funciona, actives o no las notificaciones.
        </p>

        <button
          type="button"
          role="switch"
          aria-checked={remindersEnabled}
          onClick={() => void handleToggleReminders()}
          className="mt-3 flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl px-1 text-left text-base font-medium text-stone-800"
        >
          Notificaciones locales
          <span
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${remindersEnabled ? 'bg-amber-600' : 'bg-stone-300'}`}
          >
            <span
              className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${remindersEnabled ? 'left-[22px]' : 'left-0.5'}`}
            />
          </span>
        </button>

        {reminderStatus && (
          <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {reminderStatus}
          </p>
        )}

        <p className="mt-3 text-[11px] leading-relaxed text-stone-400">
          Nota: Hakham es 100 % local y sin servidor. El aviso dentro de la app siempre funciona;
          las notificaciones con la app totalmente cerrada pueden no entregarse en iOS/Android,
          porque el sistema limita las PWA en segundo plano.
        </p>
      </section>

      {/* Acerca de / Ajustes + acceso discreto al modo administrador */}
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
          <ShieldCheck className="h-5 w-5 text-amber-700" />
          Acerca de / Ajustes
        </h2>

        <div className="mt-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleVersionTap}
            className="font-serif text-lg font-semibold text-stone-900 active:opacity-60"
            aria-label="Hakham versión 1.0"
          >
            Hakham v1.0
          </button>
          <span className="text-right text-[11px] leading-snug text-stone-400">
            Toca 5 veces la versión
            <br />
            para el modo administrador
          </span>
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-stone-400">
          Nota: Hakham es una PWA 100 % local y sin backend; el modo administrador solo controla
          qué controles se muestran en este dispositivo y no sustituye la seguridad de un
          servidor.
        </p>

        {!isAdmin ? (
          showPinEntry ? (
            <div className="mt-3 space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50 p-4">
              {!pinConfigured && (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-900">
                  Sin PIN configurado en `.env` (`VITE_ADMIN_PIN_HASH`): puedes activar el modo
                  administrador sin contraseña. Esto es solo para desarrollo local.
                </p>
              )}
              <div>
                <label
                  htmlFor="admin-pin"
                  className="text-xs font-semibold tracking-wide text-stone-500 uppercase"
                >
                  PIN de administrador
                </label>
                <input
                  id="admin-pin"
                  type="password"
                  autoComplete="off"
                  value={pinValue}
                  onChange={(e) => setPinValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleActivateAdmin()
                  }}
                  placeholder={pinConfigured ? '••••' : 'Sin PIN configurado'}
                  className="mt-1.5 min-h-12 w-full rounded-xl border border-stone-200 bg-white px-3.5 text-base text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
                />
              </div>
              {pinError && <p className="text-sm text-red-600">{pinError}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pinConfigured && !pinValue}
                  onClick={() => void handleActivateAdmin()}
                  className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1c1917] px-4 text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-40"
                >
                  <Lock className="h-4 w-4" />
                  Activar modo administrador
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPinEntry(false)
                    setPinError(null)
                  }}
                  className="min-h-11 rounded-xl border border-stone-200 px-4 text-sm font-semibold text-stone-600 active:bg-stone-100"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={startAdminActivation}
              className="mt-3 flex min-h-11 items-center gap-2 rounded-xl border border-stone-200 px-4 text-sm font-semibold text-stone-500 active:bg-stone-100"
            >
              <Lock className="h-4 w-4" />
              Modo administrador
            </button>
          )
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-amber-500 px-3 py-1.5 text-[11px] font-bold tracking-widest text-stone-900">
              ADMIN · SOLO ESTA SESIÓN
            </span>
            <button
              type="button"
              onClick={() => setRole('user')}
              className="min-h-11 rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-700 active:bg-red-100"
            >
              Salir de modo administrador
            </button>
          </div>
        )}
      </section>

      {/* Ajustes de lectura actuales */}
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
          <Type className="h-5 w-5 text-amber-700" />
          Lector
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt className="text-xs font-semibold tracking-wide text-stone-400 uppercase">Tema</dt>
            <dd className="mt-0.5 font-medium text-stone-900">{THEME_LABELS[effectiveSettings.theme]}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-stone-400 uppercase">Fuente</dt>
            <dd className="mt-0.5 font-medium text-stone-900">
              {effectiveSettings.fontFamily === 'serif' ? 'Serif' : 'Sans'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-stone-400 uppercase">Tamaño</dt>
            <dd className="mt-0.5 font-medium text-stone-900">{effectiveSettings.fontSize}px</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-stone-400 uppercase">Atenuador cálido</dt>
            <dd className="mt-0.5 font-medium text-stone-900">{effectiveSettings.warmDimmer} %</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-stone-400">
          Cambia estos ajustes desde el lector (icono de engranaje) mientras lees.
        </p>
      </section>
    </div>
  )
}
