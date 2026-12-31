import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'
import { Check, Download, Link2, Share2, X } from 'lucide-react'
import {
  drawChallengeCard,
  generateChallengeCardBlob,
  shareChallengeCard,
  type ChallengeCardData,
} from '../lib/challengeCard'
import { loadLevelCardLogo, type LevelCardBgKey, type LevelCardFormat } from '../lib/levelCard'
import { copyTextWithFallback, useBodyScrollLock, useEscapeKey } from '../lib/modalHooks'
import { LevelCardOptionsPicker } from './LevelShareModal'

interface ChallengeShareModalProps {
  data: Omit<ChallengeCardData, 'message'>
  initialMessage: string
  onClose: () => void
}

/** Compartir reto a pantalla completa: vista previa, mensaje editable y opciones PNG. */
export function ChallengeShareModal({ data, initialMessage, onClose }: ChallengeShareModalProps) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [bg, setBg] = useState<LevelCardBgKey>('espresso')
  const [format, setFormat] = useState<LevelCardFormat>('square')
  const [message, setMessage] = useState(initialMessage)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useBodyScrollLock(true)
  useEscapeKey(true, onClose)

  const cardData: ChallengeCardData = { ...data, message }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const logo = await loadLevelCardLogo()
      if (cancelled) return
      const canvas = canvasRef.current
      if (canvas) drawChallengeCard(canvas, cardData, { format, bg }, logo)
    })()
    return () => {
      cancelled = true
    }
    // cardData se reconstruye por render; las deps primitivas cubren lo relevante.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message, bg, format, data.challengeId, data.completedSteps, data.completed])

  const handleShare = async () => {
    setBusy(true)
    setNotice(null)
    const result = await shareChallengeCard(cardData, { bg, format }).catch(
      () => 'failed' as const,
    )
    setBusy(false)
    if (result === 'failed') setNotice(t('share.generateFailed'))
    else onClose()
  }

  const handleDownload = async () => {
    setBusy(true)
    setNotice(null)
    try {
      const blob = await generateChallengeCardBlob(cardData, { bg, format })
      if (!blob) throw new Error('no-blob')
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `hakham-challenge-${data.challengeId}-${format === 'story' ? 'historia' : 'cuadrada'}.png`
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
    const text = `${message.trim()} — Challenge ${data.challengeId}/26 · ${data.challengeName} · hakham.vercel.app`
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
      aria-label={t('share.shareChallengeTitle')}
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
          <h2 className="font-serif text-lg font-semibold text-stone-900">{t('share.shareChallengeTitle')}</h2>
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
          <div className="flex items-baseline justify-between gap-3">
            <label
              htmlFor="challenge-message"
              className="text-xs font-semibold tracking-wide text-stone-500 uppercase"
            >
              {t('share.yourMessage')}
            </label>
            <span className="text-xs text-stone-400 tabular-nums">{message.length}/300</span>
          </div>
          <textarea
            id="challenge-message"
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, 300))}
            maxLength={300}
            rows={3}
            spellCheck={true}
            autoCorrect="on"
            autoCapitalize="sentences"
            lang={document.documentElement.lang || 'es'}
            className="mt-1.5 w-full resize-y rounded-xl border border-stone-200 bg-[#F6F1E7] px-3.5 py-3 text-base leading-relaxed text-stone-900 focus:border-[#E99313] focus:ring-2 focus:ring-[#E99313]/30 focus:outline-none"
          />
        </div>

        <div className="mt-3">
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
