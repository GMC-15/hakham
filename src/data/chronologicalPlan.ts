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

/**
 * Plan propio «Año Bíblico Cronológico 2027 · Hakham» (365 días, desde el
 * 1 de enero de 2027): lectura diaria de Génesis a Apocalipsis siguiendo el
 * desarrollo de la historia bíblica. Una cadena por día; los pasajes múltiples
 * van separados por `;` y las listas del mismo libro por comas o «y».
 */
export const PLAN_2027_TITLE = 'Año Cronológico 2027 · Hakham'
export const PLAN_2027_START_DATE = '2027-01-01'

export const PLAN_2027_RAW: string[] = [
  // Enero (días 1–31)
  'Génesis 1-3',
  'Génesis 4-6',
  'Génesis 7-10',
  'Génesis 11; Job 1-3',
  'Job 4-6',
  'Job 7-9',
  'Job 10-13',
  'Job 14-15',
  'Job 16-19',
  'Job 20-22',
  'Job 23-27',
  'Job 28-30',
  'Job 31-33',
  'Job 34-36',
  'Job 37-38',
  'Job 39-41',
  'Job 42; Génesis 12-15',
  'Génesis 16-18',
  'Génesis 19-21',
  'Génesis 22-24',
  'Génesis 25-26',
  'Génesis 27-28',
  'Génesis 29-30',
  'Génesis 31-32',
  'Génesis 33-36',
  'Génesis 37-38',
  'Génesis 39-41',
  'Génesis 42-43',
  'Génesis 44-45',
  'Génesis 46-49',
  'Génesis 50; Éxodo 1-2',
  // Febrero (días 32–59)
  'Éxodo 3-5',
  'Éxodo 6-8',
  'Éxodo 9-12',
  'Éxodo 13-14',
  'Éxodo 15-16',
  'Éxodo 17-20',
  'Éxodo 21-23',
  'Éxodo 24-25',
  'Éxodo 26-28',
  'Éxodo 29-30',
  'Éxodo 31-33',
  'Éxodo 34-36',
  'Éxodo 37-38',
  'Éxodo 39-40',
  'Levítico 1-4',
  'Levítico 5-7',
  'Levítico 8-11',
  'Levítico 12-13',
  'Levítico 14',
  'Levítico 15-18',
  'Levítico 19-20',
  'Levítico 21-23',
  'Levítico 24-25',
  'Levítico 26-27',
  'Números 1-2',
  'Números 3-4',
  'Números 5-7',
  'Números 8',
  // Marzo (días 60–90)
  'Números 9-10',
  'Números 11-13',
  'Números 14-15',
  'Números 16-18',
  'Números 19-21',
  'Números 22-24',
  'Números 25-26',
  'Números 27-29',
  'Números 30-31',
  'Números 32-33',
  'Números 34-35',
  'Números 36; Deuteronomio 1-2',
  'Deuteronomio 3-4',
  'Deuteronomio 5-7',
  'Deuteronomio 8-11',
  'Deuteronomio 12-14',
  'Deuteronomio 15-18',
  'Deuteronomio 19-22',
  'Deuteronomio 23-25',
  'Deuteronomio 26-28',
  'Deuteronomio 29-31',
  'Deuteronomio 32',
  'Deuteronomio 33; Salmos 90; Deuteronomio 34; Josué 1-2',
  'Josué 3-6',
  'Josué 7-9',
  'Josué 10-12',
  'Josué 13-15',
  'Josué 16-18',
  'Josué 19-21',
  'Josué 22-24',
  'Jueces 1-2',
  // Abril (días 91–120)
  'Jueces 3-5',
  'Jueces 6-8',
  'Jueces 9',
  'Jueces 10-13',
  'Jueces 14-18',
  'Jueces 19-20',
  'Jueces 21; Rut 1-2',
  'Rut 3-4; 1 Samuel 1-2',
  '1 Samuel 3-6',
  '1 Samuel 7-9',
  '1 Samuel 10-13',
  '1 Samuel 14-15',
  '1 Samuel 16-17',
  '1 Samuel 18-19; Salmos 59; 1 Samuel 20',
  '1 Samuel 21; Salmos 56 y 34; 1 Samuel 22',
  'Salmos 52; 1 Samuel 23; Salmos 54 y 63; 1 Samuel 24',
  'Salmos 57 y 142; 1 Samuel 25-26',
  '1 Samuel 27-30',
  '1 Samuel 31; 1 Crónicas 1',
  '1 Crónicas 2-4',
  '1 Crónicas 5-6',
  '1 Crónicas 7',
  '1 Crónicas 8-9',
  '1 Crónicas 10; 2 Samuel 1-3',
  '2 Samuel 4-5; 1 Crónicas 11',
  '1 Crónicas 12; 1 Crónicas 14; 2 Samuel 6',
  '1 Crónicas 13; 1 Crónicas 15-16',
  '2 Samuel 7; 1 Crónicas 17; 2 Samuel 8',
  '1 Crónicas 18; Salmos 60; 2 Samuel 9-10; 1 Crónicas 19',
  '2 Samuel 11-12; 1 Crónicas 20; Salmos 51',
  // Mayo (días 121–151)
  '2 Samuel 13-15',
  'Salmos 3; 2 Samuel 16-17',
  '2 Samuel 18-19',
  '2 Samuel 20-22',
  'Salmos 18; 2 Samuel 23',
  '2 Samuel 24; 1 Crónicas 21-22',
  'Salmos 30; 1 Crónicas 23-25',
  '1 Crónicas 26-27',
  '1 Crónicas 28; Salmos 4-9',
  'Salmos 11-17; Salmos 19-20',
  'Salmos 21-25',
  'Salmos 26-29; Salmos 31-32; Salmos 35',
  'Salmos 36-37',
  'Salmos 38-41; Salmos 53 y 55',
  'Salmos 58; Salmos 61-62; Salmos 64-65; Salmos 68',
  'Salmos 69-70; Salmos 86, 101 y 103',
  'Salmos 108-110; Salmos 122, 124, 131, 133 y 138',
  'Salmos 139-141; Salmos 143-145',
  '1 Reyes 1',
  '1 Crónicas 29; 1 Reyes 2-3',
  '2 Crónicas 1; Salmos 72; 1 Reyes 4',
  'Proverbios 1-3',
  'Proverbios 4-6',
  'Proverbios 7-10',
  'Proverbios 11-12',
  'Proverbios 13-15',
  'Proverbios 16-18',
  'Proverbios 19-21',
  'Proverbios 22-24',
  'Proverbios 25-27',
  'Proverbios 28-30',
  // Junio (días 152–181)
  'Proverbios 31; 1 Reyes 5-6',
  '1 Reyes 7',
  '2 Crónicas 2-4; 1 Reyes 8',
  '2 Crónicas 5-6',
  '2 Crónicas 7; Salmos 127, 1, 2, 10 y 33',
  'Salmos 42-48',
  'Salmos 49-50; Salmos 66-67 y 71',
  'Salmos 73, 75-77',
  'Salmos 78',
  'Salmos 80-85; Salmos 87-88',
  'Salmos 89, 91-92',
  'Salmos 93-99',
  'Salmos 100, 102 y 104',
  'Salmos 105-106',
  'Salmos 107; Salmos 111-115',
  'Salmos 116-119',
  'Salmos 120',
  'Salmos 121, 123 y 125',
  'Salmos 128-130; Salmos 132, 134-136',
  'Salmos 146-150; 1 Reyes 9',
  '2 Crónicas 8; Cantares 1-4',
  'Cantares 5-8; 1 Reyes 10',
  '2 Crónicas 9; 1 Reyes 11',
  'Eclesiastés 1-5',
  'Eclesiastés 6-9',
  'Eclesiastés 10-12; 1 Reyes 12',
  '2 Crónicas 10-11; 1 Reyes 13-14',
  '2 Crónicas 12; 1 Reyes 15; 2 Crónicas 13',
  '2 Crónicas 14-16; 1 Reyes 16',
  '1 Reyes 17-18',
  // Julio (días 182–212)
  '1 Reyes 19-21',
  '1 Reyes 22; 2 Crónicas 17-18',
  '2 Crónicas 19-20; 2 Reyes 1-2',
  '2 Reyes 3-4',
  '2 Reyes 5-7',
  '2 Reyes 8; 2 Crónicas 21; Abdías 1; 2 Reyes 9',
  '2 Reyes 10-11; 2 Crónicas 22',
  '2 Crónicas 23; 2 Reyes 12; 2 Crónicas 24; Joel 1',
  'Joel 2-3; 2 Reyes 13',
  '2 Reyes 14; 2 Crónicas 25; Jonás 1-3',
  'Jonás 4; 2 Reyes 15; 2 Crónicas 26',
  '2 Crónicas 27; Amós 1-5',
  'Amós 6-9; Oseas 1-2',
  'Oseas 3-8',
  'Oseas 9-13',
  'Oseas 14; 2 Reyes 16; 2 Crónicas 28; Isaías 1',
  'Isaías 2-5',
  'Isaías 6-9',
  'Isaías 10-14',
  'Isaías 15-19',
  'Isaías 20-24',
  'Isaías 25-28',
  'Isaías 29-32',
  'Isaías 33-35; Miqueas 1-3',
  'Miqueas 4-7; 2 Reyes 17',
  '2 Reyes 18; 2 Crónicas 29',
  '2 Crónicas 30-31; 2 Reyes 19',
  '2 Crónicas 32; 2 Reyes 20; Isaías 36',
  'Isaías 37-40',
  'Isaías 41-43',
  'Isaías 44-47',
  // Agosto (días 213–243)
  'Isaías 48-51',
  'Isaías 52-57',
  'Isaías 58-62',
  'Isaías 63-66',
  '2 Reyes 21; 2 Crónicas 33; Nahúm 1-3',
  '2 Reyes 22; 2 Crónicas 34; Sofonías 1',
  'Sofonías 2-3; 2 Reyes 23; 2 Crónicas 35',
  'Habacuc 1-3; Jeremías 1',
  'Jeremías 2-4',
  'Jeremías 5-7',
  'Jeremías 8-10',
  'Jeremías 11-14',
  'Jeremías 15-17',
  'Jeremías 18-22',
  'Jeremías 23-25',
  'Jeremías 26-29',
  'Jeremías 30-31',
  'Jeremías 32-34',
  'Jeremías 35-37',
  'Jeremías 38-42',
  'Jeremías 43-46',
  'Jeremías 47-49',
  'Jeremías 50-51',
  'Jeremías 52; 2 Reyes 24',
  '2 Reyes 25; 2 Crónicas 36; Lamentaciones 1',
  'Lamentaciones 2-3',
  'Lamentaciones 4-5; Salmos 74, 79 y 137',
  'Ezequiel 1-4',
  'Ezequiel 5-9',
  'Ezequiel 10-13',
  'Ezequiel 14-16',
  // Septiembre (días 244–273)
  'Ezequiel 17-18',
  'Ezequiel 19-21',
  'Ezequiel 22-23',
  'Ezequiel 24-27',
  'Ezequiel 28-30',
  'Ezequiel 31-33',
  'Ezequiel 34-36',
  'Ezequiel 37-39',
  'Ezequiel 40-42',
  'Ezequiel 43-45',
  'Ezequiel 46-48',
  'Daniel 1-2',
  'Daniel 3-5',
  'Daniel 6-8',
  'Daniel 9-11',
  'Daniel 12; Esdras 1-2',
  'Esdras 3-4; Hageo 1-2',
  'Zacarías 1-6',
  'Zacarías 7-12',
  'Zacarías 13-14; Esdras 5-6',
  'Salmos 126; Ester 1-5',
  'Ester 6-9',
  'Ester 10; Esdras 7-10',
  'Nehemías 1-3',
  'Nehemías 4-7',
  'Nehemías 8-9',
  'Nehemías 10',
  'Nehemías 11-12',
  'Nehemías 13; Malaquías 1-4; Mateo 1',
  'Mateo 2-5',
  // Octubre (días 274–304)
  'Mateo 6-7',
  'Mateo 8-9',
  'Mateo 10-12',
  'Mateo 13',
  'Mateo 14-15',
  'Mateo 16-18',
  'Mateo 19-21',
  'Mateo 22',
  'Mateo 23-24',
  'Mateo 25-26',
  'Mateo 27',
  'Mateo 28; Marcos 1',
  'Marcos 2-4',
  'Marcos 5-6',
  'Marcos 7-8',
  'Marcos 9-10',
  'Marcos 11-12',
  'Marcos 13-14',
  'Marcos 15',
  'Marcos 16; Lucas 1',
  'Lucas 2',
  'Lucas 3-5',
  'Lucas 6',
  'Lucas 7-8',
  'Lucas 9',
  'Lucas 10-11',
  'Lucas 12-13',
  'Lucas 14-16',
  'Lucas 17-18',
  'Lucas 19-20',
  'Lucas 21-22',
  // Noviembre (días 305–334)
  'Lucas 23',
  'Lucas 24',
  'Juan 1-3',
  'Juan 4-5',
  'Juan 6',
  'Juan 7-8',
  'Juan 9',
  'Juan 10-11',
  'Juan 12-13',
  'Juan 14-16',
  'Juan 17-18',
  'Juan 19-21',
  'Hechos 1-2',
  'Hechos 3-5',
  'Hechos 6-7',
  'Hechos 8-9',
  'Hechos 10-11',
  'Hechos 12-13',
  'Hechos 14; Santiago 1-3',
  'Santiago 4-5; Gálatas 1-2',
  'Gálatas 3-5',
  'Gálatas 6; Hechos 15-16',
  'Hechos 17; 1 Tesalonicenses 1-3',
  '1 Tesalonicenses 4-5; 2 Tesalonicenses 1-3',
  'Hechos 18-19',
  '1 Corintios 1-4',
  '1 Corintios 5-7',
  '1 Corintios 8-11',
  '1 Corintios 12-14',
  '1 Corintios 15',
  // Diciembre (días 335–365)
  '1 Corintios 16; Hechos 20; 2 Corintios 1-2',
  '2 Corintios 3-7',
  '2 Corintios 8-11',
  '2 Corintios 12-13; Romanos 1',
  'Romanos 2-5',
  'Romanos 6-8',
  'Romanos 9-11',
  'Romanos 12-15',
  'Romanos 16; Hechos 21',
  'Hechos 22-24',
  'Hechos 25-27',
  'Hechos 28; Efesios 1',
  'Efesios 2-5',
  'Efesios 6; Filipenses 1-2',
  'Filipenses 3-4; Colosenses 1',
  'Colosenses 2-4; Filemón 1',
  '1 Timoteo 1-5',
  '1 Timoteo 6; Tito 1-3',
  '2 Timoteo 1-4',
  '1 Pedro 1-4',
  '1 Pedro 5; 2 Pedro 1-3; Judas 1',
  'Hebreos 1-4',
  'Hebreos 5-9',
  'Hebreos 10-11',
  'Hebreos 12-13; 1 Juan 1-2',
  '1 Juan 3-5',
  '2 Juan 1; 3 Juan 1; Apocalipsis 1-2',
  'Apocalipsis 3-8',
  'Apocalipsis 9-13',
  'Apocalipsis 14-18',
  'Apocalipsis 19-22',
]
