import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Archive,
  Check,
  ChevronDown,
  ChevronUp,
  HeartHandshake,
  RefreshCw,
  Trash2,
  Video,
} from 'lucide-react'
import { fetchMeeting } from '../services/prayerMeeting'

export type PrayerStatus = 'pending' | 'prayed' | 'answered' | 'archived'
type StatusFilter = 'all' | PrayerStatus

export interface AdminPrayerItem {
  id: string
  clientRequestId: string
  name: string | null
  requestText: string
  status: PrayerStatus
  createdAt: string
}

interface ListResponse {
  items: AdminPrayerItem[]
  nextCursor: string | null
  pendingCount: number
  totalCount: number
}

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'pending', label: 'Por orar' },
  { value: 'prayed', label: 'Orado' },
  { value: 'answered', label: 'Respondido' },
  { value: 'archived', label: 'Archivado' },
  { value: 'all', label: 'Todos' },
]

const SERVER_NOTICE =
  'Esta sección requiere conexión y verificación en línea. Tus herramientas locales siguen activas.'

/** Bandeja de pedidos de oración (solo administrador, paginada por cursor). */
export function AdminPrayerInbox() {
  const [filter, setFilter] = useState<StatusFilter>('pending')
  const [items, setItems] = useState<AdminPrayerItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [pendingCount, setPendingCount] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const requestSeq = useRef(0)

  const load = useCallback(
    async (mode: 'reset' | 'more') => {
      const seq = ++requestSeq.current
      if (mode === 'reset') setLoading(true)
      else setLoadingMore(true)
      setError(null)
      try {
        const params = new URLSearchParams({ status: filter, limit: '20' })
        if (mode === 'more' && nextCursor) params.set('cursor', nextCursor)
        const res = await fetch(`/api/admin/prayer-requests?${params.toString()}`, {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        })
        if (res.status === 401) {
          if (seq === requestSeq.current) setError(SERVER_NOTICE)
          return
        }
        if (!res.ok) throw new Error('http')
        const data = (await res.json()) as ListResponse
        if (seq !== requestSeq.current) return
        setItems((prev) => (mode === 'reset' ? data.items : [...prev, ...data.items]))
        setNextCursor(data.nextCursor)
        setPendingCount(data.pendingCount)
        setTotalCount(data.totalCount)
      } catch {
        if (seq === requestSeq.current) {
          setError(
            navigator.onLine
              ? 'No se pudieron cargar los pedidos. Inténtalo de nuevo.'
              : SERVER_NOTICE,
          )
        }
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [filter, nextCursor],
  )

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicio de lista al cambiar filtro
    setItems([])
    setNextCursor(null)
    void load('reset')
    // Solo al cambiar el filtro / montar (nextCursor es para «Cargar más»).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter])

  const patchStatus = async (item: AdminPrayerItem, status: PrayerStatus) => {
    setBusyId(item.id)
    try {
      const res = await fetch('/api/admin/prayer-requests', {
        method: 'PATCH',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ id: item.id, status }),
      })
      if (res.status === 401) {
        setError(SERVER_NOTICE)
        return
      }
      if (!res.ok) throw new Error('http')
      const wasPending = item.status === 'pending'
      const isPending = status === 'pending'
      if (wasPending && !isPending) setPendingCount((n) => Math.max(0, n - 1))
      if (!wasPending && isPending) setPendingCount((n) => n + 1)
      setItems((prev) => {
        if (filter !== 'all' && filter !== status) {
          return prev.filter((i) => i.id !== item.id)
        }
        return prev.map((i) => (i.id === item.id ? { ...i, status } : i))
      })
    } catch {
      setError('No se pudo actualizar el pedido. Inténtalo de nuevo.')
    } finally {
      setBusyId(null)
    }
  }

  const deleteItem = async (item: AdminPrayerItem) => {
    setBusyId(item.id)
    try {
      const res = await fetch('/api/admin/prayer-requests', {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ id: item.id }),
      })
      if (res.status === 401) {
        setError(SERVER_NOTICE)
        return
      }
      if (!res.ok) throw new Error('http')
      if (item.status === 'pending') setPendingCount((n) => Math.max(0, n - 1))
      setTotalCount((n) => Math.max(0, n - 1))
      setItems((prev) => prev.filter((i) => i.id !== item.id))
      setConfirmDeleteId(null)
    } catch {
      setError('No se pudo eliminar el pedido. Inténtalo de nuevo.')
    } finally {
      setBusyId(null)
    }
  }

  const toggleExpanded = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
          <HeartHandshake className="h-5 w-5 text-[#E99313]" />
          Pedidos de oración
        </h2>
        <button
          type="button"
          onClick={() => void load('reset')}
          disabled={loading || loadingMore}
          className="flex min-h-11 items-center gap-1.5 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-700 active:bg-stone-100 disabled:opacity-40"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>
      <p className="mt-1 text-sm text-stone-500">
        {pendingCount === 1 ? '1 por orar' : `${pendingCount} por orar`}
        {totalCount > 0 && ` · ${totalCount} en total`}
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Filtrar pedidos">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={`min-h-11 rounded-full px-3.5 text-sm font-semibold ${
              filter === f.value
                ? 'bg-[#1A1513] text-white'
                : 'border border-stone-200 text-stone-600 active:bg-stone-100'
            }`}
          >
            {f.label}
            {f.value === 'pending' && pendingCount > 0 && (
              <span className="ml-1.5 rounded-full bg-[#E99313] px-1.5 py-0.5 text-[10px] font-bold text-[#1A1513]">
                {pendingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void load('reset')}
            className="shrink-0 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold active:bg-red-100"
          >
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <p className="py-8 text-center text-sm text-stone-500">Cargando pedidos…</p>
      ) : items.length === 0 && !error ? (
        <p className="py-8 text-center text-sm text-stone-500">
          {filter === 'pending' ? 'No hay pedidos por orar.' : 'No hay pedidos en esta categoría.'}
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => {
            const isExpanded = expanded.has(item.id)
            const isConfirmingDelete = confirmDeleteId === item.id
            const busy = busyId === item.id
            return (
              <li
                key={item.id}
                className={`rounded-2xl border p-3.5 ${
                  item.status === 'pending'
                    ? 'border-[#E99313]/50 bg-[#F9F6F0]'
                    : 'border-stone-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-semibold text-stone-900">
                    {item.name ?? 'Anónimo'}
                  </span>
                  {item.status === 'pending' && (
                    <span className="rounded-full bg-[#E99313] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#1A1513]">
                      Por orar
                    </span>
                  )}
                  {item.status === 'answered' && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-800">
                      Respondido
                    </span>
                  )}
                  {item.status === 'archived' && (
                    <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-bold tracking-wide text-stone-600">
                      Archivado
                    </span>
                  )}
                  <span className="ml-auto text-[11px] text-stone-400">
                    {new Date(item.createdAt).toLocaleString('es-ES', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>

                <p
                  className={`mt-2 text-sm leading-relaxed break-words whitespace-pre-wrap text-stone-800 ${
                    isExpanded ? '' : 'line-clamp-3'
                  }`}
                >
                  {item.requestText}
                </p>
                {item.requestText.length > 180 && (
                  <button
                    type="button"
                    onClick={() => toggleExpanded(item.id)}
                    className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#C59827] active:text-[#E99313]"
                  >
                    {isExpanded ? (
                      <>
                        Ver menos <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        Ver más <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                )}

                {isConfirmingDelete ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5">
                    <span className="text-xs font-medium text-red-700">
                      ¿Eliminar definitivamente este pedido?
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void deleteItem(item)}
                      className="min-h-10 rounded-lg bg-red-600 px-3 text-xs font-bold text-white active:bg-red-700 disabled:opacity-50"
                    >
                      Sí, eliminar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-10 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 active:bg-red-100"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.status !== 'prayed' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void patchStatus(item, 'prayed')}
                        className="flex min-h-10 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-xs font-semibold text-stone-700 active:bg-stone-100 disabled:opacity-40"
                      >
                        <Check className="h-3.5 w-3.5" /> Orado
                      </button>
                    )}
                    {item.status !== 'answered' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void patchStatus(item, 'answered')}
                        className="flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-200 px-2.5 text-xs font-semibold text-emerald-700 active:bg-emerald-50 disabled:opacity-40"
                      >
                        <Check className="h-3.5 w-3.5" /> Respondido
                      </button>
                    )}
                    {item.status !== 'archived' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void patchStatus(item, 'archived')}
                        className="flex min-h-10 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-xs font-semibold text-stone-700 active:bg-stone-100 disabled:opacity-40"
                      >
                        <Archive className="h-3.5 w-3.5" /> Archivado
                      </button>
                    )}
                    {item.status === 'prayed' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void patchStatus(item, 'pending')}
                        className="flex min-h-10 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-xs font-semibold text-stone-700 active:bg-stone-100 disabled:opacity-40"
                      >
                        Por orar
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="flex min-h-10 items-center gap-1.5 rounded-lg border border-red-200 px-2.5 text-xs font-semibold text-red-600 active:bg-red-50 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Eliminar
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {!loading && nextCursor && (
        <button
          type="button"
          disabled={loadingMore}
          onClick={() => void load('more')}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-stone-200 text-sm font-semibold text-stone-800 active:bg-stone-100 disabled:opacity-40"
        >
          {loadingMore ? 'Cargando más…' : 'Cargar más'}
          {!loadingMore && <ChevronDown className="h-4 w-4" />}
        </button>
      )}
    </section>
  )
}

