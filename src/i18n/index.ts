import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import es from './locales/es.json'
import en from './locales/en.json'
import fr from './locales/fr.json'
import pt from './locales/pt.json'
import ht from './locales/ht.json'

export const SUPPORTED_LANGS = ['es', 'en', 'fr', 'pt', 'ht'] as const
export type SupportedLang = (typeof SUPPORTED_LANGS)[number]

export const LANG_STORAGE_KEY = 'hakham_lang_v1'

export function storedLanguage(): SupportedLang {
  try {
    const raw = localStorage.getItem(LANG_STORAGE_KEY)
    if (raw && (SUPPORTED_LANGS as readonly string[]).includes(raw)) {
      return raw as SupportedLang
    }
  } catch {
    // Sin almacenamiento: español por defecto.
  }
  return 'es'
}

export function setStoredLanguage(lang: string): void {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang)
  } catch {
    // Sin almacenamiento: el idioma dura solo en memoria.
  }
}

function syncDocumentLang(lang: string): void {
  try {
    document.documentElement.lang = lang
  } catch {
    // Entorno sin document (tests): nada que sincronizar.
  }
}

const initialLang = storedLanguage()
syncDocumentLang(initialLang)

// Inicialización ESTRICTAMENTE síncrona con el idioma guardado (o 'es').
// Sin detection del navegador: i18next es asíncrono por defecto y en el
// primer render podía resolver el idioma del sistema (p. ej. 'en') y
// persistirlo, pisando el español guardado. Con initImmediate:false el
// lng elegido se aplica antes del primer render de React.
void i18n.use(initReactI18next).init({
  resources: {
    es: { translation: es },
    en: { translation: en },
    fr: { translation: fr },
    pt: { translation: pt },
    ht: { translation: ht },
  },
  lng: initialLang,
  fallbackLng: 'es',
  supportedLngs: [...SUPPORTED_LANGS],
  nonExplicitSupportedLngs: true,
  load: 'currentOnly',
  initAsync: false,
  interpolation: { escapeValue: false },
  returnNull: false,
})

i18n.on('languageChanged', (lng) => {
  syncDocumentLang(lng)
  setStoredLanguage(lng)
  // Activa (o descarga) la Biblia preferida de este idioma en segundo plano.
  void import('../services/biblePreload')
    .then((m) => m.ensureBibleForLang(lng as SupportedLang))
    .catch(() => undefined)
})

export default i18n
