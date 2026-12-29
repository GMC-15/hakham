// Helpers compartidos de las funciones serverless de Hakham (api/*).
// Este archivo NO es un endpoint (prefijo "_"): solo lo importan las rutas.
import crypto from 'node:crypto'
import pg from 'pg'

export const SESSION_COOKIE = 'hakham_admin'
export const SESSION_MAX_AGE_SECONDS = 4 * 60 * 60 // 4 horas

export const FEEDBACK_CATEGORIES = [
  'Mejora o idea',
  'Reportar un error',
  'Planes o Biblias',
  'Otro',
]

export const FEEDBACK_STATUSES = ['unread', 'read', 'archived']

export const PRAYER_STATUSES = ['pending', 'prayed', 'answered', 'archived']

const MEETING_REMINDER_WINDOW_MS = 48 * 60 * 60 * 1000
const MEETING_AFTER_WINDOW_MS = 3 * 60 * 60 * 1000

/**
 * Ventana pública de la reunión mensual:
 * - reminderActive: habilitada y faltan ≤48 h (antes del inicio).
 * - showMeetingCard: desde 48 h antes hasta 3 h después del inicio.
 */
export function computeMeetingWindow(row, nowMs = Date.now()) {
  const enabled = row?.enabled === true
  const startsAtRaw = row?.startsAt ?? row?.starts_at ?? null
  const startsMs = startsAtRaw ? Date.parse(startsAtRaw) : NaN
  if (!enabled || !Number.isFinite(startsMs)) {
    return {
      enabled,
      startsAt: Number.isFinite(startsMs) ? new Date(startsMs).toISOString() : null,
      showMeetingCard: false,
      reminderActive: false,
    }
  }
  const reminderActive =
    nowMs <= startsMs && startsMs - nowMs <= MEETING_REMINDER_WINDOW_MS
  const showMeetingCard =
    nowMs >= startsMs - MEETING_REMINDER_WINDOW_MS &&
    nowMs <= startsMs + MEETING_AFTER_WINDOW_MS
  return {
    enabled,
    startsAt: new Date(startsMs).toISOString(),
    showMeetingCard,
    reminderActive,
  }
}

/** URL HTTPS válida y razonable (Meet esperado, cualquier HTTPS aceptable). */
export function isValidMeetUrl(value) {
  if (typeof value !== 'string') return false
  const url = value.trim()
  if (!url || url.length > 500) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname.length > 3
  } catch {
    return false
  }
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value.trim())
}

/** Pool único por instancia serverless (reutilizado entre invocaciones). */
let pool = null
export function getPool() {
  if (pool) return pool
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    const err = new Error('DATABASE_URL no está configurada.')
    err.code = 'db_not_configured'
    throw err
  }
  let ssl
  try {
    const url = new URL(connectionString)
    const isLocal = ['localhost', '127.0.0.1', '::1'].includes(url.hostname)
    const sslMode = url.searchParams.get('sslmode')
    if (!isLocal && sslMode !== 'disable') {
      // Neon/Supabase exigen TLS; en serverless se acepta el certificado
      // usando la verificación estándar del proveedor cuando está disponible.
      ssl = { rejectUnauthorized: sslMode === 'verify-full' }
    }
  } catch {
    ssl = { rejectUnauthorized: false }
  }
  pool = new pg.Pool({
    connectionString,
    ssl,
    max: 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  })
  pool.on('error', () => {
    // Evita que un error de conexión idle tumbe la función; el pool se
    // recrea en la siguiente consulta.
    pool = null
  })
  return pool
}

export async function query(text, params = []) {
  return getPool().query(text, params)
}

/** Respuesta JSON sin caché (las respuestas /api nunca deben cachearse). */
export function sendJson(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Length', Buffer.byteLength(payload))
  for (const [key, value] of Object.entries(extraHeaders)) {
    res.setHeader(key, value)
  }
  res.end(payload)
}

export function methodNotAllowed(req, res, allowed) {
  sendJson(
    res,
    405,
    { ok: false, error: 'Método no permitido.' },
    { Allow: allowed.join(', ') },
  )
}

/**
 * Lee y valida el cuerpo JSON. Devuelve { body } o envía el error y devuelve
 * null. Vercel a veces ya entrega `req.body` parseado: se soportan ambos.
 */
