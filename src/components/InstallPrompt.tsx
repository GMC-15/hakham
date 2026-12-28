import { useState } from 'react'
import { Compass, Share, X } from 'lucide-react'
import { detectInstallVariant, type InstallVariant } from '../lib/installPrompt'

const DISMISSED_KEY = 'hakham-ios-install-dismissed'

function isStandalone(): boolean {
  if (window.matchMedia('(display-mode: standalone)').matches) return true
  return (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/**
 * Aviso de instalación en iOS según el contexto:
 * - Safari: pasos directos (Compartir → Añadir a pantalla de inicio).
 * - Webview dentro de otra app: guiar a abrir en Safari primero.
 * - Chrome/Firefox/Edge en iOS: guiar a Safari (solo él puede instalar).
 * El descarte dura solo la sesión (sessionStorage): al volver, el aviso reaparece
 * hasta que la app esté instalada (standalone).
 */
export function InstallPrompt() {
  const [variant] = useState<InstallVariant | null>(() =>
    isStandalone()
      ? null
      : detectInstallVariant(navigator.userAgent, navigator.platform, navigator.maxTouchPoints),
  )
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISSED_KEY) === '1'
    } catch {
      return false
    }
  })

  if (!variant || dismissed) return null

  const dismiss = () => {
    setDismissed(true)
    try {
      sessionStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      // Sin almacenamiento: solo lo ocultamos en esta sesión (en memoria).
    }
  }

  const isSafariVariant = variant === 'safari'

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
      style={{ bottom: 'calc(4.5rem + env(safe-area-inset-bottom))' }}
      role="note"
    >
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-stone-700 bg-[#1A1513]/95 p-3 pr-2 text-stone-100 shadow-xl backdrop-blur">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-stone-900">
          {isSafariVariant ? <Share className="h-5 w-5" /> : <Compass className="h-5 w-5" />}
        </span>
        {isSafariVariant ? (
          <p className="min-w-0 flex-1 text-[13px] leading-snug">
            <span className="block text-sm font-semibold">Instala Hakham</span>
            Toca <strong className="text-amber-100">Compartir</strong>
            {' → '}
            <strong className="text-amber-100">Añadir a pantalla de inicio</strong>
          </p>
        ) : variant === 'in-app' ? (
          <p className="min-w-0 flex-1 text-[13px] leading-snug">
            <span className="block text-sm font-semibold">Ábrelo en Safari para instalarlo</span>
            Estás dentro de otra app y desde ahí no se puede añadir al inicio. Toca el menú{' '}
            <strong className="text-amber-100">(•••) → Abrir en Safari</strong> (o copia el
            enlace y ábrelo en Safari) y luego <strong className="text-amber-100">Compartir →
            Añadir a pantalla de inicio</strong>.
          </p>
        ) : (
          <p className="min-w-0 flex-1 text-[13px] leading-snug">
            <span className="block text-sm font-semibold">En iPhone se instala desde Safari</span>
            Abre <strong className="text-amber-100">hakham.vercel.app</strong> en Safari y toca{' '}
            <strong className="text-amber-100">Compartir → Añadir a pantalla de inicio</strong>.
          </p>
        )}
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
