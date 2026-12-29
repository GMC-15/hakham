import { useEffect, useRef, useState } from 'react'
import { Share2, X } from 'lucide-react'
import {
  LEVEL_CARD_BGS,
  drawLevelCard,
  loadLevelCardLogo,
  shareLevelCard,
  type LevelCardBgKey,
  type LevelCardData,
  type LevelCardFormat,
  type LevelCardOptions,
} from '../lib/levelCard'

interface PickerProps {
  bg: LevelCardBgKey
  onBg: (bg: LevelCardBgKey) => void
  format: LevelCardFormat
  onFormat: (format: LevelCardFormat) => void
  variant?: 'light' | 'dark'
}

/** Selector compacto de fondo y formato de la tarjeta PNG. */
export function LevelCardOptionsPicker({ bg, onBg, format, onFormat, variant = 'light' }: PickerProps) {
  const chip = (active: boolean) =>
    variant === 'dark'
      ? `flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${
          active ? 'bg-[#E99313] text-[#1A1513]' : 'border border-stone-600 text-stone-200 active:bg-stone-800'
        }`
      : `flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${
          active ? 'bg-[#1A1513] text-white' : 'border border-stone-200 text-stone-600 active:bg-stone-100'
        }`
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" aria-label="Fondo de la tarjeta">
        {LEVEL_CARD_BGS.map((def) => (
          <button
            key={def.key}
            type="button"
            aria-pressed={bg === def.key}
            onClick={() => onBg(def.key)}
            className={chip(bg === def.key)}
          >
            <span
              aria-hidden
              className="h-3 w-3 rounded-full border border-black/15"
              style={{ backgroundColor: def.swatch }}
            />
            {def.label}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5" aria-label="Formato de la tarjeta">
        <button
          type="button"
          aria-pressed={format === 'square'}
          onClick={() => onFormat('square')}
          className={chip(format === 'square')}
        >
          Cuadrada
        </button>
        <button
          type="button"
          aria-pressed={format === 'story'}
          onClick={() => onFormat('story')}
          className={chip(format === 'story')}
        >
          Historia
        </button>
      </div>
    </div>
  )
}

interface LevelShareModalProps {
  data: LevelCardData
  onClose: () => void
}

/** Vista previa y envío de la tarjeta PNG de nivel. */
export function LevelShareModal({ data, onClose }: LevelShareModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [bg, setBg] = useState<LevelCardBgKey>('espresso')
  const [format, setFormat] = useState<LevelCardFormat>('square')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const logo = await loadLevelCardLogo()
      if (cancelled) return
      const canvas = canvasRef.current
      if (canvas) drawLevelCard(canvas, data, { format, bg }, logo)
    })()
    return () => {
      cancelled = true
    }
  }, [data, bg, format])

  const handleShare = async () => {
    setBusy(true)
    setNotice(null)
    const opts: LevelCardOptions = { bg, format }
    const result = await shareLevelCard(data, opts).catch(() => 'failed' as const)
    setBusy(false)
    if (result === 'failed') {
      setNotice('No se pudo generar la tarjeta.')
    } else {
      onClose()
    }
  }

  return (
    <div
      className="fixed inset-0 z-[96] flex items-end justify-center bg-[#1A1513]/70 px-4 pb-6 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Compartir tarjeta de nivel"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold text-stone-900">Compartir nivel</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-10 w-10 items-center justify-center rounded-full text-stone-500 active:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mx-auto mt-3 w-full max-w-55">
          <canvas ref={canvasRef} className="h-auto w-full rounded-2xl border border-stone-200" />
        </div>

        <div className="mt-4">
          <LevelCardOptionsPicker bg={bg} onBg={setBg} format={format} onFormat={setFormat} />
        </div>

        {notice && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
            {notice}
          </p>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleShare()}
          className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] px-4 text-base font-semibold text-white active:bg-stone-800 disabled:opacity-40"
        >
          <Share2 className="h-5 w-5" />
          {busy ? 'Generando…' : 'Compartir'}
        </button>
      </div>
    </div>
  )
}
