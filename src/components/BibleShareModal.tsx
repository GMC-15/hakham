import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'
import { Check, Copy, Download, Share2, X } from 'lucide-react'
import type { ReaderTheme } from '../db/hakhamDB'
import {
  VERSE_CARD_BGS,
  drawVerseCard,
  generateVerseCardBlob,
  shareVerseCard,
  type VerseCardBgKey,
} from '../lib/verseCard'
import { loadLevelCardLogo } from '../lib/levelCard'
import { copyTextWithFallback, useBodyScrollLock } from '../lib/modalHooks'

export interface BibleShareEntry {
  /** Texto de la cita (versículos o pasaje del día). */
  text: string
  /** Ej. "Génesis 1:1–3" */
  referenceLabel: string
  /** Sigla de la versión, ej. "RVR1960" (puede ir vacío). */
  versionShortName: string
}

interface BibleShareModalProps {
  entry: BibleShareEntry
  onClose: () => void
  initialTheme?: ReaderTheme
}

type ShareTab = 'text' | 'image'
type CardFormat = 'square' | 'story'

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      textarea.remove()
      return ok
    } catch {
      return false
    }
  }
}

function ShareToggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-1 text-left text-sm font-medium text-stone-700"
    >
      {label}
      <span
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-amber-600' : 'bg-stone-300'}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`}
        />
      </span>
    </button>
  )
}

