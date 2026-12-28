import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Archive,
  Check,
  ChevronDown,
  ChevronUp,
  Inbox,
  MailOpen,
  RefreshCw,
  Trash2,
} from 'lucide-react'

export type FeedbackStatus = 'unread' | 'read' | 'archived'
type StatusFilter = 'all' | FeedbackStatus

export interface AdminFeedbackItem {
  id: string
  clientRequestId: string
  category: string
  message: string
  contact: string | null
  meta: Record<string, unknown> | null
  status: FeedbackStatus
  createdAt: string
}

interface ListResponse {
  items: AdminFeedbackItem[]
  nextCursor: string | null
  unreadCount: number
  totalCount: number
}

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'unread', label: 'Sin leer' },
  { value: 'all', label: 'Todos' },
  { value: 'read', label: 'Leídos' },
  { value: 'archived', label: 'Archivados' },
]

const META_LABELS: Record<string, string> = {
  appVersion: 'Versión de la app',
  platform: 'Plataforma',
  standalone: 'PWA instalada',
  planId: 'Plan activo',
  bibleVersion: 'Biblia activa',
}

function formatMetaValue(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  return String(value)
}

/**
 * Bandeja de recomendaciones SOLO administrador (modo admin local).
 * Paginación por cursor (20/página) + botón «Cargar más»; nunca carga
 * toda la tabla de una vez. Sin polling: actualización manual.
 * Si el servidor de comentarios no tiene sesión válida responde 401: se
 * muestra el error aquí SIN salir del modo administrador local.
 */
