import { useId } from 'react'
import type { LevelDef } from '../data/levels'

interface GemBadgeProps {
  level: LevelDef
  className?: string
  /** Resplandor sutil acorde al nivel/racha. */
  glow?: boolean
}

const FACETS: Array<Array<[number, number]>> = [
  // 0 Cobre: rombo simple
  [
    [50, 22],
    [78, 38],
    [50, 84],
    [22, 38],
  ],
  // 1 Bronce: rombo con mesa
  [
    [38, 20],
    [62, 20],
    [82, 40],
    [50, 85],
    [18, 40],
  ],
  // 2 Plata: brillante clásico
  [
    [32, 18],
    [68, 18],
    [86, 42],
    [50, 86],
    [14, 42],
  ],
  // 3 Oro: brillante con pabellón ancho
  [
    [30, 16],
    [70, 16],
    [88, 44],
    [50, 88],
    [12, 44],
  ],
  // 4 Esmeralda: corte rectangular-esmeralda
  [
    [28, 14],
    [72, 14],
    [80, 30],
    [72, 86],
    [28, 86],
    [20, 30],
  ],
  // 5 Diamante: brillante alto
  [
    [34, 12],
    [66, 12],
    [90, 40],
    [50, 90],
    [10, 40],
  ],
]

/** Insignia facetada tipo gema (SVG) con degradado propio del nivel. */
export function GemBadge({ level, className = 'h-14 w-14', glow = false }: GemBadgeProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const gradId = `gem-${uid}`
  const outline = FACETS[level.variant] ?? FACETS[0]
  const outlinePoints = outline.map(([x, y]) => `${x},${y}`).join(' ')
  const isDiamond = level.variant === 5

  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      {glow && (
        <span
          aria-hidden
          className="gem-aura absolute inset-0 rounded-full blur-md"
          style={{
            background: `radial-gradient(circle, ${level.accent}55 0%, transparent 68%)`,
          }}
        />
      )}
      <svg viewBox="0 0 100 100" className="relative h-full w-full" role="img" aria-label={`Gema ${level.name}`}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={level.accent} />
            <stop offset="55%" stopColor={level.primary} />
            <stop offset="100%" stopColor={level.primary} />
          </linearGradient>
        </defs>
        <polygon points={outlinePoints} fill={`url(#${gradId})`} stroke={level.primary} strokeWidth="2.5" strokeLinejoin="round" />
        {/* Facetas internas */}
        <path d="M22 40 L78 40 L50 84 Z" fill="rgba(255,255,255,0.16)" />
        <path d="M32 18 L50 40 L68 18" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.6" />
        <path d="M14 42 L50 40 L86 42" fill="none" stroke="rgba(0,0,0,0.18)" strokeWidth="1.4" />
        <path d="M50 40 L50 86" stroke="rgba(255,255,255,0.4)" strokeWidth="1.3" />
        <path d="M28 26 L44 24" stroke="rgba(255,255,255,0.75)" strokeWidth="2.2" strokeLinecap="round" />
        {isDiamond && (
          <path d="M66 14 L70 22 L78 26 L70 30 L66 38 L62 30 L54 26 L62 22 Z" fill="#F3C969" opacity="0.95" />
        )}
        <text
          x="50"
          y="62"
          textAnchor="middle"
          fontSize="17"
          fontWeight="800"
          fill="rgba(255,255,255,0.92)"
          stroke="rgba(0,0,0,0.22)"
          strokeWidth="0.4"
          fontFamily="Merriweather, Georgia, serif"
        >
          {level.level}
        </text>
      </svg>
    </span>
  )
}
