import { useState } from 'react'
import { Share2, X } from 'lucide-react'
import type { LevelDef } from '../data/levels'
import {
  shareLevelCard,
  type LevelCardBgKey,
  type LevelCardFormat,
} from '../lib/levelCard'
import { GemBadge } from './GemBadge'
import { LevelCardOptionsPicker } from './LevelShareModal'

interface LevelUpModalProps {
  level: LevelDef
  totalPoints: number
  streak: number
  onClose: () => void
}

/** Celebración breve al subir de nivel, con tarjeta PNG compartible. */
export function LevelUpModal({ level, totalPoints, streak, onClose }: LevelUpModalProps) {
  const [bg, setBg] = useState<LevelCardBgKey>('espresso')
  const [format, setFormat] = useState<LevelCardFormat>('square')
  const handleShare = async () => {
    await shareLevelCard({ level, totalPoints, streak }, { bg, format }).catch(
      () => undefined,
    )
  }

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end justify-center bg-[#1A1513]/70 px-4 pb-6 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={`Nuevo nivel ${level.name}`}
      onClick={onClose}
    >
      <div
        className="level-up-in w-full max-w-md rounded-3xl bg-[#1A1513] p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <span className="w-10" aria-hidden />
          <div className="relative">
            <span
              aria-hidden
              className="absolute inset-0 -m-6 rounded-full"
              style={{
                background: `radial-gradient(circle, ${level.accent}40 0%, transparent 65%)`,
              }}
            />
            <GemBadge level={level} glow className="relative h-28 w-28" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar celebración"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-stone-300 active:bg-stone-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-xs font-bold tracking-[0.3em] text-[#E99313] uppercase">
          Nuevo nivel
        </p>
        <h2 className="mt-1 font-serif text-4xl font-semibold text-[#F9F6F0]">{level.name}</h2>
        <p className="mt-2 text-sm text-stone-300">
          {totalPoints.toLocaleString('es-ES')} pts · Racha {streak}{' '}
          {streak === 1 ? 'día' : 'días'}
        </p>

        <div className="mt-5 text-left">
          <LevelCardOptionsPicker
            bg={bg}
            onBg={setBg}
            format={format}
            onFormat={setFormat}
            variant="dark"
          />
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#E99313] px-4 text-base font-bold text-[#1A1513] active:opacity-85"
          >
            <Share2 className="h-5 w-5" />
            Compartir
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[52px] flex-1 rounded-2xl border-2 border-stone-600 px-4 text-base font-semibold text-white active:bg-stone-800"
          >
            Continuar
          </button>
        </div>
      </div>
    </div>
  )
}
