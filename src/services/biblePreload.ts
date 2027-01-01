import { hakhamDB, updateSettings } from '../db/hakhamDB'
import {
  fetchCatalog,
  downloadCatalogEntry,
  type CatalogEntry,
} from './bibleCatalog'
import type { SupportedLang } from '../i18n'

export const BIBLE_BY_LANG_KEY = 'hakham_bible_by_lang_v1'

/**
 * Biblia predeterminada abierta/dominio público por idioma, verificada en
 * el catálogo real (bible.helloao.org). `es` usa las versiones incluidas.
 * `ht` SÍ existe en el catálogo: `hat_pds` (Bib La, sin atribución
 * requerida) — no se inventa ningún ID.
 */
export const DEFAULT_BIBLE_BY_LANG: Record<SupportedLang, string> = {
  es: 'RVR1960',
  en: 'BSB',
  fr: 'fra_lsg',
  pt: 'por_bsl',
  ht: 'hat_pds',
}

const inFlight = new Set<string>()
let preloadStarted = false

function normalizeShort(shortName: string): string {
  return shortName.trim().toLowerCase()
}

export function loadBibleByLang(): Partial<Record<SupportedLang, string>> {
  try {
    const raw = localStorage.getItem(BIBLE_BY_LANG_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const out: Partial<Record<SupportedLang, string>> = {}
    for (const lang of ['es', 'en', 'fr', 'pt', 'ht'] as SupportedLang[]) {
      const v = parsed[lang]
      if (typeof v === 'string' && v.trim()) out[lang] = v.trim()
    }
    return out
  } catch {
    return {}
  }
}

export function saveBibleByLang(map: Partial<Record<SupportedLang, string>>): void {
  try {
    localStorage.setItem(BIBLE_BY_LANG_KEY, JSON.stringify(map))
  } catch {
    // Sin almacenamiento: la preferencia dura solo en memoria.
  }
}

/** Recuerda la Biblia elegida por el usuario para ese idioma. */
export function rememberBibleForLang(lang: SupportedLang, versionId: string): void {
  const map = loadBibleByLang()
  if (map[lang] === versionId) return
  map[lang] = versionId
  saveBibleByLang(map)
}

/** Biblia preferida (usuario) o predeterminada del idioma. */
export function preferredBibleId(lang: SupportedLang): string {
  return loadBibleByLang()[lang] ?? DEFAULT_BIBLE_BY_LANG[lang]
}

export async function findInstalledByVersionId(versionId: string) {
  return hakhamDB.bibleTexts.where('versionId').equals(versionId).first()
}

export async function isBibleInstalled(versionId: string): Promise<boolean> {
  const found = await findInstalledByVersionId(versionId).catch(() => undefined)
  return found !== undefined
}

/**
 * Descarga (si falta) y activa la Biblia preferida del idioma, sin pisar
 * una elección manual posterior. Devuelve el textId activado o null.
 */
export async function ensureBibleForLang(
  lang: SupportedLang,
  opts: { activate?: boolean } = {},
): Promise<number | null> {
  const versionId = preferredBibleId(lang)
  const existing = await findInstalledByVersionId(versionId).catch(() => undefined)
  if (existing?.id !== undefined) {
    if (opts.activate !== false) {
      await updateSettings({ activeBibleTextId: existing.id, activeBibleBookId: null })
      rememberBibleForLang(lang, versionId)
    }
    return existing.id
  }
  if (inFlight.has(versionId)) return null
  inFlight.add(versionId)
  try {
    const catalog = await fetchCatalog()
    const entry: CatalogEntry | undefined = catalog.entries.find(
      (e) =>
        e.id === versionId ||
        normalizeShort(e.shortName) === normalizeShort(versionId),
    )
    if (!entry) return null
    const result = await downloadCatalogEntry(entry)
    // Solo activar si el usuario no cambió de idioma/versión mientras tanto.
    if (opts.activate !== false && preferredBibleId(lang) === versionId) {
      await updateSettings({ activeBibleTextId: result.textId, activeBibleBookId: null })
      rememberBibleForLang(lang, versionId)
    }
    return result.textId
  } catch {
    return null
  } finally {
    inFlight.delete(versionId)
  }
}

/**
 * Precarga en segundo plano: primero la Biblia del idioma activo y, cuando
 * haya conexión y no pidan ahorrar datos, las predeterminadas de los demás
 * idiomas de uno en uno. Nunca toca la UI ni bloquea el arranque; un fallo
 * simplemente se reintentará en otra sesión. Sin precaché de SW involucrado.
 */
export function startBiblePreload(activeLang: SupportedLang): void {
  if (preloadStarted) return
  preloadStarted = true
  const run = async () => {
    // 1) Idioma activo primero (sin activar si ya hay una Biblia elegida).
    await ensureBibleForLang(activeLang, { activate: false }).catch(() => null)
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (conn?.saveData === true) return
    if (!navigator.onLine) return
    const order: SupportedLang[] = (['es', 'en', 'fr', 'pt', 'ht'] as SupportedLang[]).filter(
      (l) => l !== activeLang,
    )
    for (const lang of order) {
      if (!navigator.onLine) return
      await ensureBibleForLang(lang, { activate: false }).catch(() => null)
    }
  }
  const kick = () => {
    void run()
  }
  const ric = (window as Window & { requestIdleCallback?: unknown }).requestIdleCallback as
    | ((cb: () => void, opts?: { timeout: number }) => void)
    | undefined
  if (typeof ric === 'function') {
    ric(kick, { timeout: 4000 })
  } else {
    window.setTimeout(kick, 2500)
  }
  window.addEventListener('online', kick, { once: true })
}
