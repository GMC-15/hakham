import type { LevelDef } from '../data/levels'
import i18n from '../i18n'
import { LEVEL_NAME_KEYS } from '../data/levels'

export type LevelCardFormat = 'square' | 'story'
export type LevelCardBgKey = 'espresso' | 'crema' | 'negro' | 'nivel' | 'sepia'

export interface LevelCardData {
  level: LevelDef
  totalPoints: number
  streak: number
}

export interface LevelCardOptions {
  format: LevelCardFormat
  bg: LevelCardBgKey
}

export const LEVEL_CARD_BGS: Array<{ key: LevelCardBgKey; label: string; swatch: string }> = [
  { key: 'espresso', label: 'Espresso', swatch: '#1A1513' },
  { key: 'crema', label: 'Crema Lino', swatch: '#F6F1E7' },
  { key: 'negro', label: 'Negro', swatch: '#10100F' },
  { key: 'nivel', label: 'Color del nivel', swatch: '#C59827' },
  { key: 'sepia', label: 'Sepia', swatch: '#3B2C20' },
]

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Luminancia aproximada 0..1 para contraste automático. */
function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

export interface ResolvedLevelCardBg {
  bg: string
  text: string
  muted: string
  dark: boolean
}

export function resolveLevelCardBg(key: LevelCardBgKey, level: LevelDef): ResolvedLevelCardBg {
  switch (key) {
    case 'crema':
      return { bg: '#F6F1E7', text: '#1A1513', muted: '#6B6257', dark: false }
    case 'negro':
      return { bg: '#10100F', text: '#F9F6F0', muted: '#CFC8BA', dark: true }
    case 'sepia':
      return { bg: '#3B2C20', text: '#F6F1E7', muted: '#D8C6A8', dark: true }
    case 'nivel': {
      const dark = luminance(level.primary) < 0.6
      return {
        bg: level.primary,
        text: dark ? '#F9F6F0' : '#1A1513',
        muted: dark ? '#E7E0CF' : '#4A4036',
        dark,
      }
    }
    default:
      return { bg: '#1A1513', text: '#F9F6F0', muted: '#D6D0C4', dark: true }
  }
}

