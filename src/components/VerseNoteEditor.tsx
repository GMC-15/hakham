import { useState } from 'react'
import { Check, StickyNote, Trash2, X } from 'lucide-react'
import { HIGHLIGHT_COLORS, HIGHLIGHT_COLOR_LIST } from '../lib/highlights'
import type { HighlightColor } from '../db/hakhamDB'

interface VerseNoteEditorProps {
  referenceLabel: string
  initialNote: string
  initialColor: HighlightColor | null
  hasNote: boolean
  themeBg: string
  themeColor: string
  themeBorder: string
  onClose: () => void
  onSave: (note: string, color: HighlightColor | null) => void | Promise<void>
  onDeleteNote?: () => void | Promise<void>
}

/**
 * Cajón inferior para escribir/editar el comentario de unos versículos al
 * momento de leer (con color opcional). Se cierra con el backdrop o la X.
 */
export function VerseNoteEditor({
  referenceLabel,
  initialNote,
  initialColor,
  hasNote,
  themeBg,
  themeColor,
  themeBorder,
  onClose,
  onSave,
  onDeleteNote,
}: VerseNoteEditorProps) {
  const [draft, setDraft] = useState(initialNote)
  const [color, setColor] = useState<HighlightColor | null>(initialColor)
  const [busy, setBusy] = useState(false)

  const handleSave = async () => {
    setBusy(true)
    try {
      await onSave(draft.trim(), color)
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!onDeleteNote) return
    setBusy(true)
    try {
      await onDeleteNote()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/55 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Nota para ${referenceLabel}`}
    >
      <div
        className="w-full max-w-md rounded-t-3xl p-4 shadow-2xl"
        style={{
          backgroundColor: themeBg,
          color: themeColor,
          borderTop: `1px solid ${themeBorder}`,
          paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex min-w-0 items-center gap-2 font-serif text-lg font-semibold">
            <StickyNote className="h-5 w-5 shrink-0 text-amber-500" />
            <span className="truncate">
              Nota · <span className="opacity-70">{referenceLabel}</span>
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor de nota"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full opacity-70 active:opacity-100"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <label htmlFor="verse-note-text" className="sr-only">
          Comentario para {referenceLabel}
        </label>
        <textarea
          id="verse-note-text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={4}
          autoFocus
          placeholder="Escribe tu comentario, una idea o una oración sobre este pasaje…"
          className="mt-3 w-full resize-y rounded-2xl border bg-transparent px-3.5 py-3 text-base leading-relaxed focus:border-amber-500 focus:ring-2 focus:ring-amber-500/40 focus:outline-none"
          style={{ borderColor: themeBorder, color: themeColor }}
        />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold tracking-wide uppercase opacity-60">
            Color (opcional)
          </span>
          <button
            type="button"
            onClick={() => setColor(null)}
            aria-pressed={color === null}
            className={`min-h-10 rounded-full border px-3.5 text-sm font-semibold ${
              color === null ? 'ring-2 ring-amber-500' : ''
            }`}
            style={{ borderColor: themeBorder }}
          >
            Sin color
          </button>
          {HIGHLIGHT_COLOR_LIST.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`Color ${HIGHLIGHT_COLORS[c].label}`}
              aria-pressed={color === c}
              title={HIGHLIGHT_COLORS[c].label}
              className={`h-10 w-10 rounded-full border-2 border-white/50 active:scale-95 ${
                color === c ? 'ring-2 ring-amber-500 ring-offset-2 ring-offset-transparent' : ''
              }`}
              style={{ backgroundColor: HIGHLIGHT_COLORS[c].hex }}
            />
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2">
          {hasNote && onDeleteNote && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDelete()}
              className="flex min-h-12 items-center gap-1.5 rounded-2xl px-3 text-sm font-semibold text-red-500 active:bg-red-500/10 disabled:opacity-40"
            >
              <Trash2 className="h-5 w-5" />
              Eliminar nota
            </button>
          )}
          <div className="flex-1" />
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-12 rounded-2xl px-4 text-sm font-semibold opacity-70 active:opacity-100 disabled:opacity-40"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy || (!draft.trim() && color === null)}
            onClick={() => void handleSave()}
            className="flex min-h-12 items-center gap-1.5 rounded-2xl bg-amber-500 px-5 text-sm font-bold text-stone-900 active:bg-amber-400 disabled:opacity-40"
          >
            <Check className="h-5 w-5" strokeWidth={2.5} />
            Guardar
          </button>
        </div>
      </div>
    </div>
  )
}
