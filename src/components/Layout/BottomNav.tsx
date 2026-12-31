import { BookOpen, Home, Library, TrendingUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export type TabId = 'today' | 'bible' | 'books' | 'progress'

interface BottomNavProps {
  active: TabId
  onChange: (tab: TabId) => void
}

/** Barra de navegación inferior fija, mobile-first, con área segura de iOS. */
export function BottomNav({ active, onChange }: BottomNavProps) {
  const { t } = useTranslation()
  const tabs: Array<{ id: TabId; label: string; Icon: typeof BookOpen }> = [
    { id: 'today', label: t('nav.home'), Icon: Home },
    { id: 'bible', label: t('nav.bible'), Icon: BookOpen },
    { id: 'books', label: t('nav.books'), Icon: Library },
    { id: 'progress', label: t('nav.progress'), Icon: TrendingUp },
  ]

  return (
    <nav
      className="pb-safe fixed inset-x-0 bottom-0 z-40 bg-[#1A1513]/95 shadow-[0_-1px_0_0_rgba(255,255,255,0.08)] backdrop-blur"
      aria-label="Navegación principal"
    >
      <div className="mx-auto flex w-full max-w-md">
        {tabs.map(({ id, label, Icon }) => {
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
