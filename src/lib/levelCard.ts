import type { LevelDef } from '../data/levels'

export interface LevelCardData {
  level: LevelDef
  totalPoints: number
  streak: number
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
  // Facetas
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

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    const timer = window.setTimeout(() => resolve(null), 3000)
    img.onload = () => {
      window.clearTimeout(timer)
      resolve(img)
    }
    img.onerror = () => {
      window.clearTimeout(timer)
      resolve(null)
    }
    img.src = '/logo.png'
  })
}

/** Tarjeta PNG 1080×1080 de nivel (fondo Espresso, logo, gema en canvas). */
export async function generateLevelCardBlob(data: LevelCardData): Promise<Blob | null> {
  const size = 1080
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const { level, totalPoints, streak } = data

  ctx.fillStyle = '#1A1513'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = level.accent
  ctx.globalAlpha = 0.6
  ctx.lineWidth = 3
  ctx.strokeRect(36, 36, size - 72, size - 72)
  ctx.globalAlpha = 0.35
  ctx.lineWidth = 1.5
  ctx.strokeRect(48, 48, size - 96, size - 96)
  ctx.globalAlpha = 1

  const logo = await loadLogo()
  if (logo) {
    const logoSize = 170
    ctx.drawImage(logo, (size - logoSize) / 2, 84, logoSize, logoSize)
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#E99313'
  ctx.font = `700 44px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillText('N U E V O   N I V E L', size / 2, 320)

  drawGem(ctx, size / 2, 500, 300, level)

  ctx.fillStyle = '#F9F6F0'
  ctx.font = `900 92px Merriweather, Georgia, serif`
  ctx.fillText(level.name, size / 2, 712)

  ctx.fillStyle = '#D6D0C4'
  ctx.font = `600 42px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillText(
    `${totalPoints.toLocaleString('es-ES')} pts · Racha ${streak} ${streak === 1 ? 'día' : 'días'}`,
    size / 2,
    792,
  )

  ctx.fillStyle = '#C59827'
  ctx.font = `700 34px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillText('hakham.vercel.app', size / 2, 968)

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
export async function shareLevelCard(data: LevelCardData): Promise<'shared' | 'downloaded' | 'failed'> {
  const blob = await generateLevelCardBlob(data)
  if (!blob) return 'failed'
  const file = new File([blob], `hakham-nivel-${data.level.name.toLowerCase()}.png`, {
    type: 'image/png',
  })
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
