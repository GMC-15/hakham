import type { BiblePlanDay } from '../db/hakhamDB'
import { CANONICAL_BOOKS } from './passageParser.ts'
import { PLAN_2027_RAW, PLAN_2027_TITLE } from '../data/chronologicalPlan.ts'

/**
 * Planes de lectura generados localmente con los esquemas clásicos de
 * BiblePlan.org (cronológico, M'Cheyne, NT/AT en un año, salmos/proverbios en
 * un mes…): se distribuyen los capítulos de cada bloque en partes iguales por
 * día. Son generadores propios inspirados en esos esquemas, no tablas copiadas.
 */

/** Capítulos por libro en orden canónico (1–66). Total: 1.189. */
export const CHAPTER_COUNTS: number[] = [
  50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42,
  150, 31, 12, 8, 66, 52, 5, 48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4,
  28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5,
  3, 5, 1, 1, 1, 22,
]

export const TOTAL_BIBLE_CHAPTERS = CHAPTER_COUNTS.reduce((a, b) => a + b, 0)

function bookName(bookId: number): string {
  return CANONICAL_BOOKS.find((b) => b.bookId === bookId)?.name ?? `Libro ${bookId}`
}

interface ChapterRef {
  bookId: number
  chapter: number
}

function chapterSeq(segments: Array<[number, number, number]>): ChapterRef[] {
  const seq: ChapterRef[] = []
  for (const [bookId, from, to] of segments) {
    for (let ch = from; ch <= to; ch++) seq.push({ bookId, chapter: ch })
  }
  return seq
}

function bookRange(bookId: number): [number, number, number] {
  return [bookId, 1, CHAPTER_COUNTS[bookId - 1]]
}

function booksSeq(bookIds: number[]): ChapterRef[] {
  return chapterSeq(bookIds.map((id) => bookRange(id)))
}

const ALL_BOOKS = Array.from({ length: 66 }, (_, i) => i + 1)
const OT_BOOKS = ALL_BOOKS.slice(0, 39)
const NT_BOOKS = ALL_BOOKS.slice(39)
const GOSPEL_BOOKS = [40, 41, 42, 43]

/** Agrupa capítulos consecutivos del mismo libro en una cita: "Génesis 1–3" o "Job 1". */
function groupPassages(slice: ChapterRef[]): string[] {
  const passages: string[] = []
  let current: ChapterRef[] = []
  const flush = () => {
    if (current.length === 0) return
    const first = current[0]
    const last = current[current.length - 1]
    passages.push(
      first.chapter === last.chapter
        ? `${bookName(first.bookId)} ${first.chapter}`
        : `${bookName(first.bookId)} ${first.chapter}–${last.chapter}`,
    )
    current = []
  }
  for (const ref of slice) {
    if (
      current.length > 0 &&
      (ref.bookId !== current[current.length - 1].bookId ||
        ref.chapter !== current[current.length - 1].chapter + 1)
    ) {
      flush()
    }
    current.push(ref)
  }
  flush()
  return passages
}

/** Reparte una secuencia de capítulos en `days` días (por rangos acumulados redondeados). */
function distribute(seq: ChapterRef[], days: number): BiblePlanDay[] {
  const result: BiblePlanDay[] = []
  for (let d = 0; d < days; d++) {
    const start = Math.round((seq.length * d) / days)
    const end = Math.round((seq.length * (d + 1)) / days)
    result.push({
      id: d + 1,
      dateLabel: `Día ${d + 1}`,
      passages: groupPassages(seq.slice(start, end)),
      completed: false,
      notes: '',
    })
  }
  return result
}

/** Plan de varias corrientes (p. ej. M'Cheyne): cada corriente se reparte en los mismos días. */
function distributeStreams(
  streams: ChapterRef[][],
  days: number,
): BiblePlanDay[] {
  const result: BiblePlanDay[] = []
  for (let d = 0; d < days; d++) {
    const passages: string[] = []
    for (const seq of streams) {
      const start = Math.round((seq.length * d) / days)
      const end = Math.round((seq.length * (d + 1)) / days)
      passages.push(...groupPassages(seq.slice(start, end)))
    }
    result.push({
      id: d + 1,
      dateLabel: `Día ${d + 1}`,
      passages,
      completed: false,
      notes: '',
    })
  }
  return result
}

