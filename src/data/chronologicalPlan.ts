import type { BiblePlanDay, HakhamDB } from '../db/hakhamDB'

/**
 * Plan bíblico cronológico — primeros 30 días (Génesis y Job).
 *
 * Orden cronológico clásico: la historia patriarcal (Génesis 1-11) transcurre
 * en la misma época que Job, así que después de Génesis 11 se lee Job completo
 * y luego se continúa con Abraham (Génesis 12 en adelante).
 *
 * El plan completo de 365 días se importa con `importFullYearPlan()`.
 */
export const INITIAL_30_DAYS: BiblePlanDay[] = [
  { id: 1, dateLabel: 'Día 1', passages: ['Génesis 1:1–2:25'], completed: false, notes: '' },
  { id: 2, dateLabel: 'Día 2', passages: ['Génesis 3:1–4:26'], completed: false, notes: '' },
  { id: 3, dateLabel: 'Día 3', passages: ['Génesis 5:1–6:22'], completed: false, notes: '' },
  { id: 4, dateLabel: 'Día 4', passages: ['Génesis 7:1–8:22'], completed: false, notes: '' },
  { id: 5, dateLabel: 'Día 5', passages: ['Génesis 9:1–11:32'], completed: false, notes: '' },
  { id: 6, dateLabel: 'Día 6', passages: ['Job 1:1–2:13'], completed: false, notes: '' },
  { id: 7, dateLabel: 'Día 7', passages: ['Job 3:1–5:27'], completed: false, notes: '' },
  { id: 8, dateLabel: 'Día 8', passages: ['Job 6:1–9:35'], completed: false, notes: '' },
  { id: 9, dateLabel: 'Día 9', passages: ['Job 10:1–13:28'], completed: false, notes: '' },
  { id: 10, dateLabel: 'Día 10', passages: ['Job 14:1–17:16'], completed: false, notes: '' },
  { id: 11, dateLabel: 'Día 11', passages: ['Job 18:1–21:34'], completed: false, notes: '' },
  { id: 12, dateLabel: 'Día 12', passages: ['Job 22:1–25:6'], completed: false, notes: '' },
  { id: 13, dateLabel: 'Día 13', passages: ['Job 26:1–29:25'], completed: false, notes: '' },
  { id: 14, dateLabel: 'Día 14', passages: ['Job 30:1–33:33'], completed: false, notes: '' },
  { id: 15, dateLabel: 'Día 15', passages: ['Job 34:1–37:24'], completed: false, notes: '' },
  { id: 16, dateLabel: 'Día 16', passages: ['Job 38:1–39:30'], completed: false, notes: '' },
  {
    id: 17,
    dateLabel: 'Día 17',
    passages: ['Job 40:1–42:17', 'Génesis 12:1–9'],
    completed: false,
    notes: '',
  },
  { id: 18, dateLabel: 'Día 18', passages: ['Génesis 12:10–14:24'], completed: false, notes: '' },
  { id: 19, dateLabel: 'Día 19', passages: ['Génesis 15:1–17:27'], completed: false, notes: '' },
  { id: 20, dateLabel: 'Día 20', passages: ['Génesis 18:1–19:38'], completed: false, notes: '' },
  { id: 21, dateLabel: 'Día 21', passages: ['Génesis 20:1–22:24'], completed: false, notes: '' },
  { id: 22, dateLabel: 'Día 22', passages: ['Génesis 23:1–24:67'], completed: false, notes: '' },
  { id: 23, dateLabel: 'Día 23', passages: ['Génesis 25:1–26:35'], completed: false, notes: '' },
  { id: 24, dateLabel: 'Día 24', passages: ['Génesis 27:1–28:22'], completed: false, notes: '' },
  { id: 25, dateLabel: 'Día 25', passages: ['Génesis 29:1–30:43'], completed: false, notes: '' },
  { id: 26, dateLabel: 'Día 26', passages: ['Génesis 31:1–32:32'], completed: false, notes: '' },
  { id: 27, dateLabel: 'Día 27', passages: ['Génesis 33:1–35:29'], completed: false, notes: '' },
  { id: 28, dateLabel: 'Día 28', passages: ['Génesis 36:1–38:30'], completed: false, notes: '' },
  { id: 29, dateLabel: 'Día 29', passages: ['Génesis 39:1–41:57'], completed: false, notes: '' },
  { id: 30, dateLabel: 'Día 30', passages: ['Génesis 42:1–44:34'], completed: false, notes: '' },
]

