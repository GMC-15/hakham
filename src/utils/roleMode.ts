import { createContext, useContext } from 'react'

/**
 * Modo de la app: 'user' por defecto SIEMPRE (nadie ve login ni pide contraseña
 * para usar Hakham); 'admin' solo tras activarlo explícitamente en Progreso.
 *
 * Nota de seguridad honesta: Hakham es una PWA 100 % local sin backend. Este
 * modo solo controla qué controles se muestran en este dispositivo (el PIN es
 * una protección ligera de interfaz); no sustituye seguridad de servidor.
 */
export type RoleMode = 'user' | 'admin'

export interface RoleModeValue {
  role: RoleMode
  isAdmin: boolean
  setRole: (mode: RoleMode) => void
}

export const AppRoleContext = createContext<RoleModeValue>({
  role: 'user',
  isAdmin: false,
  setRole: () => undefined,
})

export function useRoleMode(): RoleModeValue {
  return useContext(AppRoleContext)
}

const SESSION_KEY = 'hakham-role-mode'

/** El estado admin vive solo en sessionStorage: se pierde al cerrar la sesión. */
export function getStoredRole(): RoleMode {
  try {
    return sessionStorage.getItem(SESSION_KEY) === 'admin' ? 'admin' : 'user'
  } catch {
    return 'user'
  }
}

export function storeRole(mode: RoleMode): void {
  try {
    if (mode === 'admin') sessionStorage.setItem(SESSION_KEY, 'admin')
    else sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // Sin sessionStorage disponible: el modo dura solo en memoria.
  }
}

/** ¿Hay PIN de administrador configurado en tiempo de build (VITE_ADMIN_PIN_HASH)? */
export function isAdminPinConfigured(): boolean {
  const hash = import.meta.env.VITE_ADMIN_PIN_HASH as string | undefined
  return typeof hash === 'string' && hash.trim().length > 0
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  )
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * Verifica el PIN contra VITE_ADMIN_PIN_HASH (SHA-256 en hex).
 * Sin hash configurado devuelve true (la UI muestra el aviso correspondiente).
 * Sin crypto.subtle (contexto no seguro) devuelve false.
 */
export async function verifyAdminPin(pin: string): Promise<boolean> {
  const expected = (import.meta.env.VITE_ADMIN_PIN_HASH as string | undefined)
    ?.trim()
    .toLowerCase()
  if (!expected) return true
  if (typeof crypto === 'undefined' || !crypto.subtle) return false
  const actual = await sha256Hex(pin)
  return actual.toLowerCase() === expected
}
