import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Download, Share2, X } from 'lucide-react'
import type { ReaderTheme } from '../db/hakhamDB'

export interface BibleShareEntry {
  /** Texto de la cita (versículos o pasaje del día). */
  text: string
  /** Ej. "Génesis 1:1–3" */
  referenceLabel: string
  /** Sigla de la versión, ej. "RVR1960" (puede ir vacío). */
  versionShortName: string
}

interface BibleShareModalProps {
  entry: BibleShareEntry
  onClose: () => void
  initialTheme?: ReaderTheme
}

type ShareTab = 'text' | 'image'
type CardFormat = 'square' | 'story'

const CARD_THEMES: Record<
  ReaderTheme,
  { label: string; bg: string; text: string; muted: string; accent: string }
> = {
  light: { label: 'Blanco', bg: '#ffffff', text: '#1A1513', muted: 'rgba(28,25,23,0.55)', accent: '#d97706' },
  sepia: { label: 'Sepia', bg: '#EFE5D3', text: '#44403c', muted: 'rgba(68,64,60,0.55)', accent: '#d97706' },
  charcoal: { label: 'Carbón', bg: '#222222', text: '#d4d4d4', muted: 'rgba(212,212,212,0.55)', accent: '#f59e0b' },
  oled: { label: 'OLED', bg: '#000000', text: '#a3a3a3', muted: 'rgba(163,163,163,0.55)', accent: '#f59e0b' },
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
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate
    } else {
      lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

/** Mide si el texto cabe en la tarjeta y devuelve las líneas ya ajustadas. */
function fitCardText(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
): { lines: string[]; fontSize: number; tooLong: boolean } {
  const maxWidth = width * 0.78
  const maxTextHeight = height * 0.5
  let fontSize = Math.round(width * 0.052)
  let lines: string[] = []
  for (;;) {
    ctx.font = `600 ${fontSize}px Merriweather, Georgia, "Times New Roman", serif`
    lines = wrapText(ctx, text, maxWidth)
    const blockHeight = lines.length * fontSize * 1.35
    if (blockHeight <= maxTextHeight || fontSize <= 30) {
      return { lines, fontSize, tooLong: blockHeight > maxTextHeight }
    }
    fontSize -= 4
  }
}

function drawShareCard(
  canvas: HTMLCanvasElement,
  opts: {
    format: CardFormat
    theme: ReaderTheme
    text: string
    referenceLabel: string
    versionShortName: string
    includeVersion: boolean
    includeSignature: boolean
  },
): { tooLong: boolean } {
  const width = 1080
  const height = opts.format === 'square' ? 1080 : 1920
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return { tooLong: false }
  const theme = CARD_THEMES[opts.theme]

  ctx.fillStyle = theme.bg
  ctx.fillRect(0, 0, width, height)

  // Marco decorativo de marca (doble línea, como el manual de línea gráfica)
  ctx.strokeStyle = theme.accent
  ctx.globalAlpha = 0.55
  ctx.lineWidth = 3
  ctx.strokeRect(36, 36, width - 72, height - 72)
  ctx.globalAlpha = 0.32
  ctx.lineWidth = 1.5
  ctx.strokeRect(48, 48, width - 96, height - 96)
  ctx.globalAlpha = 1

  const { lines, fontSize, tooLong } = fitCardText(ctx, opts.text, width, height)
  const lineHeight = fontSize * 1.35
  const blockHeight = lines.length * lineHeight

  // Monograma de marca sobre la cita
  ctx.fillStyle = theme.accent
  ctx.font = `900 ${Math.round(width * 0.07)}px Merriweather, Georgia, "Times New Roman", serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('H', width / 2, height * 0.105)

  // Ornamento superior
  ctx.fillStyle = theme.accent
  const ruleWidth = width * 0.12
  ctx.fillRect((width - ruleWidth) / 2, height * 0.155, ruleWidth, 6)

  // Cita centrada
  ctx.fillStyle = theme.text
  ctx.font = `600 ${fontSize}px Merriweather, Georgia, "Times New Roman", serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const centerY = height * 0.46
  const startY = centerY - blockHeight / 2 + lineHeight / 2
  lines.forEach((line, i) => {
    ctx.fillText(line, width / 2, startY + i * lineHeight, width * 0.82)
  })

  // Referencia bajo la cita
  const refSize = Math.round(width * 0.033)
  ctx.fillStyle = theme.text
  ctx.font = `700 ${refSize}px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillText(opts.referenceLabel, width / 2, centerY + blockHeight / 2 + refSize * 1.5)

  // Pie discreto: versión + firma
  const footerParts = [
    opts.includeVersion && opts.versionShortName ? opts.versionShortName : '',
    opts.includeSignature ? 'Hakham · Sabiduría Diaria' : '',
  ].filter(Boolean)
  if (footerParts.length > 0) {
    ctx.fillStyle = theme.muted
    ctx.font = `500 ${Math.round(width * 0.026)}px system-ui, -apple-system, "Segoe UI", sans-serif`
    ctx.fillText(footerParts.join(' · '), width / 2, height * 0.93)
  }

  return { tooLong }
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      textarea.remove()
      return ok
    } catch {
      return false
    }
  }
}

function ShareToggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-1 text-left text-sm font-medium text-stone-700"
    >
      {label}
      <span
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-amber-600' : 'bg-stone-300'}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`}
        />
      </span>
    </button>
  )
}