/** Orden cronológico aproximado por bloques de libros (Job tras Génesis 11, epístolas en orden histórico). */
function chronologicalSeq(): ChapterRef[] {
  const segments: Array<[number, number, number]> = [
    [1, 1, 11],
    [18, 1, 42],
    [1, 12, 50],
    ...([2, 3, 4, 5, 6, 7, 8, 9, 10, 19, 13, 14, 20, 22, 21, 11, 12, 15, 16, 17] as number[]).map(
      (id) => bookRange(id),
    ),
    ...([23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39] as number[]).map(
      (id) => bookRange(id),
    ),
    ...([40, 41, 42, 43, 44, 59, 48, 52, 53, 46, 47, 45, 51, 49, 57, 50, 54, 55, 56, 58, 60, 61, 62, 63, 64, 65, 66] as number[]).map(
      (id) => bookRange(id),
    ),
  ]
  return chapterSeq(segments)
}

export interface ReadingPlanDef {
  id: string
  name: string
  description: string
  durationDays: number
  categoryLabel: string
  /** Esquema de referencia en BiblePlan.org (inspiración/origen del esquema). */
  sourceNote: string
  generate: () => BiblePlanDay[]
}

const MONTH_ABBR = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export const READING_PLANS: ReadingPlanDef[] = [
  {
    id: 'ano-cronologico-2027',
    name: PLAN_2027_TITLE,
    description:
      'Plan propio de Hakham: lectura diaria de Génesis a Apocalipsis siguiendo el desarrollo de la historia bíblica, del 1 de enero al 31 de diciembre de 2027 (365 días · 66 libros · 1.189 capítulos).',
    durationDays: 365,
    categoryLabel: 'Anual · 2027 · ~3,3 cap./día',
    sourceNote: 'Plan Hakham · Año Bíblico Cronológico 2027 (1 ene – 31 dic 2027)',
    generate: () =>
      PLAN_2027_RAW.map((raw, i) => {
        const date = new Date(2027, 0, i + 1)
        return {
          id: i + 1,
          dateLabel: `Día ${i + 1} · ${date.getDate()} ${MONTH_ABBR[date.getMonth()]}`,
          passages: raw.split(';').map((s) => s.trim()).filter(Boolean),
          completed: false,
          notes: '',
        }
      }),
  },
  {
    id: 'cronologico-365',
    name: 'Cronológico en un Año',
    description:
      'Toda la Biblia en orden cronológico: Génesis y Job primero, luego la historia de Israel, los Salmos en su momento y los Evangelios armonizados por el orden de los libros.',
    durationDays: 365,
    categoryLabel: 'Anual · ~3,3 cap./día',
    sourceNote: 'Esquema de referencia: BiblePlan.org — Chronological Bible in a Year',
    generate: () => distribute(chronologicalSeq(), 365),
  },
  {
    id: 'biblia-en-un-anio',
    name: 'La Biblia en un Año',
    description:
      'La Biblia completa en orden canónico (Génesis a Apocalipsis), en porciones diarias equilibradas de 3 a 4 capítulos.',
    durationDays: 365,
    categoryLabel: 'Anual · ~3,3 cap./día',
    sourceNote: 'Esquema de referencia: BiblePlan.org — Bible in a Year',
    generate: () => distribute(booksSeq(ALL_BOOKS), 365),
  },
  {
    id: 'mcheyne',
    name: "Plan M'Cheyne",
    description:
      'El clásico plan de Robert Murray M’Cheyne: Antiguo Testamento una vez, Salmos y Nuevo Testamento dos veces, más Proverbios una vez, en cuatro lecturas diarias cortas.',
    durationDays: 364,
    categoryLabel: 'Anual · ~4,4 cap./día',
    sourceNote: 'Esquema de referencia: BiblePlan.org — M’Cheyne Plan',
    generate: () =>
      distributeStreams(
        [
          booksSeq(OT_BOOKS),
          [...booksSeq([19]), ...booksSeq([19])],
          [...booksSeq(NT_BOOKS), ...booksSeq(NT_BOOKS)],
          booksSeq([20]),
        ],
        364,
      ),
  },
  {
    id: 'dos-capitulos',
    name: '2 Capítulos por Día',
    description:
      'Nuevo Testamento y Proverbios dos veces, y los Salmos una vez, a un ritmo de dos capítulos diarios: ideal para empezar con constancia.',
    durationDays: 365,
    categoryLabel: 'Anual · 2 cap./día',
    sourceNote: 'Esquema de referencia: BiblePlan.org — 2 Chapters per Day',
    generate: () =>
      distributeStreams(
        [
          [...booksSeq(NT_BOOKS), ...booksSeq(NT_BOOKS)],
          [...booksSeq([20]), ...booksSeq([20])],
          booksSeq([19]),
        ],
        365,
      ),
  },
  {
    id: 'at-un-anio',
    name: 'Antiguo Testamento en un Año',
    description:
      'Solo el Antiguo Testamento en 365 días, de Génesis a Malaquías, con porciones diarias de 2 a 3 capítulos.',
    durationDays: 365,
    categoryLabel: 'Anual · ~2,5 cap./día',
    sourceNote: 'Esquema de referencia: BiblePlan.org — Old Testament in a Year',
    generate: () => distribute(booksSeq(OT_BOOKS), 365),
  },
  {
    id: 'nt-un-anio',
    name: 'Nuevo Testamento en un Año',
    description:
      'Un capítulo por día por el Nuevo Testamento: Evangelios, Hechos, epístolas y Apocalipsis en 260 días — o a ritmo semanal, en poco más de medio año.',
    durationDays: 260,
    categoryLabel: '260 días · 1 cap./día',
    sourceNote: 'Esquema de referencia: BiblePlan.org — New Testament in a Year',
    generate: () => distribute(booksSeq(NT_BOOKS), 260),
  },
  {
    id: 'evangelios-un-mes',
    name: 'Evangelios en un Mes',
    description:
      'Mateo, Marcos, Lucas y Juan en 30 días: unas 3 capítulos diarios para sumergirte en la vida de Jesús.',
    durationDays: 30,
    categoryLabel: 'Mensual · ~3 cap./día',
    sourceNote: 'Esquema de referencia: BiblePlan.org — Gospels in a Month',
    generate: () => distribute(booksSeq(GOSPEL_BOOKS), 30),
  },
  {
    id: 'salmos-un-mes',
    name: 'Salmos en un Mes',
    description:
      'Los 150 Salmos en 30 días, 5 salmos por día.',
    durationDays: 30,
    categoryLabel: 'Mensual · 5 salmos/día',
    sourceNote: 'Esquema de referencia: BiblePlan.org — Psalms in a Month',
    generate: () => distribute(booksSeq([19]), 30),
  },
  {
    id: 'proverbios-un-mes',
    name: 'Proverbios en un Mes',
    description:
      'Un capítulo de Proverbios cada día, en 31 días.',
    durationDays: 31,
    categoryLabel: 'Mensual · 1 cap./día',
    sourceNote: 'Esquema de referencia: BiblePlan.org — Proverbs in a Month',
    generate: () => distribute(booksSeq([20]), 31),
  },
  {
    id: 'un-salmo-al-dia',
    name: 'Un Salmo al Día',
    description:
      'Un salmo diario para meditar y orar con la palabra, a ritmo tranquilo durante 150 días.',
    durationDays: 150,
    categoryLabel: '150 días · 1 salmo/día',
    sourceNote: 'Esquema de referencia: BiblePlan.org — Psalm a Day',
    generate: () => distribute(booksSeq([19]), 150),
  },
  {
    id: 'biblia-capitulo-dia',
    name: 'Biblia Completa · Un Capítulo al Día',
    description:
      'Toda la Biblia capítulo a capítulo, sin prisa: 1.189 días (poco más de tres años) leyendo en orden canónico.',
    durationDays: TOTAL_BIBLE_CHAPTERS,
    categoryLabel: 'Un capítulo al día · 1.189 días',
    sourceNote: 'Esquema de referencia: BiblePlan.org — Chapter per Day · Whole Bible',
    generate: () => distribute(booksSeq(ALL_BOOKS), TOTAL_BIBLE_CHAPTERS),
  },
]

export function getReadingPlan(id: string): ReadingPlanDef | undefined {
  return READING_PLANS.find((p) => p.id === id)
}

/**
 * Activa un plan del catálogo: reemplaza el plan actual (sin conservar el
 * progreso por día, porque los días ya no coinciden) y devuelve los días generados.
 * La importación se hace en una transacción en quien llama o aquí con Dexie lazy:
 * este módulo es puro (sin acceso a BD) para poder probarlo en Node.
 */
export function generatePlanDays(id: string): BiblePlanDay[] {
  const def = getReadingPlan(id)
  if (!def) throw new Error(`Plan desconocido: ${id}`)
  return def.generate()
}
