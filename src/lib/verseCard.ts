import { loadLevelCardLogo } from './levelCard'
import i18n from '../i18n'

export type VerseCardBgKey = 'espresso' | 'crema' | 'negro' | 'sepia' | 'oro'
export type VerseCardFormat = 'square' | 'story'

export interface VerseCardData {
  text: string
  referenceLabel: string
  versionLabel: string
}

export interface VerseCardOptions {
  format: VerseCardFormat
  bg: VerseCardBgKey
}

export const VERSE_CARD_BGS: Array<{ key: VerseCardBgKey; label: string; swatch: string }> = [
  { key: 'espresso', label: 'Espresso', swatch: '#1A1513' },
  { key: 'crema', label: 'Crema Lino', swatch: '#F6F1E7' },
  { key: 'negro', label: 'Negro', swatch: '#10100F' },
  { key: 'sepia', label: 'Sepia', swatch: '#3B2C20' },
  { key: 'oro', label: 'Oro', swatch: '#C59827' },
]

function resolveBg(key: VerseCardBgKey): { bg: string; text: string; muted: string; dark: boolean } {
  switch (key) {
    case 'crema':
      return { bg: '#F6F1E7', text: '#1A1513', muted: '#6B6257', dark: false }
    case 'negro':
      return { bg: '#10100F', text: '#F9F6F0', muted: '#CFC8BA', dark: true }
    case 'sepia':
      return { bg: '#3B2C20', text: '#F6F1E7', muted: '#D8C6A8', dark: true }
    case 'oro':
      return { bg: '#C59827', text: '#1A1513', muted: '#4A3A12', dark: false }
    default:
      return { bg: '#1A1513', text: '#F9F6F0', muted: '#D6D0C4', dark: true }
  }
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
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

/** Dibuja la tarjeta de versículo 1080×1080 o 1080×1920 con logo transparente. */
export function drawVerseCard(
  canvas: HTMLCanvasElement,
  data: VerseCardData,
  opts: VerseCardOptions,
  logo: HTMLImageElement | null,
): boolean {
  const width = 1080
  const height = opts.format === 'square' ? 1080 : 1920
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  const colors = resolveBg(opts.bg)
  const accent = opts.bg === 'crema' || opts.bg === 'oro' ? '#C59827' : '#E99313'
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

  const quoteCenterY = story ? 980 : 540
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let fontSize = story ? 58 : 54
  let lines: string[] = []
  const maxTextHeight = story ? 760 : 420
  for (;;) {
    ctx.font = `600 ${fontSize}px Merriweather, Georgia, "Times New Roman", serif`
    lines = wrapText(ctx, data.text, width * 0.82)
    if (lines.length * fontSize * 1.4 <= maxTextHeight || fontSize <= 30) break
    fontSize -= 4
  }
  const lineHeight = fontSize * 1.4
  const startY = quoteCenterY - (lines.length * lineHeight) / 2 + lineHeight / 2
  ctx.fillStyle = colors.text
  lines.forEach((line, i) => {
    ctx.fillText(line, width / 2, startY + i * lineHeight)
  })

  const refY = quoteCenterY + (lines.length * lineHeight) / 2 + 52
  ctx.fillStyle = colors.text
  ctx.font = `700 42px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillText(data.referenceLabel, width / 2, refY)
  ctx.fillStyle = colors.muted
  ctx.font = `500 32px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillText(data.versionLabel, width / 2, refY + 58)

  ctx.fillStyle = accent
  ctx.font = `700 38px Merriweather, Georgia, serif`
  ctx.fillText(i18n.t('share.motto'), width / 2, height - 110)
  return true
}

export type VerseCardMime = 'image/png' | 'image/jpeg'

export async function generateVerseCardBlob(
  data: VerseCardData,
  opts: VerseCardOptions,
  mime: VerseCardMime = 'image/png',
): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  const logo = await loadLevelCardLogo()
  if (!drawVerseCard(canvas, data, opts, logo)) return null
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mime, mime === 'image/jpeg' ? 0.92 : undefined),
  )
  // Algunos navegadores devuelven null o el tipo vacío al pedir JPEG:
  // se reintenta siempre en PNG para nunca quedarse sin imagen.
  if (blob && blob.size > 0) return blob
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export function verseCardFileName(format: VerseCardFormat, mime: VerseCardMime): string {
  const ext = mime === 'image/jpeg' ? 'jpg' : 'png'
  return `hakham-versiculo-${format === 'story' ? 'historia' : 'cuadrada'}.${ext}`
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

export async function shareVerseCard(
  data: VerseCardData,
  opts: VerseCardOptions,
  mime: VerseCardMime = 'image/png',
): Promise<'shared' | 'downloaded' | 'failed'> {
  const blob = await generateVerseCardBlob(data, opts, mime)
  if (!blob) return 'failed'
  const type = blob.type || mime
  const file = new File([blob], verseCardFileName(opts.format, type as VerseCardMime), {
    type,
  })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: `Hakham · ${i18n.t('share.shareVerseTitle')}`,
        text: `«${data.text}» — ${data.referenceLabel}`,
      })
      return 'shared'
    } catch (err) {
      // Usuario canceló el diálogo nativo: NO descargar encima (molestar).
      if (err instanceof Error && err.name === 'AbortError') return 'downloaded'
      // Fallo real al compartir: descargar como respaldo.
    }
  }
  downloadBlob(blob, file.name)
  return 'downloaded'
}
