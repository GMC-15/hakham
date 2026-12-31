export interface LevelDef {
  level: number
  name: string
  minPoints: number
  primary: string
  accent: string
  /** Variante geométrica de la gema (0–5). */
  variant: number
}

/** Claves i18n de nombres visibles por nivel (índice = level - 1). */
export const LEVEL_NAME_KEYS = ['cobre', 'bronce', 'plata', 'oro', 'esmeralda', 'diamante'] as const

export const LEVELS: LevelDef[] = [
  { level: 1, name: 'Cobre', minPoints: 0, primary: '#B87333', accent: '#D89A5B', variant: 0 },
  { level: 2, name: 'Bronce', minPoints: 250, primary: '#8C6239', accent: '#C49A6C', variant: 1 },
  { level: 3, name: 'Plata', minPoints: 750, primary: '#9CA3AF', accent: '#E5E7EB', variant: 2 },
  { level: 4, name: 'Oro', minPoints: 1600, primary: '#C59827', accent: '#E99313', variant: 3 },
  { level: 5, name: 'Esmeralda', minPoints: 3000, primary: '#0F6B4D', accent: '#34D399', variant: 4 },
  { level: 6, name: 'Diamante', minPoints: 5000, primary: '#E8EEF5', accent: '#F3C969', variant: 5 },
]

export interface LevelStatus {
  level: LevelDef
  index: number
  next: LevelDef | null
  /** 0–1 hacia el siguiente nivel (1 en Diamante). */
  progress: number
}

export function levelForPoints(totalPoints: number): LevelStatus {
  const points = Math.max(0, Math.floor(totalPoints))
  let index = 0
  for (let i = 0; i < LEVELS.length; i++) {
    if (points >= LEVELS[i].minPoints) index = i
  }
  const level = LEVELS[index]
  const next = index + 1 < LEVELS.length ? LEVELS[index + 1] : null
  const progress = next
    ? Math.min(1, Math.max(0, (points - level.minPoints) / (next.minPoints - level.minPoints)))
    : 1
  return { level, index, next, progress }
}