export async function readJsonBody(req, res, maxBytes = 16384) {
  const contentType = String(req.headers['content-type'] ?? '').toLowerCase()
  if (!contentType.includes('application/json')) {
    sendJson(res, 415, { ok: false, error: 'Content-Type no válido.' })
    return null
  }
  if (req.body !== undefined && req.body !== null) {
    const body =
      typeof req.body === 'string' || Buffer.isBuffer(req.body)
        ? null
        : req.body
    if (body !== null) {
      if (Buffer.byteLength(JSON.stringify(body)) > maxBytes) {
        sendJson(res, 413, { ok: false, error: 'Solicitud demasiado grande.' })
        return null
      }
      return body
    }
  }
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) {
      sendJson(res, 413, { ok: false, error: 'Solicitud demasiado grande.' })
      return null
    }
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw.trim()) return {}
  try {
    return JSON.parse(raw)
  } catch {
    sendJson(res, 400, { ok: false, error: 'JSON no válido.' })
    return null
  }
}

function hmacHex(data) {
  const secret = process.env.ADMIN_SESSION_SECRET ?? ''
  return crypto.createHmac('sha256', secret).update(data).digest('hex')
}

/** Token `<exp>.<hmac>`: la firma cubre `hakham-admin:<exp>`. */
export function createSessionToken(nowSeconds = Math.floor(Date.now() / 1000)) {
  const exp = nowSeconds + SESSION_MAX_AGE_SECONDS
  return { token: `${exp}.${hmacHex(`hakham-admin:${exp}`)}`, exp }
}

export function verifySessionToken(token) {
  if (typeof token !== 'string' || !process.env.ADMIN_SESSION_SECRET) return false
  const dot = token.indexOf('.')
  if (dot <= 0) return false
  const exp = Number(token.slice(0, dot))
  const given = token.slice(dot + 1)
  if (!Number.isInteger(exp) || exp <= Math.floor(Date.now() / 1000)) return false
  const expected = hmacHex(`hakham-admin:${exp}`)
  const a = Buffer.from(given, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export function parseCookies(req) {
  const header = String(req.headers.cookie ?? '')
  const out = {}
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx < 0) continue
    const key = part.slice(0, idx).trim()
    const value = part.slice(idx + 1).trim()
    if (key) out[key] = value
  }
  return out
}

export function isAdminRequest(req) {
  return verifySessionToken(parseCookies(req)[SESSION_COOKIE])
}

export function sessionCookieHeader(req, token, maxAge = SESSION_MAX_AGE_SECONDS) {
  const host = String(req.headers.host ?? '')
  const isLocalHost =
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('[::1]')
  const proto = String(req.headers['x-forwarded-proto'] ?? '').toLowerCase()
  const secure = !isLocalHost && proto !== 'http'
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAge}`,
  ]
  if (secure) parts.push('Secure')
  return parts.join('; ')
}

/** Comparación en tiempo constante de dos hex (p. ej. hashes SHA-256). */
export function timingSafeHexEqual(aHex, bHex) {
  const a = Buffer.from(String(aHex).toLowerCase(), 'utf8')
  const b = Buffer.from(String(bHex).toLowerCase(), 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export function sha256Hex(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex')
}

export function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '')
  const first = forwarded.split(',')[0]?.trim()
  return first || req.socket?.remoteAddress || 'unknown'
}

// Limitación básica de intentos de login en memoria (por instancia).
// Suficiente contra fuerza bruta simple; no sustituye un WAF/rate-limit externo.
const loginAttempts = new Map()
const LOGIN_WINDOW_MS = 10 * 60 * 1000
const LOGIN_MAX_FAILURES = 5

export function loginRateLimited(ip) {
  const entry = loginAttempts.get(ip)
  if (!entry) return false
  if (Date.now() - entry.windowStart > LOGIN_WINDOW_MS) {
    loginAttempts.delete(ip)
    return false
  }
  return entry.failures >= LOGIN_MAX_FAILURES
}

export function recordLoginFailure(ip) {
  const now = Date.now()
  const entry = loginAttempts.get(ip)
  if (!entry || now - entry.windowStart > LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, { failures: 1, windowStart: now })
  } else {
    entry.failures += 1
  }
}

export function clearLoginFailures(ip) {
  loginAttempts.delete(ip)
}

export function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Cursor opaco de paginación: base64url(JSON { created_at ISO, id string }). */
export function encodeCursor(item) {
  const payload = JSON.stringify({
    c: new Date(item.created_at).toISOString(),
    i: String(item.id),
  })
  return Buffer.from(payload, 'utf8').toString('base64url')
}

export function decodeCursor(raw) {
  if (typeof raw !== 'string' || !raw) return null
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'))
    if (!parsed || typeof parsed.c !== 'string' || typeof parsed.i !== 'string') {
      return null
    }
    const time = Date.parse(parsed.c)
    if (!Number.isFinite(time)) return null
    if (!/^\d+$/.test(parsed.i)) return null
    return { createdAt: new Date(time).toISOString(), id: parsed.i }
  } catch {
    return null
  }
}
