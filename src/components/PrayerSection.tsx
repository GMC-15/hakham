import { useEffect, useState } from 'react'
import { CheckCircle2, CloudOff, HeartHandshake, Send, Video } from 'lucide-react'
import { hakhamDB } from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  PRAYER_OFFLINE_MESSAGE,
  PRAYER_SENT_MESSAGE,
  queuePrayer,
  syncPrayerOutbox,
} from '../services/feedbackSync'
import {
  MEETING_UPDATED_EVENT,
  computeMeetingWindow,
  fetchMeeting,
  getCachedMeeting,
  maybeNotifyMeeting,
  type MeetingWindow,
} from '../services/prayerMeeting'

const TEXT_MIN = 5
const TEXT_MAX = 1500
const NAME_MAX = 80

function formatMeetingDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Apartado de oración: pedidos públicos con cola offline + reunión mensual. */
export function PrayerSection() {
  const [name, setName] = useState('')
  const [requestText, setRequestText] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<'sent' | 'offline' | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [meeting, setMeeting] = useState<MeetingWindow>(() =>
    computeMeetingWindow(getCachedMeeting()),
  )

  const pendingCount = useLiveQuery(
    () => hakhamDB.prayerOutbox.where('status').equals('pending').count(),
    [],
  )

  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      if (!cancelled) setMeeting(computeMeetingWindow(getCachedMeeting()))
    }
    const onUpdated = () => refresh()
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void fetchMeeting().then((m) => {
          if (!cancelled) setMeeting(m)
          void maybeNotifyMeeting()
        })
      }
    }
    window.addEventListener(MEETING_UPDATED_EVENT, onUpdated)
    document.addEventListener('visibilitychange', onVisible)
    void fetchMeeting().then((m) => {
      if (!cancelled) setMeeting(m)
      void maybeNotifyMeeting()
    })
    return () => {
      cancelled = true
      window.removeEventListener(MEETING_UPDATED_EVENT, onUpdated)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const trimmedText = requestText.trim()
  const textValid = trimmedText.length >= TEXT_MIN && trimmedText.length <= TEXT_MAX

  const handleSubmit = async () => {
    setFormError(null)
    if (trimmedText.length < TEXT_MIN) {
      setFormError('Escribe al menos 5 caracteres para poder enviarlo.')
      return
    }
    if (trimmedText.length > TEXT_MAX) {
      setFormError('El pedido supera los 1500 caracteres.')
      return
    }
    if (name.trim().length > NAME_MAX) {
      setFormError('El nombre supera los 80 caracteres.')
      return
    }

    if (honeypot.trim().length > 0) {
      setName('')
      setRequestText('')
      setHoneypot('')
      setStatus('sent')
      return
    }

    setBusy(true)
    setStatus(null)
    try {
      const record = await queuePrayer({
        name: name.trim() ? name.trim() : null,
        requestText: trimmedText,
      })
      if (navigator.onLine) {
        await syncPrayerOutbox({ notify: false, force: true })
      }
      const stillPending = await hakhamDB.prayerOutbox
        .where('clientRequestId')
        .equals(record.clientRequestId)
        .first()
      if (!stillPending) {
        setName('')
        setRequestText('')
        setHoneypot('')
        setStatus('sent')
      } else {
        setStatus('offline')
      }
    } catch {
      setStatus('offline')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="oracion" className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
      <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
        <HeartHandshake className="h-5 w-5 text-[#E99313]" />
        Pedidos de oración
      </h2>

      {meeting.showMeetingCard && meeting.startsAt && (
        <div
          id="reunion-mensual"
          className="mt-4 rounded-2xl border border-[#E99313]/40 bg-[#F9F6F0] p-4"
        >
          <h3 className="flex items-center gap-2 font-serif text-base font-semibold text-stone-900">
            <Video className="h-5 w-5 text-[#C59827]" />
            Reunión mensual
          </h3>
          <p className="mt-1 text-sm text-stone-600">
            {formatMeetingDate(meeting.startsAt)}
          </p>
          {meeting.meetUrl && (
            <a
              href={meeting.meetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] px-4 text-base font-semibold text-white active:bg-stone-800"
            >
              <Video className="h-5 w-5 text-[#E99313]" />
              Unirse por Google Meet
            </a>
          )}
        </div>
      )}

      <div className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="prayer-name"
            className="text-xs font-semibold tracking-wide text-stone-500 uppercase"
          >
            Nombre <span className="normal-case text-stone-400">(opcional)</span>
          </label>
          <input
            id="prayer-name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={NAME_MAX + 20}
            className="mt-1.5 min-h-12 w-full rounded-xl border border-stone-200 bg-[#F9F6F0] px-3.5 text-base text-stone-900 placeholder:text-stone-400 focus:border-[#E99313] focus:ring-2 focus:ring-[#E99313]/30 focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label
              htmlFor="prayer-text"
              className="text-xs font-semibold tracking-wide text-stone-500 uppercase"
            >
              Pedido de oración
            </label>
            <span
              className={`text-xs tabular-nums ${
                trimmedText.length > TEXT_MAX
                  ? 'font-semibold text-red-600'
                  : 'text-stone-400'
              }`}
            >
              {requestText.length}/{TEXT_MAX}
            </span>
          </div>
          <textarea
            id="prayer-text"
            value={requestText}
            onChange={(e) => setRequestText(e.target.value)}
            rows={4}
            className="mt-1.5 w-full resize-y rounded-xl border border-stone-200 bg-[#F9F6F0] px-3.5 py-3 text-base leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-[#E99313] focus:ring-2 focus:ring-[#E99313]/30 focus:outline-none"
          />
        </div>

        <div
          aria-hidden
          className="pointer-events-none absolute -left-[9999px] h-px w-px overflow-hidden opacity-0"
        >
          <label>
            No completar
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </label>
        </div>

        {formError && (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
            {formError}
          </p>
        )}

        {status === 'sent' && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            {PRAYER_SENT_MESSAGE}
          </p>
        )}
        {status === 'offline' && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl border border-[#E99313]/40 bg-[#F9F6F0] px-3.5 py-3 text-sm text-stone-800"
          >
            <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-[#E99313]" />
            {PRAYER_OFFLINE_MESSAGE}
          </p>
        )}

        <button
          type="button"
          disabled={!textValid || busy}
          onClick={() => void handleSubmit()}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] px-4 text-base font-semibold text-white active:bg-stone-800 disabled:opacity-40"
        >
          <Send className="h-5 w-5" />
          {busy ? 'Enviando…' : 'Enviar'}
        </button>

        {pendingCount !== undefined && pendingCount > 0 && (
          <p className="flex items-center gap-1.5 text-xs text-stone-400">
            <CloudOff className="h-3.5 w-3.5 text-[#C59827]" />
            {pendingCount === 1
              ? '1 pedido pendiente de envío'
              : `${pendingCount} pedidos pendientes de envío`}
        </p>
        )}
      </div>
    </section>
  )
}
