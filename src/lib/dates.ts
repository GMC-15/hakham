/** Fechas locales del dispositivo en formato YYYY-MM-DD (nunca UTC, para no fallar cerca de medianoche). */

export function todayLocalISO(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseLocalISO(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return null
  const y = Number(match[1])
  const m = Number(match[2])
  const d = Number(match[3])
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  return new Date(y, m - 1, d)
}

/** Días completos entre dos fechas locales (to - from). */
export function daysBetweenLocalISO(fromIso: string, toIso: string = todayLocalISO()): number | null {
  const from = parseLocalISO(fromIso)
  const to = parseLocalISO(toIso)
  if (!from || !to) return null
  return Math.round((to.getTime() - from.getTime()) / 86_400_000)
}
