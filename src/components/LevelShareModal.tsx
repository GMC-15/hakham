import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'
import { Check, Download, Link2, Share2, X } from 'lucide-react'
import {
  LEVEL_CARD_BGS,
  drawLevelCard,
  generateLevelCardBlob,
  loadLevelCardLogo,
  shareLevelCard,
  type LevelCardBgKey,
  type LevelCardData,
  type LevelCardFormat,
  type LevelCardOptions,
} from '../lib/levelCard'
import { copyTextWithFallback, useBodyScrollLock, useEscapeKey } from '../lib/modalHooks'
import { LEVEL_NAME_KEYS } from '../data/levels'

interface PickerProps {
  bg: LevelCardBgKey
  onBg: (bg: LevelCardBgKey) => void
  format: LevelCardFormat
  onFormat: (format: LevelCardFormat) => void
  variant?: 'light' | 'dark'
}

/** Selector compacto de fondo y formato de la tarjeta PNG. */
export function LevelCardOptionsPicker({ bg, onBg, format, onFormat, variant = 'light' }: PickerProps) {
  const { t } = useTranslation()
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
            {t(`share.bg${def.key === 'nivel' ? 'Level' : def.key === 'negro' ? 'Negro' : def.key === 'espresso' ? 'Espresso' : def.key === 'crema' ? 'Crema' : def.key === 'sepia' ? 'Sepia' : 'Oro'}`)}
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
          {t('share.square')}
        </button>
        <button
          type="button"
          aria-pressed={format === 'story'}
          onClick={() => onFormat('story')}
          className={chip(format === 'story')}
        >
          {t('share.story')}
        </button>
      </div>
    </div>
  )
}

interface LevelShareModalProps {
  data: LevelCardData
  onClose: () => void
}

/** Vista previa y envío de la tarjeta PNG de nivel (portal a document.body). */
export function LevelShareModal({ data, onClose }: LevelShareModalProps) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [bg, setBg] = useState<LevelCardBgKey>('espresso')
  const [format, setFormat] = useState<LevelCardFormat>('square')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useBodyScrollLock(true)
  useEscapeKey(true, onClose)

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
      setNotice(t('share.generateFailed'))
    } else {
      onClose()
    }
  }

  const handleDownload = async () => {
    setBusy(true)
    setNotice(null)
    try {
      const blob = await generateLevelCardBlob(data, { bg, format })
      if (!blob) throw new Error('no-blob')
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `hakham-nivel-${data.level.name.toLowerCase()}-${format === 'story' ? 'historia' : 'cuadrada'}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 4000)
      onClose()
    } catch {
      setNotice(t('share.downloadFailed'))
    } finally {
      setBusy(false)
    }
  }

  const handleCopy = async () => {
    const text = `${t('status.level')} ${t(`levels.${LEVEL_NAME_KEYS[data.level.level - 1]}`)} · ${t('status.points', { count: data.totalPoints })} · ${t('status.streakShort', { count: data.streak })} · hakham.vercel.app`
    const ok = await copyTextWithFallback(text)
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } else {
      setNotice(t('share.copyFailed'))
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#1A1513]/70 px-4 backdrop-blur-[2px] sm:items-center"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t('share.shareLevelTitle')}
      onClick={onClose}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold text-stone-900">{t('share.shareLevelTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-11 w-11 items-center justify-center rounded-full text-stone-500 active:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className={`mx-auto mt-3 w-full ${format === 'story' ? 'max-w-40' : 'max-w-55'}`}>
          <canvas
            ref={canvasRef}
            className="h-auto w-full rounded-2xl border border-stone-200"
            style={{ maxHeight: '44dvh' }}
          />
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
          {busy ? t('share.generating') : t('common.share')}
        </button>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDownload()}
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-stone-200 text-sm font-semibold text-stone-700 active:bg-stone-100 disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            {t('common.download')}
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-stone-200 text-sm font-semibold text-stone-700 active:bg-stone-100"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Link2 className="h-4 w-4" />}
            {copied ? t('share.copied') : t('common.copyText')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
