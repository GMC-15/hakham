import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { LEVELS, LEVEL_NAME_KEYS } from '../data/levels'
import { useBodyScrollLock, useEscapeKey } from '../lib/modalHooks'
import { GemBadge } from './GemBadge'

interface QuickGuideModalProps {
  open: boolean
  onClose: () => void
}

const POINTS_ROWS: Array<{ labelKey: string; valueKey?: string; value?: string }> = [
  { labelKey: 'guide.rows.bible', value: '+25' },
  { labelKey: 'guide.rows.streak', valueKey: 'guide.streakRange' },
  { labelKey: 'guide.rows.note', value: '+10' },
  { labelKey: 'guide.rows.book', value: '+10' },
  { labelKey: 'guide.rows.challenge', value: '+150' },
  { labelKey: 'guide.rows.grace', valueKey: 'guide.graceOnce' },
]

/** Guía rápida interactiva de 4 fichas (no sustituye el recorrido inicial). */
export function QuickGuideModal({ open, onClose }: QuickGuideModalProps) {
  const { t } = useTranslation()
  const [step, setStep] = useState(0)
  const touchStartX = useRef<number | null>(null)
  useBodyScrollLock(open)
  useEscapeKey(open, onClose)
  if (!open) return null

  const last = step === 3
  const goNext = () => (last ? onClose() : setStep((s) => Math.min(3, s + 1)))
  const goPrev = () => setStep((s) => Math.max(0, s - 1))

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#1A1513]/70 px-4 backdrop-blur-[2px] sm:items-center"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t('guide.title')}
      onClick={onClose}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          e.stopPropagation()
          touchStartX.current = e.touches[0]?.clientX ?? null
        }}
        onTouchEnd={(e) => {
          e.stopPropagation()
          if (touchStartX.current === null) return
          const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current
          touchStartX.current = null
          if (dx <= -40) goNext()
          else if (dx >= 40) goPrev()
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold text-stone-900">{t('guide.title')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('guide.closeAria')}
            className="flex h-10 w-10 items-center justify-center rounded-full text-stone-500 active:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-2 flex justify-center gap-1.5" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${
                i === step ? 'w-6 bg-[#E99313]' : 'w-1.5 bg-stone-200'
              }`}
            />
          ))}
        </div>

        {step === 0 && (
          <div className="py-4">
            <h3 className="text-center font-serif text-xl font-semibold text-stone-900">{t('guide.levels')}</h3>
            <div className="mt-4 grid grid-cols-3 gap-3">
              {LEVELS.map((level) => (
                <div key={level.level} className="flex flex-col items-center gap-1">
                  <GemBadge level={level} className="h-12 w-12" />
                  <span className="text-sm font-semibold text-stone-800">{t(`levels.${LEVEL_NAME_KEYS[level.level - 1]}`)}</span>
                  <span className="text-xs text-stone-500">
                    {level.minPoints.toLocaleString('es-ES')} pts
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="py-4">
            <h3 className="text-center font-serif text-xl font-semibold text-stone-900">{t('guide.points')}</h3>
            <ul className="mt-4 space-y-2">
              {POINTS_ROWS.map(({ labelKey, valueKey, value }) => (
                <li
                  key={labelKey}
                  className="flex items-center justify-between rounded-xl bg-[#F9F6F0] px-3.5 py-2.5 text-sm"
                >
                  <span className="text-stone-700">{t(labelKey)}</span>
                  <strong className="text-stone-900">{valueKey ? t(valueKey) : value}</strong>
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 2 && (
          <div className="py-6 text-center">
            <h3 className="font-serif text-xl font-semibold text-stone-900">{t('guide.challenges')}</h3>
            <p className="mx-auto mt-2 max-w-65 text-sm leading-relaxed text-stone-600">
              {t('guide.challengesText')}
            </p>
          </div>
        )}

        {step === 3 && (
          <div className="py-6 text-center">
            <h3 className="font-serif text-xl font-semibold text-stone-900">{t('guide.prayer')}</h3>
            <p className="mx-auto mt-2 max-w-65 text-sm leading-relaxed text-stone-600">
              {t('guide.prayerText')}
            </p>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrev}
            disabled={step === 0}
            className="flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl border-2 border-stone-200 text-sm font-semibold text-stone-700 active:bg-stone-100 disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
            {t('guide.prev')}
          </button>
          <button
            type="button"
            onClick={goNext}
            className="flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl bg-[#1A1513] text-sm font-semibold text-white active:bg-stone-800"
          >
            {last ? (
              t('guide.done')
            ) : (
              <>
                {t('guide.next')}
                <ChevronRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
