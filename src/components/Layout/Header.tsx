import { BookMarked } from 'lucide-react'

/** Cabecera superior fija con respeto al área segura (notch) de iOS. */
export function Header() {
  return (
    <header className="pt-safe sticky top-0 z-30 bg-[#1c1917] text-stone-100">
      <div className="mx-auto flex h-14 w-full max-w-md items-center justify-between px-5">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-stone-900">
            <BookMarked className="h-5 w-5" strokeWidth={2} />
          </span>
          <span className="font-serif text-xl font-semibold tracking-wide">Hakham</span>
        </div>
        <span className="text-[11px] font-medium tracking-widest text-stone-400 uppercase">
          Lectura diaria
        </span>
      </div>
    </header>
  )
}
