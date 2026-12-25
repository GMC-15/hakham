import { BookOpen, CalendarDays, Library, TrendingUp } from 'lucide-react'

export type TabId = 'today' | 'bible' | 'books' | 'progress'

const TABS: Array<{ id: TabId; label: string; Icon: typeof BookOpen }> = [
  { id: 'today', label: 'Hoy', Icon: CalendarDays },
  { id: 'bible', label: 'Biblia', Icon: BookOpen },
  { id: 'books', label: 'Libros', Icon: Library },
  { id: 'progress', label: 'Progreso', Icon: TrendingUp },
]

interface BottomNavProps {
  active: TabId
  onChange: (tab: TabId) => void
}

/** Barra de navegación inferior fija, mobile-first, con área segura de iOS. */
export function BottomNav({ active, onChange }: BottomNavProps) {
  return (
    <nav
      className="pb-safe fixed inset-x-0 bottom-0 z-40 bg-[#1c1917]/95 shadow-[0_-1px_0_0_rgba(255,255,255,0.08)] backdrop-blur"
      aria-label="Navegación principal"
    >
      <div className="mx-auto flex w-full max-w-md">
        {TABS.map(({ id, label, Icon }) => {
          const isActive = active === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-16 flex-1 flex-col items-center justify-center gap-1 px-2 pt-2 text-[11px] font-medium transition-colors ${
                isActive ? 'text-amber-100' : 'text-stone-400 active:text-stone-200'
              }`}
            >
              <span
                aria-hidden
                className={`absolute top-0 h-0.5 w-8 rounded-full transition-opacity ${
                  isActive ? 'bg-amber-200 opacity-100' : 'opacity-0'
                }`}
              />
              <Icon className="h-6 w-6" strokeWidth={isActive ? 2.2 : 1.8} />
              {label}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