function drawGem(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, level: LevelDef) {
  const w = size
  const h = size * 0.92
  const pts: Array<[number, number]> = [
    [cx - w * 0.22, cy - h * 0.5],
    [cx + w * 0.22, cy - h * 0.5],
    [cx + w * 0.5, cy - h * 0.08],
    [cx, cy + h * 0.5],
    [cx - w * 0.5, cy - h * 0.08],
  ]
  const grad = ctx.createLinearGradient(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)
  grad.addColorStop(0, level.accent)
  grad.addColorStop(0.55, level.primary)
  grad.addColorStop(1, level.primary)
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
  ctx.closePath()
  ctx.fillStyle = grad
  ctx.fill()
  ctx.strokeStyle = level.primary
  ctx.lineWidth = 6
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(cx - w * 0.5, cy - h * 0.08)
  ctx.lineTo(cx + w * 0.5, cy - h * 0.08)
  ctx.lineTo(cx, cy + h * 0.5)
  ctx.closePath()
  ctx.fillStyle = 'rgba(255,255,255,0.16)'
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(cx - w * 0.22, cy - h * 0.5)
  ctx.lineTo(cx, cy - h * 0.08)
  ctx.lineTo(cx + w * 0.22, cy - h * 0.5)
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.font = `800 ${Math.round(size * 0.2)}px Merriweather, Georgia, serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(level.level), cx, cy + h * 0.08)
}

/**
 * Carga el logo transparente esperando a decode() (con red de seguridad:
 * si el navegador no resuelve decode, se usa la imagen ya cargada).
 */
export async function loadLevelCardLogo(): Promise<HTMLImageElement | null> {
  const img = new Image()
  img.src = '/hakham-logo-transparent.png'
  // 1) Esperar la carga real (onload/onerror o timeout): nunca colgarse si
  //    la imagen ya estaba en caché cuando asignamos los handlers.
  await new Promise<void>((resolve) => {
    if (img.complete) {
      resolve()
      return
    }
    const timer = window.setTimeout(resolve, 4000)
    img.onload = () => {
      window.clearTimeout(timer)
      resolve()
    }
    img.onerror = () => {
      window.clearTimeout(timer)
      resolve()
    }
  })
  if (img.naturalWidth === 0) return null
  // 2) decode() con red de seguridad breve (tras cargar, resuelve al instante).
  try {
    await Promise.race([
      img.decode().catch(() => undefined),
      new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
    ])
  } catch {
    // Se usa la imagen ya cargada igualmente.
  }
  return img.naturalWidth > 0 ? img : null
}

/** Dibuja la tarjeta de nivel en un canvas 1080×1080 o 1080×1920. */
export function drawLevelCard(
  canvas: HTMLCanvasElement,
  data: LevelCardData,
  opts: LevelCardOptions,
  logo: HTMLImageElement | null,
): boolean {
  const width = 1080
  const height = opts.format === 'square' ? 1080 : 1920
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  const { level, totalPoints, streak } = data
  const colors = resolveLevelCardBg(opts.bg, level)

  ctx.fillStyle = colors.bg
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = level.accent
  ctx.globalAlpha = 0.55
  ctx.lineWidth = 3
  ctx.strokeRect(36, 36, width - 72, height - 72)
  ctx.globalAlpha = 0.3
  ctx.lineWidth = 1.5
  ctx.strokeRect(48, 48, width - 96, height - 96)
  ctx.globalAlpha = 1

  const story = opts.format === 'story'
  const logoY = story ? 150 : 76
  const logoH = 150
  if (logo && logo.naturalWidth > 0 && logo.naturalHeight > 0) {
    // Halo radial suave detrás del logo sobre fondos oscuros.
    if (colors.dark) {
      const halo = ctx.createRadialGradient(
        width / 2,
        logoY + logoH / 2,
        10,
        width / 2,
        logoY + logoH / 2,
        240,
      )
      halo.addColorStop(0, 'rgba(233,147,19,0.28)')
      halo.addColorStop(1, 'rgba(233,147,19,0)')
      ctx.fillStyle = halo
      ctx.fillRect(width / 2 - 260, logoY - 60, 520, logoH + 120)
    }
    // Relación de aspecto natural intacta.
    const ratio = logo.naturalWidth / logo.naturalHeight
    const logoW = Math.min(430, logoH * ratio)
    ctx.drawImage(logo, (width - logoW) / 2, logoY, logoW, logoW / ratio)
  }

  const kickerY = story ? 420 : 300
  const gemY = story ? 760 : 500
  const nameY = story ? 1140 : 712
  const statsY = story ? 1240 : 792
  const footerY = height - 110

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = level.accent
  ctx.font = `700 44px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillText(i18n.t('share.newLevel').toUpperCase().split('').join(' '), width / 2, kickerY)

  drawGem(ctx, width / 2, gemY, story ? 340 : 300, level)

  ctx.fillStyle = colors.text
  ctx.font = `900 ${story ? 104 : 92}px Merriweather, Georgia, serif`
  ctx.fillText(i18n.t(`levels.${LEVEL_NAME_KEYS[level.level - 1]}`), width / 2, nameY)

  ctx.fillStyle = colors.muted
  ctx.font = `600 42px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillText(
    `${i18n.t('status.points', { count: totalPoints })} · ${i18n.t('status.streakShort', { count: streak })}`,
    width / 2,
    statsY,
  )

  ctx.fillStyle = level.accent
  ctx.font = `700 38px Merriweather, Georgia, serif`
  ctx.fillText(i18n.t('share.motto'), width / 2, footerY)

  return true
}

export async function generateLevelCardBlob(
  data: LevelCardData,
  opts: LevelCardOptions,
): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  const logo = await loadLevelCardLogo()
  if (!drawLevelCard(canvas, data, opts, logo)) return null
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/** Comparte la tarjeta PNG (Web Share) o la descarga como fallback. */
export async function shareLevelCard(
  data: LevelCardData,
  opts: LevelCardOptions = { format: 'square', bg: 'espresso' },
): Promise<'shared' | 'downloaded' | 'failed'> {
  const blob = await generateLevelCardBlob(data, opts)
  if (!blob) return 'failed'
  const file = new File(
    [blob],
    `hakham-nivel-${data.level.name.toLowerCase()}-${opts.format === 'story' ? 'historia' : 'cuadrada'}.png`,
    { type: 'image/png' },
  )
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: `Hakham · Nivel ${data.level.name}` })
      return 'shared'
    } catch {
      // Cancelado o no soportado: se descarga abajo.
    }
  }
  downloadBlob(blob, file.name)
  return 'downloaded'
}
