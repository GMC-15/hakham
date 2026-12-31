import i18n from './index'

const INTL_LOCALES: Record<string, string> = {
  es: 'es-ES',
  en: 'en-US',
  fr: 'fr-FR',
  pt: 'pt-PT',
  // ht se formatea con mapeo propio abajo (Intl puede caer a inglés del sistema).
  ht: 'fr-FR',
}

export function activeLang(): string {
  return i18n.resolvedLanguage ?? i18n.language ?? 'es'
}

export function intlLocale(): string {
  return INTL_LOCALES[activeLang()] ?? 'es-ES'
}

const HT_WEEKDAYS = ['dimanch', 'lendi', 'madi', 'mèkredi', 'jedi', 'vandredi', 'samdi']
const HT_MONTHS = [
  'janvye', 'fevriye', 'mas', 'avril', 'me', 'jen',
  'jiyè', 'out', 'septanm', 'oktòb', 'novanm', 'desanm',
]

function formatHt(date: Date, withTime: boolean): string {
  const weekday = HT_WEEKDAYS[date.getDay()]
  const month = HT_MONTHS[date.getMonth()]
  const base = `${weekday} ${date.getDate()} ${month}`
  if (!withTime) return base
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${base}, ${hh}:${mm}`
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(intlLocale()).format(value)
}

/** Ej. "lunes, 28 de diciembre" / "monday, december 28" según idioma activo. */
export function formatHeaderDate(date: Date = new Date()): string {
  if (activeLang() === 'ht') return formatHt(date, false)
  return new Intl.DateTimeFormat(intlLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date)
}

/** Fecha y hora locales para reuniones y recordatorios. */
export function formatDateTime(date: Date): string {
  if (activeLang() === 'ht') return formatHt(date, true)
  return new Intl.DateTimeFormat(intlLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

/** Rango corto "1 ene – 14 ene" para retos. */
export function formatDayMonth(iso: string): string {
  const date = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(date.getTime())) return iso
  if (activeLang() === 'ht') {
    return `${date.getDate()} ${HT_MONTHS[date.getMonth()]}`
  }
  return new Intl.DateTimeFormat(intlLocale(), { day: 'numeric', month: 'short' }).format(date)
}

/** Fecha corta localizada (copias de seguridad, recordatorios). */
export function formatShortDate(date: Date): string {
  if (activeLang() === 'ht') return formatHt(date, false)
  return new Intl.DateTimeFormat(intlLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}
