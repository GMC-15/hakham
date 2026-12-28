import { createContext, useContext } from 'react'

/**
 * Modo de la app: 'user' por defecto SIEMPRE (nadie ve login ni pide contraseña
 * para usar Hakham); 'admin' solo con sesión verificada en el servidor
 * (cookie HttpOnly emitida por POST /api/admin/login tras validar el PIN
 * contra ADMIN_PIN_HASH en el servidor). Sin conexión NO se desbloquea
 * desde caché: la sesión se confirma siempre contra el servidor.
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

/** Espejo local del rol (solo informativo; la verdad es la cookie de sesión). */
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

export type AdminLoginResult =
  | { ok: true }
  | { ok: false; status: number; offline: boolean }

/**
 * Valida el PIN en el servidor (POST /api/admin/login, same-origin).
 * `offline: true` si no hubo respuesta de red (sin conexión real).
 */
export async function adminLogin(pin: string): Promise<AdminLoginResult> {
  let res: Response
  try {
    res = await fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ pin }),
    })
  } catch {
    return { ok: false, status: 0, offline: true }
  }
  if (res.ok) return { ok: true }
  return { ok: false, status: res.status, offline: false }
}

/** ¿Hay una sesión admin válida en el servidor? (GET /api/admin/session). */
export async function fetchAdminSession(): Promise<boolean> {
  const res = await fetch('/api/admin/session', {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) return false
  const data = (await res.json().catch(() => null)) as {
    authenticated?: unknown
  } | null
  return data?.authenticated === true
}

/** Cierra la sesión admin en el servidor (borra la cookie). */
export async function adminLogout(): Promise<void> {
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
    })
  } catch {
    // Sin red: el borrado local ya oculta los controles; la cookie caduca sola.
  }
}