function toLocalInputValue(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function isValidMeetUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && url.hostname.length > 3 && value.trim().length <= 500
  } catch {
    return false
  }
}

/** Editor de la reunión mensual (solo administrador). */
export function AdminMeetingEditor() {
  const [enabled, setEnabled] = useState(false)
  const [meetUrl, setMeetUrl] = useState('')
  const [startsLocal, setStartsLocal] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch('/api/admin/prayer-meeting', {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        })
        if (res.status === 401) {
          if (!cancelled) setError(SERVER_NOTICE)
          return
        }
        if (!res.ok) throw new Error('http')
        const data = (await res.json()) as {
          enabled?: unknown
          meetUrl?: unknown
          startsAt?: unknown
        }
        if (cancelled) return
        setEnabled(data.enabled === true)
        setMeetUrl(typeof data.meetUrl === 'string' ? data.meetUrl : '')
        setStartsLocal(toLocalInputValue(typeof data.startsAt === 'string' ? data.startsAt : null))
      } catch {
        if (!cancelled) {
          setError(
            navigator.onLine
              ? 'No se pudo cargar la reunión. Inténtalo de nuevo.'
              : SERVER_NOTICE,
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const reminderPreview = (() => {
    if (!startsLocal) return null
    const starts = new Date(startsLocal)
    if (Number.isNaN(starts.getTime())) return null
    const reminder = new Date(starts.getTime() - 48 * 60 * 60 * 1000)
    return `El recordatorio se activará el ${reminder.toLocaleString('es-ES', {
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    })}.`
  })()

  const handleSave = async () => {
    setError(null)
    setSavedAt(null)
    if (enabled) {
      if (!isValidMeetUrl(meetUrl)) {
        setError('Escribe un enlace HTTPS válido de Google Meet.')
        return
      }
      if (!startsLocal || Number.isNaN(new Date(startsLocal).getTime())) {
        setError('Escribe una fecha y hora válidas.')
        return
      }
    }
    setBusy(true)
    try {
      const startsAtIso = startsLocal ? new Date(startsLocal).toISOString() : null
      const res = await fetch('/api/admin/prayer-meeting', {
        method: 'PUT',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ enabled, meetUrl: meetUrl.trim() || null, startsAt: startsAtIso }),
      })
      if (res.status === 401) {
        setError(SERVER_NOTICE)
        return
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: unknown } | null
        throw new Error(typeof data?.error === 'string' ? data.error : 'http')
      }
      setSavedAt('Reunión guardada.')
      void fetchMeeting()
    } catch (err) {
      setError(
        err instanceof Error && err.message !== 'http'
          ? err.message
          : 'No se pudo guardar la reunión. Inténtalo de nuevo.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
      <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
        <Video className="h-5 w-5 text-[#E99313]" />
        Reunión mensual
      </h2>

      {loading ? (
        <p className="py-8 text-center text-sm text-stone-500">Cargando reunión…</p>
      ) : (
        <div className="mt-4 space-y-4">
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
            <span className="text-base font-medium text-stone-800">Activa</span>
            <input
              type="checkbox"
              role="switch"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-stone-200 transition-colors checked:bg-[#E99313] [&:checked]:after:translate-x-5 relative after:absolute after:top-0.5 after:left-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition-transform"
            />
          </label>

          <div>
            <label
              htmlFor="meet-url"
              className="text-xs font-semibold tracking-wide text-stone-500 uppercase"
            >
              Enlace de Meet
            </label>
            <input
              id="meet-url"
              type="url"
              inputMode="url"
              autoComplete="off"
              value={meetUrl}
              onChange={(e) => setMeetUrl(e.target.value)}
              placeholder="https://meet.google.com/…"
              className="mt-1.5 min-h-12 w-full rounded-xl border border-stone-200 bg-[#F9F6F0] px-3.5 text-base text-stone-900 placeholder:text-stone-400 focus:border-[#E99313] focus:ring-2 focus:ring-[#E99313]/30 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="meet-starts"
              className="text-xs font-semibold tracking-wide text-stone-500 uppercase"
            >
              Fecha y hora
            </label>
            <input
              id="meet-starts"
              type="datetime-local"
              value={startsLocal}
              onChange={(e) => setStartsLocal(e.target.value)}
              className="mt-1.5 min-h-12 w-full rounded-xl border border-stone-200 bg-[#F9F6F0] px-3.5 text-base text-stone-900 focus:border-[#E99313] focus:ring-2 focus:ring-[#E99313]/30 focus:outline-none"
            />
            {reminderPreview && (
              <p className="mt-1.5 text-xs text-stone-500">{reminderPreview}</p>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          {savedAt && !error && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800"
            >
              <Check className="h-4 w-4 shrink-0" /> {savedAt}
            </p>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSave()}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] px-4 text-base font-semibold text-white active:bg-stone-800 disabled:opacity-40"
          >
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      )}
    </section>
  )
}
