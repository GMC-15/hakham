import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, ChevronUp, Flag, Share2, Undo2, X } from 'lucide-react'
import { useBodyScrollLock, useEscapeKey } from '../lib/modalHooks'
import { hakhamDB } from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { CHALLENGES_2027, activeChallengeForDate } from '../data/challenges2027'
import { todayLocalISO } from '../lib/dates'
import { awardChallenge } from '../services/rewards'
import { formatDayMonth } from '../i18n/format'
import { levelForPoints } from '../data/levels'
import { ChallengeShareModal } from './ChallengeShareModal'

function formatRange(start: string, end: string): string {
  return `${formatDayMonth(start)} – ${formatDayMonth(end)}`
}

interface ActiveChallengeCardProps {
  variant?: 'card' | 'carousel'
  onOverlayOpen?: (open: boolean) => void
}

/** Reto quincenal activo + lista de los 26 (reutilizable en Home). */
export function ActiveChallengeCard({ variant = 'card', onOverlayOpen }: ActiveChallengeCardProps) {
  const { t } = useTranslation()
  const progressRows = useLiveQuery(() => hakhamDB.challengeProgress.toArray(), [])
  const [showAll, setShowAll] = useState(false)
  const [showSheet, setShowSheet] = useState(false)
  const [showShare, setShowShare] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const rewardEvents = useLiveQuery(() => hakhamDB.rewardEvents.toArray(), [])

  useEffect(() => {
    onOverlayOpen?.(showSheet || showShare)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSheet, showShare])

  useBodyScrollLock(showSheet)
  useEscapeKey(showSheet, () => setShowSheet(false))

  if (progressRows === undefined) {
    return (
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <p className="py-4 text-center text-sm text-stone-500">{t('challenge.loading')}</p>
      </section>
    )
  }

  const progressById = new Map(progressRows.map((r) => [r.challengeId, r] as const))
  const { challenge, upcoming } = activeChallengeForDate(todayLocalISO())
  const row = progressById.get(challenge.id)
  const completedSteps = Math.min(row?.completedSteps ?? 0, challenge.targetCount)
  const completed = (row?.completedAt ?? null) !== null || completedSteps >= challenge.targetCount
  const challengeName = t(`challenge.items.${challenge.id}.title`)
  const challengeDescription = t(`challenge.items.${challenge.id}.description`)

  const registerStep = async () => {
    if (completed) return
    const today = todayLocalISO()
    const current = row ?? {
      challengeId: challenge.id,
      completedSteps: 0,
      stepDates: [],
      completedAt: null,
    }
    const nextSteps = Math.min(challenge.targetCount, current.completedSteps + 1)
    const done = nextSteps >= challenge.targetCount
    await hakhamDB.challengeProgress.put({
      challengeId: challenge.id,
      completedSteps: nextSteps,
      stepDates: [...current.stepDates, today],
      completedAt: done ? new Date().toISOString() : current.completedAt,
    })
    if (done) {
      await awardChallenge(challenge.id).catch(() => undefined)
      setNotice(t('challenge.completedPoints'))
    } else {
      setNotice(null)
    }
  }

  const undoStep = async () => {
    if (!row || completed || row.completedSteps <= 0) return
    await hakhamDB.challengeProgress.put({
      ...row,
      completedSteps: row.completedSteps - 1,
      stepDates: row.stepDates.slice(0, -1),
      completedAt: null,
    })
    setNotice(null)
  }

  const shareChallenge = () => setShowShare(true)

  const shareLevel = levelForPoints(
    (rewardEvents ?? []).reduce((sum, e) => sum + e.points, 0),
  ).level
  const defaultShareMessage =
    challenge.share || completed
      ? t(`challenge.items.${challenge.id}.defaultShareMessage`)
      : t('challenge.defaultProgressMessage', { name: challengeName, done: completedSteps, total: challenge.targetCount })
  const shareModal = showShare ? (
    <ChallengeShareModal
      data={{
        challengeId: challenge.id,
        challengeName: t(`challenge.items.${challenge.id}.title`),
        completedSteps,
        targetCount: challenge.targetCount,
        completed,
        level: shareLevel,
      }}
      initialMessage={defaultShareMessage}
      onClose={() => setShowShare(false)}
    />
  ) : null

  const challengeList = (
    <ul className="divide-y divide-stone-100">
      {CHALLENGES_2027.map((c) => {
        const r = progressById.get(c.id)
        const done = r?.completedAt != null || (r?.completedSteps ?? 0) >= c.targetCount
        const isActive = c.id === challenge.id
        return (
          <li key={c.id} className="flex items-center gap-2 py-2 text-sm">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                done
                  ? 'bg-emerald-600 text-white'
                  : isActive
                    ? 'bg-[#E99313] text-[#1A1513]'
                    : 'bg-stone-100 text-stone-500'
              }`}
            >
              {done ? <Check className="h-3.5 w-3.5" /> : c.id}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-stone-800">{c.name}</span>
              <span className="block text-xs text-stone-400">{formatRange(c.start, c.end)}</span>
            </span>
            <span className="shrink-0 text-xs text-stone-500">
              {done
                ? t('challenge.completedPoints').split(' ·')[0]
                : `${Math.min(r?.completedSteps ?? 0, c.targetCount)}/${c.targetCount}`}
            </span>
          </li>
        )
      })}
    </ul>
  )

  if (variant === 'carousel') {
    return (
      <div className="flex h-full flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-serif text-lg font-semibold text-[#F9F6F0]">
              <Flag className="h-4 w-4 text-[#C59827]" />
              Challenge
            </h3>
            <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-[#EAD9B8] tabular-nums">
              {challenge.id} / 26
              {upcoming ? ` · ${t('challenge.startsJan1')}` : ''}
            </span>
          </div>
          <p className="mt-1 text-[11px] font-semibold tracking-wide text-[#C59827] uppercase">
            {formatRange(challenge.start, challenge.end)}
          </p>
          <h4 className="mt-0.5 font-serif text-xl leading-snug font-semibold break-words text-[#F9F6F0]">
            {challengeName}
          </h4>
          <p className="mt-1 line-clamp-2 text-xs leading-snug break-words text-stone-300">
            {challengeDescription}
          </p>
        </div>

        <div>
          <div className="flex items-end gap-2 text-xs text-stone-200">
            <span className="min-w-0 flex-1 leading-snug break-words">
              {completed ? (
                <span className="flex items-center gap-1 font-semibold text-emerald-300">
                  <Check className="h-3.5 w-3.5 shrink-0" /> {t('challenge.completedPoints')}
                </span>
              ) : (
                t('challenge.steps', { done: completedSteps, total: challenge.targetCount })
              )}
            </span>
            <span
              aria-hidden
              className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-[#EAD9B8] tabular-nums"
            >
              {completedSteps}/{challenge.targetCount}
            </span>
            {challenge.share && (
              <button
                type="button"
                onClick={() => void shareChallenge()}
                aria-label={t('challenge.shareAria')}
                className="flex min-h-9 items-center gap-1 rounded-lg bg-white/10 px-2.5 font-semibold text-stone-100 active:bg-white/20"
              >
                <Share2 className="h-3.5 w-3.5" />
                {t('challenge.share')}
              </button>
            )}
          </div>
          <div
            className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/15"
            role="progressbar"
            aria-valuenow={completedSteps}
            aria-valuemin={0}
            aria-valuemax={challenge.targetCount}
            aria-label={t('challenge.progressAria', { name: challengeName })}
          >
            <div
              className="h-full rounded-full bg-[#C59827] transition-all"
              style={{ width: `${Math.round((completedSteps / challenge.targetCount) * 100)}%` }}
            />
          </div>
          <div className="mt-3 flex items-center gap-2">
            {!completed ? (
              <>
                <button
                  type="button"
                  onClick={() => void registerStep()}
                  className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#C59827] px-3 text-sm font-bold text-[#1A1513] active:opacity-85"
                >
                  <Check className="h-4 w-4" />
                  {t('challenge.register')}
                </button>
                {completedSteps > 0 && (
                  <button
                    type="button"
                    onClick={() => void undoStep()}
                    aria-label={t('challenge.undoAria')}
                    className="flex min-h-11 w-11 items-center justify-center rounded-xl border border-white/25 text-stone-100 active:bg-white/10"
                  >
                    <Undo2 className="h-4 w-4" />
                  </button>
                )}
              </>
            ) : (
              <span className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600/25 text-sm font-bold text-emerald-200">
                <Check className="h-4 w-4" />
                {t('challenge.completedPoints')}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowSheet(true)}
              className="flex min-h-11 items-center rounded-xl border border-white/25 px-3 text-sm font-semibold text-stone-100 active:bg-white/10"
            >
              {t('challenge.viewShort')}
            </button>
          </div>
          {notice && (
            <p role="status" className="mt-1.5 text-xs font-medium text-emerald-300">
              {notice}
            </p>
          )}
        </div>

        {showSheet &&
          createPortal(
            <div
              className="fixed inset-0 z-[100] flex items-end justify-center bg-[#1A1513]/70 px-4 backdrop-blur-[2px] sm:items-center"
              style={{
                paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)',
                paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)',
              }}
              role="dialog"
              aria-modal="true"
              aria-label="Los 26 retos"
              onClick={() => setShowSheet(false)}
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
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  {t('challenge.listTitle')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSheet(false)}
                  aria-label={t('challenge.closeListAria')}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-stone-500 active:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
                <div className="mt-2">{challengeList}</div>
              </div>
            </div>,
            document.body,
          )}
        {shareModal}
      </div>
    )
  }

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-stone-900">
          <Flag className="h-5 w-5 text-[#E99313]" />
          Challenge
        </h2>
        <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-bold text-stone-600">
          {challenge.id} / 26
        </span>
      </div>

      <p className="mt-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">
        {formatRange(challenge.start, challenge.end)}
        {upcoming ? ` · ${t('challenge.startsJan1')}` : ''}
      </p>
      <h3 className="mt-1 font-serif text-xl leading-snug font-semibold text-stone-900">
        {challengeName}
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-stone-600">{challengeDescription}</p>

      <div className="mt-3 flex items-center justify-between text-sm">
        {completed ? (
          <span className="flex items-center gap-1.5 font-semibold text-emerald-700">
            <Check className="h-4 w-4" /> {t('challenge.completedPoints')}
          </span>
        ) : (
          <span className="text-stone-600">
            {t('challenge.steps', { done: completedSteps, total: challenge.targetCount })}
          </span>
        )}
        {challenge.share && (
          <button
            type="button"
            onClick={() => void shareChallenge()}
            className="flex min-h-11 items-center gap-1.5 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-700 active:bg-stone-100"
          >
            <Share2 className="h-4 w-4" />
            {t('challenge.share')}
          </button>
        )}
      </div>

      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200"
        role="progressbar"
        aria-valuenow={completedSteps}
        aria-valuemin={0}
        aria-valuemax={challenge.targetCount}
        aria-label={t('challenge.progressAria', { name: challengeName })}
      >
        <div
          className="h-full rounded-full bg-[#E99313] transition-all"
          style={{ width: `${Math.round((completedSteps / challenge.targetCount) * 100)}%` }}
        />
      </div>

      {!completed && (
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => void registerStep()}
            className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1A1513] px-4 text-base font-semibold text-white active:bg-stone-800"
          >
            <Check className="h-5 w-5" />
            {t('challenge.register')}
          </button>
          {completedSteps > 0 && (
            <button
              type="button"
              onClick={() => void undoStep()}
              aria-label={t('challenge.undoAria')}
              className="flex min-h-[52px] w-14 items-center justify-center rounded-2xl border-2 border-stone-200 text-stone-700 active:bg-stone-100"
            >
              <Undo2 className="h-5 w-5" />
            </button>
          )}
        </div>
      )}

      {notice && (
        <p role="status" className="mt-3 text-sm font-medium text-emerald-700">
          {notice}
        </p>
      )}

      <button
        type="button"
        onClick={() => setShowAll((v) => !v)}
        aria-expanded={showAll}
        className="mt-4 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-stone-200 text-sm font-semibold text-stone-700 active:bg-stone-100"
      >
        {showAll ? t('challenge.hideAll') : t('challenge.viewAll')}
        {showAll ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {showAll && <div className="mt-3">{challengeList}</div>}
      {shareModal}
    </section>
  )
}