export function BibleShareModal({ entry, onClose, initialTheme }: BibleShareModalProps) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<ShareTab>('text')
  const [editableText, setEditableText] = useState(entry.text)
  const [includeVersion, setIncludeVersion] = useState(true)
  const [includeSignature, setIncludeSignature] = useState(true)
  const [format, setFormat] = useState<CardFormat>('square')
  const [cardBg, setCardBg] = useState<VerseCardBgKey>(() =>
    initialTheme === 'charcoal' || initialTheme === 'oled' ? 'espresso' : 'crema',
  )
  const [notice, setNotice] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showNotice = (message: string) => {
    setNotice(message)
    if (noticeTimer.current) clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(null), 2400)
  }

  useEffect(() => {
    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current)
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const getComposedText = () =>
    `"${editableText.trim()}" — ${entry.referenceLabel}${
      includeVersion && entry.versionShortName ? ` (${entry.versionShortName})` : ''
    }${includeSignature ? '\n— Hakham' : ''}`

  useBodyScrollLock(true)

  const verseCardData = {
    text: editableText.trim() || entry.text,
    referenceLabel: entry.referenceLabel,
    versionLabel:
      includeVersion && entry.versionShortName ? entry.versionShortName : 'Hakham',
  }

  // Dibuja (o redibuja) la tarjeta unificada cuando cambian texto/formato/fondo.
  useEffect(() => {
    if (tab !== 'image') return
    let cancelled = false
    void (async () => {
      const logo = await loadLevelCardLogo()
      if (cancelled) return
      const canvas = canvasRef.current
      if (canvas) drawVerseCard(canvas, verseCardData, { format, bg: cardBg }, logo)
    })()
    return () => {
      cancelled = true
    }
    // verseCardData se reconstruye por render; deps primitivas suficientes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, format, cardBg, editableText, includeVersion, entry.text, entry.referenceLabel, entry.versionShortName])

  const handleCopy = async () => {
    const ok = await copyToClipboard(getComposedText())
    showNotice(ok ? t('share.copied') : t('share.copyFailed'))
  }

  const handleShareText = async () => {
    const text = getComposedText()
    if (navigator.share) {
      try {
        await navigator.share({ title: `${entry.referenceLabel} · Hakham`, text })
        return
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
        // Otro error: respaldo a copiar.
      }
    }
    const ok = await copyToClipboard(text)
    showNotice(ok ? t('share.copied') : t('share.copyFailed'))
  }

  const handleShareImage = async () => {
    const result = await shareVerseCard(verseCardData, { bg: cardBg, format }).catch(
      () => 'failed' as const,
    )
    if (result === 'failed') showNotice(t('share.generateFailed'))
    else if (result === 'downloaded') showNotice(t('share.shareUnavailableDownloaded'))
  }

  const handleDownloadImage = async () => {
    const blob = await generateVerseCardBlob(verseCardData, { bg: cardBg, format }).catch(
      () => null,
    )
    if (!blob) {
      showNotice(t('share.generateFailed'))
      return
    }
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `hakham-${entry.referenceLabel.replace(/[\s:]+/g, '-')}-${format === 'story' ? 'historia' : 'cuadrada'}.png`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 4000)
    showNotice(t('share.downloaded'))
  }

  const handleCopyImageText = async () => {
    const ok = await copyTextWithFallback(getComposedText())
    showNotice(ok ? t('share.copied') : t('share.copyFailed'))
  }

  const hasText = editableText.trim().length > 0

  const tabButtonClass = (active: boolean) =>
    `min-h-11 flex-1 rounded-xl px-3 text-sm font-semibold transition-colors ${
      active ? 'bg-[#1A1513] text-white' : 'text-stone-500 active:bg-stone-100'
    }`

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)',
        paddingLeft: '1rem',
        paddingRight: '1rem',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-label={t('share.quoteTitle')}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl bg-white text-stone-900 shadow-2xl sm:rounded-3xl"
        style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold">{t('share.quoteTitle')}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="flex h-11 w-11 items-center justify-center rounded-full text-stone-500 active:bg-stone-100"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-1 rounded-2xl bg-stone-100 p-1" role="tablist" aria-label={t('share.quoteTitle')}>
            <button type="button" role="tab" aria-selected={tab === 'text'} onClick={() => setTab('text')} className={tabButtonClass(tab === 'text')}>
              {t('share.textTab')}
            </button>
            <button type="button" role="tab" aria-selected={tab === 'image'} onClick={() => setTab('image')} className={tabButtonClass(tab === 'image')}>
              {t('share.imageTab')}
            </button>
          </div>
        </div>

        <div className="px-5 pt-4">
          {tab === 'text' ? (
            <>
              <label htmlFor="share-quote" className="text-xs font-semibold tracking-widest text-stone-500 uppercase">
                Cita (editable)
              </label>
              <textarea
                id="share-quote"
                value={editableText}
                onChange={(e) => setEditableText(e.target.value)}
                rows={4}
                className="mt-2 w-full resize-y rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-3 font-serif text-base leading-relaxed text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
                placeholder="Escribe o edita la cita…"
              />

              <div className="mt-2 divide-y divide-stone-100">
                <ShareToggle label="Incluir versión" checked={includeVersion} onChange={setIncludeVersion} />
                <ShareToggle label="Incluir firma Hakham" checked={includeSignature} onChange={setIncludeSignature} />
              </div>

              <p className="mt-3 rounded-2xl bg-[#faf6ee] px-4 py-3 text-sm leading-relaxed whitespace-pre-line text-stone-700">
                {hasText ? getComposedText() : 'Escribe una cita para ver la vista previa…'}
              </p>

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  disabled={!hasText}
                  onClick={() => void handleCopy()}
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-stone-200 text-sm font-semibold text-stone-800 active:bg-stone-100 disabled:opacity-40"
                >
                  <Copy className="h-5 w-5" />
                  {t('common.copyText')}
                </button>
                <button
                  type="button"
                  disabled={!hasText}
                  onClick={() => void handleShareText()}
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1A1513] text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-40"
                >
                  <Share2 className="h-5 w-5" />
                  Compartir
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-stone-100 p-1" role="group" aria-label="Formato de imagen">
                <button type="button" aria-pressed={format === 'square'} onClick={() => setFormat('square')} className={tabButtonClass(format === 'square')}>
                  {t('share.square')}
                </button>
                <button type="button" aria-pressed={format === 'story'} onClick={() => setFormat('story')} className={tabButtonClass(format === 'story')}>
                  {t('share.story')}
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Color de fondo">
                {VERSE_CARD_BGS.map((def) => (
                  <button
                    key={def.key}
                    type="button"
                    aria-label={t(`share.bg${def.key === 'negro' ? 'Negro' : def.key === 'espresso' ? 'Espresso' : def.key === 'crema' ? 'Crema' : def.key === 'sepia' ? 'Sepia' : 'Oro'}`)}
                    aria-pressed={cardBg === def.key}
                    onClick={() => setCardBg(def.key)}
                    className={`flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${
                      cardBg === def.key
                        ? 'bg-[#1A1513] text-white'
                        : 'border border-stone-200 text-stone-600 active:bg-stone-100'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/15"
                      style={{ backgroundColor: def.swatch }}
                    />
                    {t(`share.bg${def.key === 'negro' ? 'Negro' : def.key === 'espresso' ? 'Espresso' : def.key === 'crema' ? 'Crema' : def.key === 'sepia' ? 'Sepia' : 'Oro'}`)}
                  </button>
                ))}
              </div>

              <div className="mt-4 flex justify-center">
                <canvas
                  ref={canvasRef}
                  width={1080}
                  height={format === 'square' ? 1080 : 1920}
                  className={`h-auto rounded-2xl shadow-lg ${format === 'square' ? 'w-[240px]' : 'w-[190px]'}`}
                  style={{ maxHeight: '44dvh' }}
                  aria-label="Vista previa de la imagen para compartir"
                />
              </div>

              <button
                type="button"
                onClick={() => void handleShareImage()}
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] text-sm font-semibold text-white active:bg-stone-800"
              >
                <Share2 className="h-5 w-5" />
                Compartir
              </button>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownloadImage()}
                  className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-stone-200 text-sm font-semibold text-stone-800 active:bg-stone-100"
                >
                  <Download className="h-4 w-4" />
                  Descargar
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyImageText()}
                  className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-stone-200 text-sm font-semibold text-stone-800 active:bg-stone-100"
                >
                  <Copy className="h-4 w-4" />
                  {t('common.copyText')}
                </button>
              </div>
            </>
          )}

          {notice && (
            <p className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-center text-sm font-medium text-emerald-800">
              <Check className="h-4 w-4" />
              {notice}
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
