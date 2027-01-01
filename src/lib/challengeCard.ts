import type { LevelDef } from '../data/levels'
import i18n from '../i18n'
import {
  loadLevelCardLogo,
  resolveLevelCardBg,
  type LevelCardBgKey,
  type LevelCardOptions,
} from './levelCard'

export interface ChallengeCardData {
  challengeId: number
  challengeName: string
  completedSteps: number
  targetCount: number
  completed: boolean
  message: string
  /** Nivel actual (para el fondo «Color del nivel»). */
  level: LevelDef
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const trial = current ? `${current} ${word}` : word
    if (ctx.measureText(trial).width <= maxWidth || !current) {
      current = trial
    } else {
      lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

/** Dibuja la tarjeta PNG de un reto (1080×1080 o 1080×1920). */
export function drawChallengeCard(
  canvas: HTMLCanvasElement,
  data: ChallengeCardData,
  opts: LevelCardOptions,
  logo: HTMLImageElement | null,
): boolean {
  const width = 1080
  const height = opts.format === 'square' ? 1080 : 1920
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  const colors = resolveLevelCardBg(opts.bg, data.level)
  const accent = data.level.accent
  const story = opts.format === 'story'

  ctx.fillStyle = colors.bg
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = accent
  ctx.globalAlpha = 0.55
  ctx.lineWidth = 3
  ctx.strokeRect(36, 36, width - 72, height - 72)
  ctx.globalAlpha = 0.3
  ctx.lineWidth = 1.5
  ctx.strokeRect(48, 48, width - 96, height - 96)
  ctx.globalAlpha = 1

  const logoY = story ? 170 : 84
  const logoH = 150
  if (logo && logo.naturalWidth > 0 && logo.naturalHeight > 0) {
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
    const ratio = logo.naturalWidth / logo.naturalHeight
    const logoW = Math.min(430, logoH * ratio)
    ctx.drawImage(logo, (width - logoW) / 2, logoY, logoW, logoW / ratio)
  }

  const kickerY = story ? 430 : 310
  const titleY = story ? 520 : 392
  const statusY = story ? 640 : 500
  const messageCenterY = story ? 1020 : 660

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = accent
  ctx.font = `800 44px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillText(
    `${i18n.t('challenge.title').toUpperCase()} ${data.challengeId} / 26`,
    width / 2,
    kickerY,
  )

  ctx.fillStyle = colors.text
  ctx.font = `900 ${story ? 84 : 76}px Merriweather, Georgia, serif`
  ctx.fillText(data.challengeName, width / 2, titleY, width * 0.86)

  ctx.fillStyle = colors.muted
  ctx.font = `700 42px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillText(
    data.completed
      ? i18n.t('challenge.completedPoints').split(' ·')[0]
      : i18n.t('challenge.steps', {
          done: data.completedSteps,
          total: data.targetCount,
        }),
    width / 2,
    statusY,
  )

  // Mensaje personalizable
  let fontSize = story ? 52 : 48
  let lines: string[] = []
  const maxTextHeight = story ? 820 : 430
  for (;;) {
    ctx.font = `italic 600 ${fontSize}px Merriweather, Georgia, serif`
    lines = wrapText(ctx, data.message, width * 0.8)
    if (lines.length * fontSize * 1.45 <= maxTextHeight || fontSize <= 30) break
    fontSize -= 4
  }
  const lineHeight = fontSize * 1.45
  const startY = messageCenterY - (lines.length * lineHeight) / 2 + lineHeight / 2
  ctx.fillStyle = colors.text
  lines.forEach((line, i) => {
    ctx.fillText(line, width / 2, startY + i * lineHeight)
  })

  ctx.fillStyle = accent
  ctx.font = `700 38px Merriweather, Georgia, serif`
  ctx.fillText(i18n.t('share.motto'), width / 2, height - 110)
  return true
}

export async function generateChallengeCardBlob(
  data: ChallengeCardData,
  opts: LevelCardOptions,
): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  const logo = await loadLevelCardLogo()
  if (!drawChallengeCard(canvas, data, opts, logo)) return null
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

export async function shareChallengeCard(
  data: ChallengeCardData,
  opts: LevelCardOptions,
): Promise<'shared' | 'downloaded' | 'failed'> {
  const blob = await generateChallengeCardBlob(data, opts)
  if (!blob) return 'failed'
  const file = new File(
    [blob],
    `hakham-challenge-${data.challengeId}-${opts.format === 'story' ? 'historia' : 'cuadrada'}.png`,
    { type: 'image/png' },
  )
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: `Hakham · Challenge ${data.challengeId}`,
        text: data.message,
      })
      return 'shared'
    } catch {
      // Fallback a descarga.
    }
  }
  downloadBlob(blob, file.name)
  return 'downloaded'
}

export type { LevelCardBgKey }
