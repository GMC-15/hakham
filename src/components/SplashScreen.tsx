import { useEffect, useRef, useState } from 'react'

interface SplashScreenProps {
  /** true cuando Dexie/app ya están listos (App listo). */
  ready: boolean
  /** Se llama al terminar la transición de salida: el padre retira el splash del DOM. */
  onExited: () => void
}

/**
 * Splash de arranque: SOLO el logotipo oficial (public/logo.png, transparente),
 * centrado sobre el fondo oscuro muestreado del arte (#10100F) para fundirse
 * con el splash que genera el sistema desde el manifest (sin doble aparición).
 * Duración total ~1 s (entrada serena + salida breve), animación solo GPU
 * (transform/opacity). Con prefers-reduced-motion: logo estático ~300 ms.
 * Tocar omite. Permanece hasta que la app esté lista, con tope de seguridad.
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

  // Sale cuando la app está lista Y transcurrió el mínimo en pantalla
  // (salida de ~0,45 s después: total ≈ 1 s).
  useEffect(() => {
    if (!ready || leaving) return
    const minDuration = reduced ? 300 : 550
    const elapsed = Date.now() - startRef.current
    const wait = Math.max(0, minDuration - elapsed)
    const timer = setTimeout(() => setLeaving(true), wait)
    return () => clearTimeout(timer)
  }, [ready, leaving, reduced])

  // Tras la transición de salida, se retira del DOM.
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(onExited, reduced ? 300 : 450)
    return () => clearTimeout(timer)
  }, [leaving, reduced, onExited])

  return (
    <div
      role="presentation"
      onClick={() => {
        if (!leaving) setLeaving(true)
      }}
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden ${
        leaving ? 'splash-exit pointer-events-none' : ''
      }`}
      style={{ backgroundColor: '#10100F' }}
    >
      <img
        src="/logo.png"
        alt="Hakham"
        draggable={false}
        className="splash-enter w-[52vw] max-w-[200px] object-contain"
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
