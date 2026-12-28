import { useState } from 'react'
import { CheckCircle2, CloudOff, MessageSquareText, Send } from 'lucide-react'
import { hakhamDB } from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_OFFLINE_MESSAGE,
  FEEDBACK_SENT_MESSAGE,
  collectFeedbackMeta,
  queueFeedback,
  syncFeedbackOutbox,
} from '../services/feedbackSync'

const MESSAGE_MIN = 10
const MESSAGE_MAX = 1500
const CONTACT_MAX = 120

type SubmitStatus =
  | { kind: 'sent' }
  | { kind: 'offline' }
  | { kind: 'error'; text: string }

function clearForm(setters: {
  setCategory: (v: (typeof FEEDBACK_CATEGORIES)[number]) => void
  setMessage: (v: string) => void
  setContact: (v: string) => void
  setIncludeMeta: (v: boolean) => void
  setHoneypot: (v: string) => void
}) {
  setters.setCategory(FEEDBACK_CATEGORIES[0])
  setters.setMessage('')
  setters.setContact('')
  setters.setIncludeMeta(false)
  setters.setHoneypot('')
}

/** Formulario de comentarios/recomendaciones con cola offline (todos los usuarios). */
export function FeedbackSection() {
  const [category, setCategory] = useState<(typeof FEEDBACK_CATEGORIES)[number]>(
    FEEDBACK_CATEGORIES[0],
  )
  const [message, setMessage] = useState('')
  const [contact, setContact] = useState('')
  const [includeMeta, setIncludeMeta] = useState(false)
  const [honeypot, setHoneypot] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<SubmitStatus | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const pendingCount = useLiveQuery(
    () => hakhamDB.feedbackOutbox.where('status').equals('pending').count(),
    [],
  )

  const trimmedMessage = message.trim()
  const messageValid =
    trimmedMessage.length >= MESSAGE_MIN && trimmedMessage.length <= MESSAGE_MAX
  const contactValid = contact.trim().length <= CONTACT_MAX
  const canSubmit = messageValid && contactValid && !busy

  const handleSubmit = async () => {
    setFormError(null)
    if (trimmedMessage.length < MESSAGE_MIN) {
      setFormError('Escribe al menos 10 caracteres para poder enviarlo.')
      return
    }
    if (trimmedMessage.length > MESSAGE_MAX) {
      setFormError('El mensaje supera los 1500 caracteres.')
      return
    }
    if (!contactValid) {
      setFormError('El contacto supera los 120 caracteres.')
      return
    }

    // Honeypot relleno: se descarta en silencio fingiendo éxito.
    if (honeypot.trim().length > 0) {
      clearForm({ setCategory, setMessage, setContact, setIncludeMeta, setHoneypot })
      setStatus({ kind: 'sent' })
      return
    }

    setBusy(true)
    setStatus(null)
    try {
      const meta = includeMeta ? await collectFeedbackMeta() : null
      // 1) Guardar primero en la cola offline.
      const record = await queueFeedback({
        category,
        message: trimmedMessage,
        contact: contact.trim() ? contact.trim() : null,
        meta,
      })
      // 2) Intentar enviar ahora (sin toast global: este cuadro confirma).
      if (navigator.onLine) {
        await syncFeedbackOutbox({ notify: false, force: true })
      }
      const stillPending = record.clientRequestId
        ? await hakhamDB.feedbackOutbox
            .where('clientRequestId')
            .equals(record.clientRequestId)
            .first()
        : undefined
      if (!stillPending) {
        clearForm({ setCategory, setMessage, setContact, setIncludeMeta, setHoneypot })
        setStatus({ kind: 'sent' })
      } else {
        setStatus({ kind: 'offline' })
      }
    } catch {
      setStatus({ kind: 'offline' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
      <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
        <MessageSquareText className="h-5 w-5 text-[#E99313]" />
        Comentarios y recomendaciones
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-stone-500">
        Cuéntanos qué mejorar, qué falla o qué planes y Biblias te gustaría ver. Sin cuenta:
        solo necesitamos el texto de tu comentario.
      </p>

      <div className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="feedback-category"
            className="text-xs font-semibold tracking-wide text-stone-500 uppercase"
          >
            Categoría
          </label>
          <select
            id="feedback-category"
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as (typeof FEEDBACK_CATEGORIES)[number])
            }
            className="mt-1.5 min-h-12 w-full rounded-xl border border-stone-200 bg-[#F9F6F0] px-3.5 text-base text-stone-900 focus:border-[#E99313] focus:ring-2 focus:ring-[#E99313]/30 focus:outline-none"
          >
            {FEEDBACK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label
              htmlFor="feedback-message"
              className="text-xs font-semibold tracking-wide text-stone-500 uppercase"
            >
              Mensaje
            </label>
            <span
              className={`text-xs tabular-nums ${
                trimmedMessage.length > MESSAGE_MAX
                  ? 'font-semibold text-red-600'
                  : 'text-stone-400'
              }`}
            >
              {message.length}/{MESSAGE_MAX}
            </span>
          </div>
          <textarea
            id="feedback-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={5}
            placeholder="Escribe tu comentario o recomendación…"
            className="mt-1.5 w-full resize-y rounded-xl border border-stone-200 bg-[#F9F6F0] px-3.5 py-3 text-base leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-[#E99313] focus:ring-2 focus:ring-[#E99313]/30 focus:outline-none"
          />
          <p className="mt-1 text-xs text-stone-400">
            Entre {MESSAGE_MIN} y {MESSAGE_MAX} caracteres.
          </p>
        </div>

        <div>
          <label
            htmlFor="feedback-contact"
            className="text-xs font-semibold tracking-wide text-stone-500 uppercase"
          >
            Contacto <span className="normal-case text-stone-400">(opcional)</span>
          </label>
          <input
            id="feedback-contact"
            type="text"
            autoComplete="off"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            maxLength={CONTACT_MAX + 20}
            placeholder="Un dato para responderte, si quieres"
            className="mt-1.5 min-h-12 w-full rounded-xl border border-stone-200 bg-[#F9F6F0] px-3.5 text-base text-stone-900 placeholder:text-stone-400 focus:border-[#E99313] focus:ring-2 focus:ring-[#E99313]/30 focus:outline-none"
          />
        </div>

        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={includeMeta}
            onChange={(e) => setIncludeMeta(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#1A1513]"
          />
          <span>
            <span className="block text-base font-medium text-stone-800">
              Incluir datos técnicos básicos
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-stone-400">
              Solo datos anónimos de la app y el dispositivo (versión, plataforma, plan y
              Biblia activa). Nunca tus libros, notas ni resaltados.
            </span>
          </span>
        </label>

        {/* Honeypot antispam: oculto para personas (no visible ni enfocable). */}
        <div aria-hidden className="pointer-events-none absolute -left-[9999px] h-px w-px overflow-hidden opacity-0">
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

        {status?.kind === 'sent' && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            {FEEDBACK_SENT_MESSAGE}
          </p>
        )}
        {status?.kind === 'offline' && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl border border-[#E99313]/40 bg-[#F9F6F0] px-3.5 py-3 text-sm text-stone-800"
          >
            <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-[#E99313]" />
            {FEEDBACK_OFFLINE_MESSAGE}
          </p>
        )}
        {status?.kind === 'error' && (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
            {status.text}
          </p>
        )}

        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => void handleSubmit()}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] px-4 text-base font-semibold text-white active:bg-stone-800 disabled:opacity-40"
        >
          <Send className="h-5 w-5" />
          {busy ? 'Enviando…' : 'Enviar comentario'}
        </button>

        {pendingCount !== undefined && pendingCount > 0 && (
          <p className="flex items-center gap-1.5 text-xs text-stone-400">
            <CloudOff className="h-3.5 w-3.5 text-[#C59827]" />
            {pendingCount === 1
              ? '1 comentario pendiente de envío'
              : `${pendingCount} comentarios pendientes de envío`}
          </p>
        )}
      </div>
    </section>
  )
}