export function AdminFeedbackInbox() {
  const [filter, setFilter] = useState<StatusFilter>('unread')
  const [items, setItems] = useState<AdminFeedbackItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [metaOpen, setMetaOpen] = useState<Set<string>>(new Set())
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
        const params = new URLSearchParams({
          status: filter,
          limit: '20',
        })
        if (mode === 'more' && nextCursor) params.set('cursor', nextCursor)
        const res = await fetch(`/api/admin/feedback?${params.toString()}`, {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        })
        if (res.status === 401) {
          if (seq === requestSeq.current) {
            setError(
              'La bandeja del servidor no está disponible ahora. Tus herramientas de administrador siguen activas.',
            )
          }
          return
        }
        if (!res.ok) throw new Error('http')
        const data = (await res.json()) as ListResponse
        if (seq !== requestSeq.current) return
        setItems((prev) =>
          mode === 'reset' ? data.items : [...prev, ...data.items],
        )
        setNextCursor(data.nextCursor)
        setUnreadCount(data.unreadCount)
        setTotalCount(data.totalCount)
      } catch {
        if (seq === requestSeq.current) {
          setError(
            navigator.onLine
              ? 'No se pudieron cargar los comentarios. Inténtalo de nuevo.'
              : 'Sin conexión. No se pudieron cargar los comentarios.',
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

  // Carga inicial y al cambiar de filtro (recarga desde la primera página).
  useEffect(() => {
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial del inbox
    setItems([])
    setNextCursor(null)
    void (async () => {
      if (cancelled) return
      await load('reset')
    })()
    return () => {
      cancelled = true
    }
    // Solo al cambiar el filtro / montar: nextCursor se usa para «Cargar más».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter])

  const patchStatus = async (item: AdminFeedbackItem, status: FeedbackStatus) => {
    setBusyId(item.id)
    try {
      const res = await fetch('/api/admin/feedback', {
        method: 'PATCH',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ id: item.id, status }),
      })
      if (res.status === 401) {
        setError('No se pudo actualizar: la bandeja del servidor no está disponible ahora.')
        return
      }
      if (!res.ok) throw new Error('http')
      const wasUnread = item.status === 'unread'
      const isUnread = status === 'unread'
      if (wasUnread && !isUnread) setUnreadCount((n) => Math.max(0, n - 1))
      if (!wasUnread && isUnread) setUnreadCount((n) => n + 1)
      setItems((prev) => {
        if (filter !== 'all' && filter !== status) {
          return prev.filter((i) => i.id !== item.id)
        }
        return prev.map((i) => (i.id === item.id ? { ...i, status } : i))
      })
    } catch {
      setError('No se pudo actualizar el comentario. Inténtalo de nuevo.')
    } finally {
      setBusyId(null)
    }
  }

  const deleteItem = async (item: AdminFeedbackItem) => {
    setBusyId(item.id)
    try {
      const res = await fetch('/api/admin/feedback', {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ id: item.id }),
      })
      if (res.status === 401) {
        setError('No se pudo eliminar: la bandeja del servidor no está disponible ahora.')
        return
      }
      if (!res.ok) throw new Error('http')
      if (item.status === 'unread') setUnreadCount((n) => Math.max(0, n - 1))
      setTotalCount((n) => Math.max(0, n - 1))
      setItems((prev) => prev.filter((i) => i.id !== item.id))
      setConfirmDeleteId(null)
    } catch {
      setError('No se pudo eliminar el comentario. Inténtalo de nuevo.')
    } finally {
      setBusyId(null)
    }
  }

  const toggleIn = (set: Set<string>, id: string, setter: (s: Set<string>) => void) => {
    const next = new Set(set)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setter(next)
  }

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
          <Inbox className="h-5 w-5 text-[#E99313]" />
          Bandeja de recomendaciones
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
        {unreadCount === 1
          ? '1 comentario sin leer'
          : `${unreadCount} comentarios sin leer`}
        {totalCount > 0 && ` · ${totalCount} en total`}
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar comentarios">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            role="tab"
            aria-selected={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={`min-h-11 rounded-full px-3.5 text-sm font-semibold ${
              filter === f.value
                ? 'bg-[#1A1513] text-white'
                : 'border border-stone-200 text-stone-600 active:bg-stone-100'
            }`}
          >
            {f.label}
            {f.value === 'unread' && unreadCount > 0 && (
              <span className="ml-1.5 rounded-full bg-[#E99313] px-1.5 py-0.5 text-[10px] font-bold text-[#1A1513]">
                {unreadCount}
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
        <p className="py-8 text-center text-sm text-stone-500">Cargando comentarios…</p>
      ) : items.length === 0 && !error ? (
        <p className="py-8 text-center text-sm text-stone-500">
          {filter === 'unread'
            ? 'No tienes comentarios sin leer.'
            : 'No hay comentarios en esta categoría.'}
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => {
            const isExpanded = expanded.has(item.id)
            const isMetaOpen = metaOpen.has(item.id)
            const isConfirmingDelete = confirmDeleteId === item.id
            const busy = busyId === item.id
            const metaEntries = item.meta
              ? Object.entries(item.meta).filter(([, v]) => v !== undefined && v !== null)
              : []
            return (
              <li
                key={item.id}
                className={`rounded-2xl border p-3.5 ${
                  item.status === 'unread'
                    ? 'border-[#E99313]/50 bg-[#F9F6F0]'
                    : 'border-stone-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-[#1A1513] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#E99313]">
                    {item.category}
                  </span>
                  {item.status === 'unread' && (
                    <span className="rounded-full bg-[#E99313] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#1A1513]">
                      Sin leer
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
                  {item.message}
                </p>
                {item.message.length > 180 && (
                  <button
                    type="button"
                    onClick={() => toggleIn(expanded, item.id, setExpanded)}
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

                {item.contact && (
                  <p className="mt-2 text-xs break-all text-stone-500">
                    <span className="font-semibold text-stone-600">Contacto:</span>{' '}
                    {item.contact}
                  </p>
                )}

                {metaEntries.length > 0 && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => toggleIn(metaOpen, item.id, setMetaOpen)}
                      className="flex items-center gap-1 text-xs font-semibold text-stone-500 active:text-stone-800"
                      aria-expanded={isMetaOpen}
                    >
                      Datos técnicos
                      {isMetaOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {isMetaOpen && (
                      <dl className="mt-1.5 space-y-0.5 rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-600">
                        {metaEntries.map(([key, value]) => (
                          <div key={key} className="flex gap-2">
                            <dt className="shrink-0 font-semibold">
                              {META_LABELS[key] ?? key}:
                            </dt>
                            <dd className="break-all">{formatMetaValue(value)}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                )}

                {isConfirmingDelete ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5">
                    <span className="text-xs font-medium text-red-700">
                      ¿Eliminar definitivamente este comentario?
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
                    {item.status === 'unread' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void patchStatus(item, 'read')}
                        className="flex min-h-10 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-xs font-semibold text-stone-700 active:bg-stone-100 disabled:opacity-40"
                      >
                        <Check className="h-3.5 w-3.5" /> Marcar leído
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void patchStatus(item, 'unread')}
                        className="flex min-h-10 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-xs font-semibold text-stone-700 active:bg-stone-100 disabled:opacity-40"
                      >
                        <MailOpen className="h-3.5 w-3.5" /> Marcar no leído
                      </button>
                    )}
                    {item.status !== 'archived' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void patchStatus(item, 'archived')}
                        className="flex min-h-10 items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 text-xs font-semibold text-stone-700 active:bg-stone-100 disabled:opacity-40"
                      >
                        <Archive className="h-3.5 w-3.5" /> Archivar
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

      {!loading && items.length > 0 && (
        <p className="mt-2 text-center text-[11px] text-stone-400">
          Mostrando {items.length} de {totalCount}
        </p>
      )}
    </section>
  )
}
