import { hakhamDB, type RewardEventType } from '../db/hakhamDB'
import { computeStreak, yesterdayLocalISO } from '../lib/reading'
import { daysBetweenLocalISO, todayLocalISO } from '../lib/dates'
import { levelForPoints } from '../data/levels'

export const POINTS = {
  bibleDay: 25,
  note: 10,
  bookGoal: 10,
  challenge: 150,
} as const

export function streakBonusPoints(streak: number): number {
  if (streak >= 30) return 15
  if (streak >= 7) return 10
  if (streak >= 2) return 5
  return 0
}

/** Añade un evento de puntos solo si su clave no existe (idempotente). */
export async function awardEvent(
  eventKey: string,
  type: RewardEventType,
  points: number,
  dateKey: string = todayLocalISO(),
): Promise<boolean> {
  const existing = await hakhamDB.rewardEvents.get(eventKey)
  if (existing) return false
  await hakhamDB.rewardEvents.add({
    eventKey,
    type,
    points,
    dateKey,
    createdAt: new Date().toISOString(),
  })
  return true
}

export async function getTotalPoints(): Promise<number> {
  const events = await hakhamDB.rewardEvents.toArray()
  return events.reduce((sum, e) => sum + e.points, 0)
}

export async function getRewardsMeta<T>(key: string, fallback: T): Promise<T> {
  try {
    const row = await hakhamDB.rewardsMeta.get(key)
    if (!row) return fallback
    return JSON.parse(row.value) as T
  } catch {
    return fallback
  }
}

export async function setRewardsMeta(key: string, value: unknown): Promise<void> {
  await hakhamDB.rewardsMeta.put({ key, value: JSON.stringify(value) })
}

async function activePlanId(): Promise<string> {
  const settings = await hakhamDB.settings.get(1)
  return settings?.activePlanId ?? 'plan'
}

/** +25 por día bíblico completado (una sola vez por día del plan). */
export async function awardBibleDay(dayId: number): Promise<boolean> {
  const planId = await activePlanId()
  return awardEvent(`bible-day:${planId}:${dayId}`, 'bible_day', POINTS.bibleDay)
}

/** Bono diario según la racha actual (clave por fecha). */
export async function awardStreakBonus(): Promise<boolean> {
  const plan = await hakhamDB.biblePlan.orderBy('id').toArray()
  const points = streakBonusPoints(computeStreak(plan))
  if (points <= 0) return false
  return awardEvent(`streak-bonus:${todayLocalISO()}`, 'streak_bonus', points)
}

/** +10 por reflexión/nota (máximo 1 vez al día). */
export async function awardNote(): Promise<boolean> {
  return awardEvent(`note:${todayLocalISO()}`, 'note', POINTS.note)
}

/** +10 por meta diaria de libro completada (máximo 1 vez al día). */
export async function awardBookGoal(): Promise<boolean> {
  return awardEvent(`book-goal:${todayLocalISO()}`, 'book_goal', POINTS.bookGoal)
}

/** +150 al completar un reto quincenal (una sola vez por reto). */
export async function awardChallenge(challengeId: number): Promise<boolean> {
  return awardEvent(`challenge:${challengeId}`, 'challenge', POINTS.challenge)
}

/**
 * Inicialización silenciosa tras la actualización: acredita los días ya
 * marcados del plan activo y fija el nivel celebrado inicial (sin modal).
 */
export async function initializeRewards(): Promise<void> {
  if (await getRewardsMeta<boolean>('initialized', false)) return
  const [plan, settings] = await Promise.all([
    hakhamDB.biblePlan.orderBy('id').toArray(),
    hakhamDB.settings.get(1),
  ])
  const planId = settings?.activePlanId ?? 'plan'
  const startIso = settings?.planStartDate ?? null
  for (const day of plan) {
    if (!day.completed) continue
    let dateKey = todayLocalISO()
    if (startIso) {
      const base = new Date(`${startIso}T12:00:00`)
      if (!Number.isNaN(base.getTime())) {
        base.setDate(base.getDate() + (day.id - 1))
        dateKey = todayLocalISO(base)
      }
    }
    await awardEvent(`bible-day:${planId}:${day.id}`, 'bible_day', POINTS.bibleDay, dateKey)
  }
  const total = await getTotalPoints()
  await setRewardsMeta('lastCelebratedLevel', levelForPoints(total).index)
  await setRewardsMeta('initialized', true)
}

export interface GraceState {
  /** Fechas protegidas guardadas. */
  dates: string[]
  /** Ya se usó el Día de gracia del mes en curso. */
  usedThisMonth: boolean
  /** Disponible este mes (y no en pre-lanzamiento). */
  available: boolean
  prelaunch: boolean
  /** Faltó solo ayer y la racha está en riesgo. */
  atRisk: boolean
  yesterday: string | null
}

export async function getGraceState(): Promise<GraceState> {
  const today = todayLocalISO()
  const dates = await getRewardsMeta<string[]>('graceDates', [])
  const safeDates = Array.isArray(dates) ? dates.filter((d) => typeof d === 'string') : []
  const month = today.slice(0, 7)
  const yesterday = yesterdayLocalISO(today)
  const prelaunch = today < '2027-01-01'
  const usedThisMonth = safeDates.some((d) => d.slice(0, 7) === month)
  const settings = await hakhamDB.settings.get(1)
  const gap =
    settings?.lastBibleReadDate != null
      ? daysBetweenLocalISO(settings.lastBibleReadDate, today)
      : null
  const yesterdayUsed = yesterday !== null && safeDates.includes(yesterday)
  const yesterdayMonthUsed =
    yesterday !== null && safeDates.some((d) => d.slice(0, 7) === yesterday.slice(0, 7))
  const atRisk =
    !prelaunch &&
    gap === 2 &&
    yesterday !== null &&
    !yesterdayUsed &&
    !yesterdayMonthUsed
  return {
    dates: safeDates,
    usedThisMonth,
    available: !prelaunch && !usedThisMonth,
    prelaunch,
    atRisk,
    yesterday,
  }
}

/**
 * Consume el Día de gracia de ayer si está en riesgo y libre este mes.
 * Devuelve true si quedó aplicado.
 */
export async function applyGraceDay(): Promise<boolean> {
  const state = await getGraceState()
  if (!state.atRisk || !state.yesterday) return false
  await setRewardsMeta('graceDates', [...state.dates, state.yesterday])
  return true
}
