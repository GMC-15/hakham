import { useState } from 'react'
import { Flame, HeartHandshake, Share2 } from 'lucide-react'
import { hakhamDB } from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { levelForPoints } from '../data/levels'
import { computeEffectiveStreak, yesterdayLocalISO } from '../lib/reading'
import { daysBetweenLocalISO, todayLocalISO } from '../lib/dates'
import { applyGraceDay } from '../services/rewards'
import { shareLevelCard } from '../lib/levelCard'
import { GemBadge } from './GemBadge'

function parseMeta<T>(rows: Array<{ key: string; value: string }> | undefined, key: string, fallback: T): T {
  const row = rows?.find((r) => r.key === key)
  if (!row) return fallback
  try {
    return JSON.parse(row.value) as T
  } catch {
    return fallback
  }
}

/** Nivel actual, puntos, racha y Día de gracia (reutilizable en Home, Fase 3). */
export function LevelStatusCard() {
  const events = useLiveQuery(() => hakhamDB.rewardEvents.toArray(), [])
  const metaRows = useLiveQuery(() => hakhamDB.rewardsMeta.toArray(), [])
  const plan = useLiveQuery(() => hakhamDB.biblePlan.orderBy('id').toArray(), [])
  const settings = useLiveQuery(() => hakhamDB.settings.get(1), [])
  const [notice, setNotice] = useState<string | null>(null)

  if (events === undefined || plan === undefined) {
    return (
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <p className="py-4 text-center text-sm text-stone-500">Cargando tu nivel…</p>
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
  const graceLabel = prelaunch
    ? 'Día de gracia: Disponible'
    : usedThisMonth
      ? 'Día de gracia: Usado este mes'
      : 'Día de gracia: Disponible'

  const handleGrace = async () => {
    const ok = await applyGraceDay().catch(() => false)
    setNotice(ok ? 'Día de gracia aplicado.' : 'No se pudo aplicar el día de gracia.')
  }

  const handleShare = async () => {
    const result = await shareLevelCard({ level, totalPoints, streak })
    setNotice(
      result === 'failed' ? 'No se pudo generar la tarjeta.' : 'Tarjeta de nivel lista.',
    )
  }

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-4">
        <GemBadge level={level} glow className="h-16 w-16 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-widest text-stone-500 uppercase">Nivel</p>
          <h2 className="font-serif text-2xl leading-tight font-semibold text-stone-900">
            {level.name}
          </h2>
          <p className="text-sm text-stone-500">
            {totalPoints.toLocaleString('es-ES')} pts
            {next ? ` · siguiente: ${next.name} (${next.minPoints.toLocaleString('es-ES')})` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleShare()}
          aria-label="Compartir nivel"
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-700 active:bg-stone-100"
        >
          <Share2 className="h-4 w-4" />
          Compartir
        </button>
      </div>

      <div
        className="mt-4 h-2.5 overflow-hidden rounded-full bg-stone-200"
        role="progressbar"
        aria-valuenow={Math.round(progress * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={next ? `Progreso hacia ${next.name}` : 'Nivel máximo alcanzado'}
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
          Racha: <strong className="text-stone-900">{streak} {streak === 1 ? 'día' : 'días'}</strong>
        </span>
        <span className="flex items-center gap-1.5">
          <HeartHandshake className="h-4 w-4 text-[#C59827]" />
          {graceLabel}
        </span>
      </div>

      {atRisk && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-[#E99313]/40 bg-[#F9F6F0] px-3.5 py-3">
          <p className="text-sm text-stone-800">Tu racha está en riesgo.</p>
          <button
            type="button"
            onClick={() => void handleGrace()}
            className="min-h-11 shrink-0 rounded-xl bg-[#1A1513] px-3.5 text-sm font-semibold text-white active:bg-stone-800"
          >
            Usar día de gracia
          </button>
        </div>
      )}

      {notice && (
        <p role="status" className="mt-3 text-sm font-medium text-emerald-700">
          {notice}
        </p>
      )}
    </section>
  )
}
