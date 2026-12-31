import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BookOpen, Flame, HeartHandshake, Share2 } from 'lucide-react'
import { hakhamDB } from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { LEVEL_NAME_KEYS, levelForPoints } from '../data/levels'
import { computeEffectiveStreak, yesterdayLocalISO } from '../lib/reading'
import { daysBetweenLocalISO, todayLocalISO } from '../lib/dates'
import { applyGraceDay } from '../services/rewards'
import { GemBadge } from './GemBadge'
import { LevelShareModal } from './LevelShareModal'

function parseMeta<T>(rows: Array<{ key: string; value: string }> | undefined, key: string, fallback: T): T {
  const row = rows?.find((r) => r.key === key)
  if (!row) return fallback
  try {
    return JSON.parse(row.value) as T
  } catch {
    return fallback
  }
}

interface LevelStatusCardProps {
  /** Abre la {t('status.guideButton')} (Home). */
  onGuide?: () => void
  /** 'carousel': variante compacta oscura para HomeCarousel. */
  variant?: 'card' | 'carousel'
  /** Avisa al carrusel cuando se abre/cierra el compartir (pausa). */
  onOverlayOpen?: (open: boolean) => void
}

/** Nivel actual, puntos, racha y Día de gracia (reutilizable en Home, Fase 3). */
export function LevelStatusCard({ onGuide, variant = 'card', onOverlayOpen }: LevelStatusCardProps) {
  const { t } = useTranslation()
  const events = useLiveQuery(() => hakhamDB.rewardEvents.toArray(), [])
  const metaRows = useLiveQuery(() => hakhamDB.rewardsMeta.toArray(), [])
  const plan = useLiveQuery(() => hakhamDB.biblePlan.orderBy('id').toArray(), [])
  const settings = useLiveQuery(() => hakhamDB.settings.get(1), [])
  const [notice, setNotice] = useState<string | null>(null)
  const [showShare, setShowShare] = useState(false)

  useEffect(() => {
    onOverlayOpen?.(showShare)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showShare])

  if (events === undefined || plan === undefined) {
    return (
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <p className="py-4 text-center text-sm text-stone-500">{t('status.loadingLevel')}</p>
      </section>
    )
  }

  const totalPoints = events.reduce((sum, e) => sum + e.points, 0)
  const status = levelForPoints(totalPoints)
  const { level, next, progress } = status
  const graceDates = parseMeta<string[]>(metaRows, 'graceDates', [])
  const streak = computeEffectiveStreak(plan, {
    graceDates: Array.isArray(graceDates) ? graceDates : [],
    lastBibleReadDate: settings?.lastBibleReadDate ?? null,
  })

  const today = todayLocalISO()
  const yesterday = yesterdayLocalISO(today)
  const prelaunch = today < '2027-01-01'
  const yesterdayMonth = yesterday?.slice(0, 7) ?? null
  const graceUsedForYesterdayMonth =
    yesterdayMonth !== null &&
    (Array.isArray(graceDates) ? graceDates : []).some((d) => d.slice(0, 7) === yesterdayMonth)
  const gap = settings?.lastBibleReadDate
    ? daysBetweenLocalISO(settings.lastBibleReadDate, today)
    : null
  const atRisk =
    !prelaunch &&
    gap === 2 &&
    yesterday !== null &&
    !graceUsedForYesterdayMonth &&
    !(Array.isArray(graceDates) ? graceDates : []).includes(yesterday)
  const usedThisMonth = (Array.isArray(graceDates) ? graceDates : []).some(
    (d) => d.slice(0, 7) === today.slice(0, 7),
  )
  const handleGrace = async () => {
    const ok = await applyGraceDay().catch(() => false)
    setNotice(ok ? t('status.graceApplied') : t('status.graceFailed'))
  }

  const handleShare = () => setShowShare(true)

  if (variant === 'carousel') {
    return (
      <div className="flex h-full flex-col justify-between p-4">
        <div className="flex items-center gap-3">
          <GemBadge level={level} glow className="h-14 w-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold tracking-widest text-[#E99313] uppercase">
              {t('status.myStatus')}
            </p>
            <h3 className="truncate font-serif text-xl leading-tight font-semibold text-[#F9F6F0]">
              {t(`levels.${LEVEL_NAME_KEYS[level.level - 1]}`)}
            </h3>
            <p className="text-xs text-stone-300">
              {t('status.points', { count: totalPoints })}
              {next
                ? ` · ${t(`levels.${LEVEL_NAME_KEYS[next.level - 1]}`)} ${next.minPoints.toLocaleString()}`
                : ''}
            </p>
          </div>
          <span className="flex shrink-0 flex-col items-end gap-1">
            <button
              type="button"
              onClick={handleShare}
              aria-label={t('status.shareLevelAria')}
              className="flex min-h-10 items-center gap-1.5 rounded-xl bg-[#E99313] px-3 text-xs font-bold text-[#1A1513] active:opacity-85"
            >
              <Share2 className="h-3.5 w-3.5" />
              {t('common.share')}
            </button>
            {onGuide && (
              <button
                type="button"
                onClick={onGuide}
                className="flex min-h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-[#E99313] active:bg-white/10"
              >
                <BookOpen className="h-3 w-3" />
                {t('status.guideButton')}
              </button>
            )}
          </span>
        </div>

        <div>
          <div
            className="h-2 overflow-hidden rounded-full bg-white/15"
            role="progressbar"
            aria-valuenow={Math.round(progress * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={
              next
                ? t('status.nextLevel', {
                    name: t(`levels.${LEVEL_NAME_KEYS[next.level - 1]}`),
                    points: next.minPoints,
                  })
                : t('status.myStatus')
            }
          >
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.round(progress * 100)}%`,
                background: `linear-gradient(90deg, ${level.primary}, ${level.accent})`,
              }}
            />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-200">
            <span className="flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 text-[#E99313]" />
              {t('status.streakShort', { count: streak })}
            </span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 font-semibold">
              {prelaunch || !usedThisMonth ? t('status.gracePillAvailable') : t('status.gracePillUsed')}
            </span>
            {atRisk && (
              <button
                type="button"
                onClick={() => void handleGrace()}
                className="rounded-full bg-[#E99313] px-2.5 py-1 font-bold text-[#1A1513] active:opacity-85"
              >
                {t('status.graceUse')}
              </button>
            )}
          </div>
          {notice && (
            <p role="status" className="mt-1.5 text-xs font-medium text-emerald-300">
              {notice}
            </p>
          )}
        </div>

        {showShare && (
          <LevelShareModal
            data={{ level, totalPoints, streak }}
            onClose={() => setShowShare(false)}
          />
        )}
      </div>
    )
  }

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-4">
        <GemBadge level={level} glow className="h-16 w-16 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-widest text-stone-500 uppercase">{t('status.level')}</p>
          <h2 className="font-serif text-2xl leading-tight font-semibold text-stone-900">
            {t(`levels.${LEVEL_NAME_KEYS[level.level - 1]}`)}
          </h2>
          <p className="text-sm text-stone-500">
            {t('status.points', { count: totalPoints })}
            {next ? ` · ${t('status.nextLevel', { name: t(`levels.${LEVEL_NAME_KEYS[next.level - 1]}`), points: next.minPoints.toLocaleString() })}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          <button
            type="button"
            onClick={handleShare}
            aria-label={t('status.shareLevelAria')}
            className="flex min-h-11 items-center gap-1.5 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-700 active:bg-stone-100"
          >
            <Share2 className="h-4 w-4" />
            {t('common.share')}
          </button>
          {onGuide && (
            <button
              type="button"
              onClick={onGuide}
              className="flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-[#C59827] active:bg-stone-100"
            >
              <BookOpen className="h-3.5 w-3.5" />
              {t('status.guideButton')}
            </button>
          )}
        </div>
      </div>

      <div
        className="mt-4 h-2.5 overflow-hidden rounded-full bg-stone-200"
        role="progressbar"
        aria-valuenow={Math.round(progress * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={
          next
            ? t('status.nextLevel', {
                name: t(`levels.${LEVEL_NAME_KEYS[next.level - 1]}`),
                points: next.minPoints,
              })
            : t('status.myStatus')
        }
      >
        <div
          className="h-full rounded-full transition-all"
          style={{
            width: `${Math.round(progress * 100)}%`,
            background: `linear-gradient(90deg, ${level.primary}, ${level.accent})`,
          }}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone-600">
        <span className="flex items-center gap-1.5">
          <Flame className="h-4 w-4 text-amber-600" />
          <strong className="text-stone-900">{t('status.streak', { count: streak })}</strong>
        </span>
        <span className="flex items-center gap-1.5">
          <HeartHandshake className="h-4 w-4 text-[#C59827]" />
          {prelaunch ? t('status.graceAvailable') : usedThisMonth ? t('status.graceUsed') : t('status.graceAvailable')}
        </span>
      </div>

      {atRisk && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-[#E99313]/40 bg-[#F9F6F0] px-3.5 py-3">
          <p className="text-sm text-stone-800">{t('status.graceRisk')}</p>
          <button
            type="button"
            onClick={() => void handleGrace()}
            className="min-h-11 shrink-0 rounded-xl bg-[#1A1513] px-3.5 text-sm font-semibold text-white active:bg-stone-800"
          >
            {t('status.graceUse')}
          </button>
        </div>
      )}

      {notice && (
        <p role="status" className="mt-3 text-sm font-medium text-emerald-700">
          {notice}
        </p>
      )}

      {showShare && (
        <LevelShareModal
          data={{ level, totalPoints, streak }}
          onClose={() => setShowShare(false)}
        />
      )}
    </section>
  )
}