/** Forma flexible de cada entrada en el JSON de 365 días. */
export interface ChronologicalDayInput {
  id?: number
  day?: number
  dateLabel?: string
  passages?: string[] | string
  completed?: boolean
  notes?: string
}

function normalizePassages(value: string[] | string | undefined, day: number): string[] {
  if (typeof value === 'string') {
    return value
      .split(/[;,]/)
      .map((p) => p.trim())
      .filter(Boolean)
  }
  if (Array.isArray(value)) {
    const passages = value.map((p) => String(p).trim()).filter(Boolean)
    if (passages.length > 0) return passages
  }
  throw new Error(`El día ${day} no tiene pasajes definidos.`)
}

/**
 * Valida y normaliza un JSON de plan completo de 365 días.
 *
 * Formato esperado: un array de 365 objetos, cada uno con:
 * - `day` o `id`: número de día (1-365, sin repetir)
 * - `passages`: string o array de strings (p. ej. "Génesis 1:1–2:25")
 * - `dateLabel` (opcional), `completed` (opcional), `notes` (opcional)
 */
export function normalizeFullYearPlan(raw: unknown): BiblePlanDay[] {
  if (!Array.isArray(raw)) {
    throw new Error('El JSON del plan debe ser un array de 365 días.')
  }
  if (raw.length !== 365) {
    throw new Error(`El plan completo debe tener 365 días; el archivo trae ${raw.length}.`)
  }

  const seen = new Set<number>()
  const days: BiblePlanDay[] = raw.map((entry, index) => {
    const input = entry as ChronologicalDayInput
    const id = Number(input.id ?? input.day)
    if (!Number.isInteger(id) || id < 1 || id > 365) {
      throw new Error(`Entrada ${index + 1}: el día (${String(input.id ?? input.day)}) no es válido.`)
    }
    if (seen.has(id)) {
      throw new Error(`El día ${id} aparece repetido en el JSON.`)
    }
    seen.add(id)
    return {
      id,
      dateLabel: input.dateLabel?.trim() ? input.dateLabel : `Día ${id}`,
      passages: normalizePassages(input.passages, id),
      completed: Boolean(input.completed),
      notes: typeof input.notes === 'string' ? input.notes : '',
    }
  })

  return days.sort((a, b) => a.id - b.id)
}

/** Parsea el texto de un archivo .json y devuelve el plan normalizado. */
export function parseFullYearPlanJson(text: string): BiblePlanDay[] {
  let raw: unknown
  try {
    raw = JSON.parse(text) as unknown
  } catch {
    throw new Error('El archivo no es un JSON válido.')
  }
  return normalizeFullYearPlan(raw)
}

/**
 * Importa un plan completo de 365 días en la base de datos.
 * Este helper conserva el progreso: si un día ya existe con `completed=true`
 * o con notas, no se pisa ese estado al importar (solo se actualizan
 * `dateLabel` y `passages`).
 */
export async function importFullYearPlan(raw: unknown, db: HakhamDB): Promise<number> {
  const incoming = normalizeFullYearPlan(raw)
  // Preserva progreso: un día ya completado o con notas no pierde su estado.
  const existing = await db.biblePlan.toArray()
  const byId = new Map(existing.map((d) => [d.id, d]))
  const merged = incoming.map((day) => {
    const prev = byId.get(day.id)
    if (!prev) return day
    return {
      ...day,
      completed: prev.completed || day.completed,
      notes: prev.notes || day.notes,
    }
  })
  await db.biblePlan.bulkPut(merged)
  return merged.length
}
