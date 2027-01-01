import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'
import { Check, Download, Link2, Share2, X } from 'lucide-react'
import type { LevelDef } from '../data/levels'
import {
  generateLevelCardBlob,
  shareLevelCard,
  type LevelCardBgKey,
  type LevelCardFormat,
} from '../lib/levelCard'
import { copyTextWithFallback, useBodyScrollLock, useEscapeKey } from '../lib/modalHooks'
import { GemBadge } from './GemBadge'
import { LEVEL_NAME_KEYS } from '../data/levels'
import { LevelCardOptionsPicker } from './LevelShareModal'

interface LevelUpModalProps {
  level: LevelDef
  totalPoints: number
  streak: number
  onClose: () => void
}

/** Celebración breve al subir de nivel, con tarjeta PNG compartible (portal). */
export function LevelUpModal({ level, totalPoints, streak, onClose }: LevelUpModalProps) {
  const { t } = useTranslation()
  const [bg, setBg] = useState<LevelCardBgKey>('espresso')
  const [format, setFormat] = useState<LevelCardFormat>('square')
  const [copied, setCopied] = useState(false)

  useBodyScrollLock(true)
  useEscapeKey(true, onClose)

  const handleShare = async () => {
    await shareLevelCard({ level, totalPoints, streak }, { bg, format }).catch(
      () => undefined,
    )
  }

  const handleDownload = async () => {
    try {
      const blob = await generateLevelCardBlob({ level, totalPoints, streak }, { bg, format })
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `hakham-nivel-${level.name.toLowerCase()}-${format === 'story' ? 'historia' : 'cuadrada'}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 4000)
    } catch {
      // Sin descarga: la celebración sigue abierta para reintentar Compartir.
    }
  }

  const handleCopy = async () => {
    const text = `${t('status.level')} ${t(`levels.${LEVEL_NAME_KEYS[level.level - 1]}`)} · ${t('status.points', { count: totalPoints })} · ${t('status.streakShort', { count: streak })} · hakham.vercel.app`
    const ok = await copyTextWithFallback(text)
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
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
      aria-label={`${t('share.newLevel')} ${t(`levels.${LEVEL_NAME_KEYS[level.level - 1]}`)}`}
      onClick={onClose}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div
        className="level-up-in max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-[#1A1513] p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <span className="w-10" aria-hidden />
          <div className="relative">
            <span
              aria-hidden
              className="absolute inset-0 -m-6 rounded-full"
              style={{
                background: `radial-gradient(circle, ${level.accent}40 0%, transparent 65%)`,
              }}
            />
            <GemBadge level={level} glow className="relative h-28 w-28" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar celebración"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-stone-300 active:bg-stone-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-xs font-bold tracking-[0.3em] text-[#E99313] uppercase">
          {t('share.newLevel')}
        </p>
        <h2 className="mt-1 font-serif text-4xl font-semibold text-[#F9F6F0]">{t(`levels.${LEVEL_NAME_KEYS[level.level - 1]}`)}</h2>
        <p className="mt-2 text-sm text-stone-300">
          {t('status.points', { count: totalPoints })} · {t('status.streakShort', { count: streak })}
        </p>

        <div className="mt-5 text-left">
          <LevelCardOptionsPicker
            bg={bg}
            onBg={setBg}
            format={format}
            onFormat={setFormat}
            variant="dark"
          />
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#E99313] px-4 text-base font-bold text-[#1A1513] active:opacity-85"
          >
            <Share2 className="h-5 w-5" />
            {t('common.share')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[52px] flex-1 rounded-2xl border-2 border-stone-600 px-4 text-base font-semibold text-white active:bg-stone-800"
          >
            {t('common.continue')}
          </button>
        </div>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => void handleDownload()}
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-600 text-sm font-semibold text-stone-200 active:bg-stone-800"
          >
            <Download className="h-4 w-4" />
            {t('common.download')}
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-600 text-sm font-semibold text-stone-200 active:bg-stone-800"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Link2 className="h-4 w-4" />}
            {copied ? t('share.copied') : t('common.copyText')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
