import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Check, Globe } from 'lucide-react'
import i18n, { SUPPORTED_LANGS, type SupportedLang } from '../i18n'
import { useEscapeKey } from '../lib/modalHooks'

const LANG_OPTIONS: Array<{ code: SupportedLang; label: string; short: string }> = [
  { code: 'es', label: 'Español', short: 'ES' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'fr', label: 'Français', short: 'FR' },
  { code: 'pt', label: 'Português', short: 'PT' },
  { code: 'ht', label: 'Kreyòl Ayisyen', short: 'HT' },
]

/** Selector discreto de idioma en la esquina superior del header (portal). */
export function LanguageSwitcher() {
  const { t, i18n: i18nInstance } = useTranslation()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const active = (i18nInstance.resolvedLanguage ?? 'es') as SupportedLang
  const activeShort = LANG_OPTIONS.find((o) => o.code === active)?.short ?? 'ES'

  useEscapeKey(open, () => setOpen(false))

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (buttonRef.current?.contains(target)) return
      if (document.getElementById('hakham-lang-menu')?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const choose = (code: SupportedLang) => {
    void i18n.changeLanguage(code)
    setOpen(false)
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('header.languageAria')}
        aria-expanded={open}
        className="flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full px-2 text-stone-200 active:bg-stone-800"
      >
        <Globe className="h-5 w-5" />
        <span className="text-[11px] font-bold tracking-wide">{activeShort}</span>
      </button>
      {open &&
        createPortal(
          <div
            id="hakham-lang-menu"
            role="menu"
            aria-label={t('header.languageAria')}
            className="fixed top-[calc(env(safe-area-inset-top,0px)+4.25rem)] right-4 z-[90] w-52 max-w-[calc(100vw-2rem)] rounded-2xl bg-white p-1.5 text-stone-900 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 6px)' }}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            {LANG_OPTIONS.map((option) => {
              const isActive = option.code === active
              return (
                <button
                  key={option.code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  onClick={() => choose(option.code)}
                  className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-medium active:bg-stone-100 ${
                    isActive ? 'bg-[#F6F1E7] font-bold text-stone-900' : 'text-stone-700'
                  }`}
                >
                  <span className="w-8 shrink-0 text-xs font-bold text-[#C59827]">
                    {option.short}
                  </span>
                  <span className="flex-1">{option.label}</span>
                  {isActive && <Check className="h-4 w-4 shrink-0 text-[#E99313]" />}
                </button>
              )
            })}
          </div>,
          document.body,
        )}
    </>
  )
}

export { SUPPORTED_LANGS }
