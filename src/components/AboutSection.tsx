import { BookOpen, HeartHandshake, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const PHILOSOPHY = [
  {
    Icon: BookOpen,
    titleKey: 'p1t',
    textKey: 'p1x',
  },
  {
    Icon: HeartHandshake,
    titleKey: 'p2t',
    textKey: 'p2x',
  },
  {
    Icon: Sparkles,
    titleKey: 'p3t',
    textKey: 'p3x',
  },
]

/** Tarjeta editorial «Sobre nosotros» + «Filosofía» en Progreso. */
export function AboutSection() {
  const { t } = useTranslation()
  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
      <h2 className="font-serif text-lg font-semibold text-stone-900">{t('about.title')}</h2>
      <p className="mt-1 text-sm leading-relaxed text-stone-600">
        {t('about.text')}
      </p>

      <h3 className="mt-5 font-serif text-base font-semibold text-stone-900">{t('about.philosophy')}</h3>
      <ul className="mt-3 space-y-3">
        {PHILOSOPHY.map(({ Icon, titleKey, textKey }) => (
          <li key={titleKey} className="flex gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F9F6F0]">
              <Icon className="h-4.5 w-4.5 text-[#E99313]" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-stone-900">{t(`about.${titleKey}`)}</span>
              <span className="mt-0.5 block text-sm leading-relaxed text-stone-500">{t(`about.${textKey}`)}</span>
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-5 border-t border-stone-100 pt-4 text-sm text-stone-600">
        <span className="font-serif font-semibold text-stone-900">Hakham · חכם</span> — {t('about.line')}
      </p>
    </section>
  )
}
