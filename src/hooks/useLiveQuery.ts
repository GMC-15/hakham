import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'

/**
 * Suscripción reactiva a una consulta de Dexie (equivalente ligero a
 * `useLiveQuery` de dexie-react-hooks, usando el `liveQuery` incluido en dexie).
 * La vista se vuelve a renderizar automáticamente cuando cambian los datos.
 */
export function useLiveQuery<T>(
  querier: () => Promise<T>,
  deps: readonly unknown[] = [],
): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    const subscription = liveQuery(querier).subscribe({
      next: (result) => {
        if (!cancelled) setValue(result)
      },
      error: () => {
        if (!cancelled) setValue(undefined)
      },
    })
    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
    // El querier solo captura referencias estables (la BD); las deps son las del caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return value
}
