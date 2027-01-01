import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'
import { Check, Download, Link2, Share2, X } from 'lucide-react'
import {
  VERSE_CARD_BGS,
  drawVerseCard,
  generateVerseCardBlob,
  shareVerseCard,
  verseCardFileName,
  type VerseCardBgKey,
  type VerseCardData,
  type VerseCardFormat,
  type VerseCardMime,
} from '../lib/verseCard'
import { loadLevelCardLogo } from '../lib/levelCard'
import { copyTextWithFallback, useBodyScrollLock, useEscapeKey } from '../lib/modalHooks'

const BG_LABEL_KEYS: Record<string, string> = {
  espresso: 'share.bgEspresso',
  crema: 'share.bgCrema',
  negro: 'share.bgNegro',
  sepia: 'share.bgSepia',
  oro: 'share.bgOro',
}

interface VerseShareModalProps {
  data: VerseCardData
  onClose: () => void
  onShareStateChange?: (open: boolean) => void
}

/** Vista previa y envío de la tarjeta PNG del versículo (portal a body). */
export function VerseShareModal({ data, onClose, onShareStateChange }: VerseShareModalProps) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [bg, setBg] = useState<VerseCardBgKey>('espresso')
  const [format, setFormat] = useState<VerseCardFormat>('square')
  const [mime, setMime] = useState<VerseCardMime>('image/png')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useBodyScrollLock(true)
  useEscapeKey(true, onClose)

  useEffect(() => {
    onShareStateChange?.(true)
    return () => onShareStateChange?.(false)
    // Solo al montar/desmontar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const logo = await loadLevelCardLogo()
      if (cancelled) return
      const canvas = canvasRef.current
      if (canvas) drawVerseCard(canvas, data, { format, bg }, logo)
    })()
    return () => {
      cancelled = true
    }
    // data.text/referenceLabel cambian al cambiar de idioma: re-dibujar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, bg, format])

  const chip = (active: boolean) =>
    `flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${
      active ? 'bg-[#1A1513] text-white' : 'border border-stone-200 text-stone-600 active:bg-stone-100'
    }`

  const handleShare = async () => {
    setBusy(true)
    setNotice(null)
    const result = await shareVerseCard(data, { bg, format }, mime).catch(
      () => 'failed' as const,
    )
    setBusy(false)
    if (result === 'failed') setNotice(t('share.generateFailed'))
    else if (result === 'downloaded') setNotice(t('share.shareUnavailableDownloaded'))
    else onClose()
  }

  const handleDownload = async () => {
    setBusy(true)
    setNotice(null)
    try {
      const blob = await generateVerseCardBlob(data, { bg, format }, mime)
      if (!blob) throw new Error('no-blob')
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = verseCardFileName(format, (blob.type as VerseCardMime) || mime)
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
    const text = `«${data.text}» — ${data.referenceLabel} (${data.versionLabel}) · hakham.vercel.app`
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
      aria-label={t('share.shareVerseTitle')}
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
          <h2 className="font-serif text-lg font-semibold text-stone-900">{t('share.shareVerseTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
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

        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap gap-1.5" aria-label={t('share.backgroundAria')}>
            {VERSE_CARD_BGS.map((def) => (
              <button
                key={def.key}
                type="button"
                aria-label={t(BG_LABEL_KEYS[def.key] ?? 'share.bgEspresso')}
                aria-pressed={bg === def.key}
                onClick={() => setBg(def.key)}
                className={chip(bg === def.key)}
              >
                <span
                  aria-hidden
                  className="h-3 w-3 rounded-full border border-black/15"
                  style={{ backgroundColor: def.swatch }}
                />
                {t(BG_LABEL_KEYS[def.key] ?? 'share.bgEspresso')}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5" aria-label={t('share.formatAria')}>
            <button
              type="button"
              aria-pressed={format === 'square'}
              onClick={() => setFormat('square')}
              className={chip(format === 'square')}
            >
              {t('share.square')}
            </button>
            <button
              type="button"
              aria-pressed={format === 'story'}
              onClick={() => setFormat('story')}
              className={chip(format === 'story')}
            >
              {t('share.story')}
            </button>
            <button
              type="button"
              aria-pressed={mime === 'image/png'}
              onClick={() => setMime('image/png')}
              className={chip(mime === 'image/png')}
            >
              PNG
            </button>
            <button
              type="button"
              aria-pressed={mime === 'image/jpeg'}
              onClick={() => setMime('image/jpeg')}
              className={chip(mime === 'image/jpeg')}
            >
              JPG
            </button>
          </div>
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
