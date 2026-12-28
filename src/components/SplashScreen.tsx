import { useEffect, useRef, useState } from 'react'

interface SplashScreenProps {
  /** true cuando Dexie/app ya están listos (App listo). */
  ready: boolean
  /** Se llama al terminar la transición de salida: el padre retira el splash del DOM. */
  onExited: () => void
}

/**
 * Pantalla de inicio animada con el arte oficial (public/splash.jpg).
 * Fondo muestreado exacto del arte (#10100F) para que no se vea ningún borde.
 * Coreografía GPU (transform/opacity): entrada serena ~0,65 s, respiro con un
 * destello diagonal sutil y salida elegante hasta ~1,4 s. Respeta
 * prefers-reduced-motion (~300 ms estático) y se puede omitir tocando.
 * Permanece hasta que la app esté lista, con tope de seguridad de 4,5 s.
 */
export function SplashScreen({ ready, onExited }: SplashScreenProps) {
  const [leaving, setLeaving] = useState(false)
  const [reduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const startRef = useRef(0)

  useEffect(() => {
    startRef.current = Date.now()
    const safety = setTimeout(() => setLeaving(true), 4500)
    return () => clearTimeout(safety)
  }, [])

  // Sale cuando la app está lista Y ya transcurrió la pausa mínima
  // (la salida de ~0,45 s completa el total de ~1,4 s de la coreografía).
  useEffect(() => {
    if (!ready || leaving) return
    const minDuration = reduced ? 300 : 950
    const elapsed = Date.now() - startRef.current
    const wait = Math.max(0, minDuration - elapsed)
    const timer = setTimeout(() => setLeaving(true), wait)
    return () => clearTimeout(timer)
  }, [ready, leaving, reduced])

  // Tras la transición de salida, se retira del DOM.
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(onExited, reduced ? 300 : 480)
    return () => clearTimeout(timer)
  }, [leaving, reduced, onExited])

  return (
    <div
      role="presentation"
      onClick={() => {
        if (!leaving) setLeaving(true)
      }}
      className={`fixed inset-0 z-[100] overflow-hidden ${
        leaving ? 'splash-exit pointer-events-none' : ''
      }`}
      style={{ backgroundColor: '#10100F' }}
    >
      <img
        src="/splash.jpg"
        alt="Hakham — Sabiduría Diaria"
        draggable={false}
        className="splash-enter absolute inset-0 h-full w-full object-cover"
      />
      {!reduced && (
        <div
          aria-hidden
          className="splash-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent"
        />
      )}
    </div>
  )
}