export function BibleShareModal({ entry, onClose, initialTheme }: BibleShareModalProps) {
  const [tab, setTab] = useState<ShareTab>('text')
  const [editableText, setEditableText] = useState(entry.text)
  const [includeVersion, setIncludeVersion] = useState(true)
  const [includeSignature, setIncludeSignature] = useState(true)
  const [format, setFormat] = useState<CardFormat>('square')
  const [cardTheme, setCardTheme] = useState<ReaderTheme>(initialTheme ?? 'sepia')
  const [tooLong, setTooLong] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showNotice = (message: string) => {
    setNotice(message)
    if (noticeTimer.current) clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(null), 2400)
  }

  useEffect(() => {
    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current)
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const getComposedText = () =>
    `"${editableText.trim()}" — ${entry.referenceLabel}${
      includeVersion && entry.versionShortName ? ` (${entry.versionShortName})` : ''
    }${includeSignature ? '\n— Hakham' : ''}`

  // Dibuja (o redibuja) la tarjeta cuando cambian texto/formato/estilo.
  useEffect(() => {
    if (tab !== 'image') return
    const canvas = canvasRef.current
    if (!canvas) return
    const result = drawShareCard(canvas, {
      format,
      theme: cardTheme,
      text: editableText.trim() || entry.text,
      referenceLabel: entry.referenceLabel,
      versionShortName: entry.versionShortName,
      includeVersion,
      includeSignature,
    })
    setTooLong((prev) => (prev === result.tooLong ? prev : result.tooLong))
  }, [
    tab,
    format,
    cardTheme,
    editableText,
    includeVersion,
    includeSignature,
    entry.text,
    entry.referenceLabel,
    entry.versionShortName,
  ])

  const handleCopy = async () => {
    const ok = await copyToClipboard(getComposedText())
    showNotice(ok ? 'Copiado' : 'No se pudo copiar')
  }

  const handleShareText = async () => {
    const text = getComposedText()
    if (navigator.share) {
      try {
        await navigator.share({ title: `${entry.referenceLabel} · Hakham`, text })
        return
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
        // Otro error: respaldo a copiar.
      }
    }
    const ok = await copyToClipboard(text)
    showNotice(ok ? 'Copiado (compartir no disponible)' : 'No se pudo copiar')
  }

  const canvasToFile = (): Promise<File | null> =>
    new Promise((resolve) => {
      const canvas = canvasRef.current
      if (!canvas) {
        resolve(null)
        return
      }
      canvas.toBlob((blob) => {
        if (!blob) {
          resolve(null)
          return
        }
        resolve(new File([blob], `hakham-${entry.referenceLabel.replace(/\s+/g, '-')}.png`, {
          type: 'image/png',
        }))
      }, 'image/png')
    })

  const downloadPng = async () => {
    const file = await canvasToFile()
    if (!file) {
      showNotice('No se pudo generar la imagen')
      return false
    }
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    return true
  }

  const handleShareImage = async () => {
    const file = await canvasToFile()
    if (!file) {
      showNotice('No se pudo generar la imagen')
      return
    }
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `${entry.referenceLabel} · Hakham` })
        return
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
        // Fallo al compartir: descargar como respaldo.
      }
    }
    if (await downloadPng()) {
      showNotice('Imagen descargada (compartir no disponible)')
    }
  }

  const hasText = editableText.trim().length > 0

  const tabButtonClass = (active: boolean) =>
    `min-h-11 flex-1 rounded-xl px-3 text-sm font-semibold transition-colors ${
      active ? 'bg-[#1A1513] text-white' : 'text-stone-500 active:bg-stone-100'
    }`

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Compartir cita"
    >
      <div
        className="max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white text-stone-900 shadow-2xl sm:rounded-3xl"
        style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
      >
        <div className="px-5 pt-5">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold">Compartir cita</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="flex h-11 w-11 items-center justify-center rounded-full text-stone-500 active:bg-stone-100"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-1 rounded-2xl bg-stone-100 p-1" role="tablist" aria-label="Modo de compartir">
            <button type="button" role="tab" aria-selected={tab === 'text'} onClick={() => setTab('text')} className={tabButtonClass(tab === 'text')}>
              Texto
            </button>
            <button type="button" role="tab" aria-selected={tab === 'image'} onClick={() => setTab('image')} className={tabButtonClass(tab === 'image')}>
              Imagen para redes
            </button>
          </div>
        </div>

        <div className="px-5 pt-4">
          {tab === 'text' ? (
            <>
              <label htmlFor="share-quote" className="text-xs font-semibold tracking-widest text-stone-500 uppercase">
                Cita (editable)
              </label>
              <textarea
                id="share-quote"
                value={editableText}
                onChange={(e) => setEditableText(e.target.value)}
                rows={4}
                className="mt-2 w-full resize-y rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-3 font-serif text-base leading-relaxed text-stone-900 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
                placeholder="Escribe o edita la cita…"
              />

              <div className="mt-2 divide-y divide-stone-100">
                <ShareToggle label="Incluir versión" checked={includeVersion} onChange={setIncludeVersion} />
                <ShareToggle label="Incluir firma Hakham" checked={includeSignature} onChange={setIncludeSignature} />
              </div>

              <p className="mt-3 rounded-2xl bg-[#faf6ee] px-4 py-3 text-sm leading-relaxed whitespace-pre-line text-stone-700">
                {hasText ? getComposedText() : 'Escribe una cita para ver la vista previa…'}
              </p>

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  disabled={!hasText}
                  onClick={() => void handleCopy()}
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-stone-200 text-sm font-semibold text-stone-800 active:bg-stone-100 disabled:opacity-40"
                >
                  <Copy className="h-5 w-5" />
                  Copiar texto
                </button>
                <button
                  type="button"
                  disabled={!hasText}
                  onClick={() => void handleShareText()}
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1A1513] text-sm font-semibold text-white active:bg-stone-800 disabled:opacity-40"
                >
                  <Share2 className="h-5 w-5" />
                  Compartir
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-stone-100 p-1" role="group" aria-label="Formato de imagen">
                <button type="button" aria-pressed={format === 'square'} onClick={() => setFormat('square')} className={tabButtonClass(format === 'square')}>
                  Cuadrada 1080×1080
                </button>
                <button type="button" aria-pressed={format === 'story'} onClick={() => setFormat('story')} className={tabButtonClass(format === 'story')}>
                  Historia 1080×1920
                </button>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1.5" role="group" aria-label="Estilo de la tarjeta">
                {(Object.keys(CARD_THEMES) as ReaderTheme[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={cardTheme === key}
                    onClick={() => setCardTheme(key)}
                    className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold ${cardTheme === key ? 'ring-2 ring-amber-500' : ''}`}
                    style={{
                      backgroundColor: CARD_THEMES[key].bg,
                      color: CARD_THEMES[key].text,
                      borderColor: '#e7e5e4',
                    }}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/10"
                      style={{ backgroundColor: CARD_THEMES[key].accent }}
                    />
                    {CARD_THEMES[key].label}
                  </button>
                ))}
              </div>

              {tooLong && (
                <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  Esta cita es muy larga para verse bien en una imagen. Te recomendamos compartirla en modo Texto.
                </p>
              )}

              <div className="mt-4 flex justify-center">
                <canvas
                  ref={canvasRef}
                  width={1080}
                  height={format === 'square' ? 1080 : 1920}
                  className={`h-auto rounded-2xl shadow-lg ${format === 'square' ? 'w-[240px]' : 'w-[190px]'}`}
                  aria-label="Vista previa de la imagen para compartir"
                />
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleShareImage()}
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1A1513] text-sm font-semibold text-white active:bg-stone-800"
                >
                  <Share2 className="h-5 w-5" />
                  Compartir imagen
                </button>
                <button
                  type="button"
                  onClick={() => void downloadPng()}
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-stone-200 text-sm font-semibold text-stone-800 active:bg-stone-100"
                >
                  <Download className="h-5 w-5" />
                  Descargar PNG
                </button>
              </div>
            </>
          )}

          {notice && (
            <p className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-center text-sm font-medium text-emerald-800">
              <Check className="h-4 w-4" />
              {notice}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
