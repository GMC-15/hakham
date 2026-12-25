import { useState } from 'react'
import { Share, X } from 'lucide-react'

const DISMISSED_KEY = 'hakham-ios-install-dismissed'

function isIOS(): boolean {
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua)) return true
  // iPadOS 13+ se presenta como macOS, pero tiene pantalla táctil multitouch.
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
}

function isStandalone(): boolean {
  if (window.matchMedia('(display-mode: standalone)').matches) return true
  return (navigator as Navigator & { standalone?: boolean }).standalone === true
}

function isSafari(): boolean {
  const ua = navigator.userAgent
  return /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|Chrome\//.test(ua)
}

function shouldShowPrompt(): boolean {
  try {
    if (localStorage.getItem(DISMISSED_KEY) === '1') return false
  } catch {
    // localStorage no disponible: igualmente mostramos el aviso una vez.
  }
  return isIOS() && isSafari() && !isStandalone()
}

/**
 * Aviso discreto (solo iOS Safari sin instalar): 2 pasos para añadir
 * Hakham a la pantalla de inicio. Se puede descartar y no vuelve a aparecer.
 */
export function InstallPrompt() {
  const [visible, setVisible] = useState<boolean>(shouldShowPrompt)

  if (!visible) return null

  const dismiss = () => {
    setVisible(false)
    try {
      localStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      // Sin almacenamiento: solo lo ocultamos en esta sesión.
    }
  }

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4"
      style={{ bottom: 'calc(4.5rem + env(safe-area-inset-bottom))' }}
      role="note"
    >
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-stone-700 bg-[#1c1917]/95 p-3 pr-2 text-stone-100 shadow-xl backdrop-blur">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-stone-900">
          <Share className="h-5 w-5" />
        </span>
        <p className="min-w-0 flex-1 text-[13px] leading-snug">
          <span className="block text-sm font-semibold">Instala Hakham</span>
          Toca <strong className="text-amber-100">Compartir</strong>
          {' → '}
          <strong className="text-amber-100">Añadir a pantalla de inicio</strong>
        </p>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Descartar aviso de instalación"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-stone-400 active:bg-stone-800 active:text-stone-100"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
    </div>
  )
}
