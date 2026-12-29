import { BookOpen, HeartHandshake, Sparkles } from 'lucide-react'

const PHILOSOPHY = [
  {
    Icon: BookOpen,
    title: 'La Palabra primero',
    text: 'Todo está diseñado para llevarte al texto bíblico sin distracciones.',
  },
  {
    Icon: HeartHandshake,
    title: 'Constancia en comunidad',
    text: 'Avanzar juntos cada día, celebrando hábitos saludables sin presiones.',
  },
  {
    Icon: Sparkles,
    title: 'Sencillez y cuidado',
    text: 'Un espacio limpio, respetuoso de tu ritmo y de tu privacidad.',
  },
]

/** Tarjeta editorial «Sobre nosotros» + «Filosofía» en Progreso. */
export function AboutSection() {
  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
      <h2 className="font-serif text-lg font-semibold text-stone-900">Sobre nosotros</h2>
      <p className="mt-1 text-sm leading-relaxed text-stone-600">
        Hakham nació para acompañar la lectura bíblica diaria de forma sencilla, ordenada y sin
        ruido digital.
      </p>

      <h3 className="mt-5 font-serif text-base font-semibold text-stone-900">Filosofía</h3>
      <ul className="mt-3 space-y-3">
        {PHILOSOPHY.map(({ Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F9F6F0]">
              <Icon className="h-4.5 w-4.5 text-[#E99313]" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-stone-900">{title}</span>
              <span className="mt-0.5 block text-sm leading-relaxed text-stone-500">{text}</span>
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-5 border-t border-stone-100 pt-4 text-sm text-stone-600">
        <span className="font-serif font-semibold text-stone-900">Hakham · חכם</span> — sabiduría
        práctica para la vida diaria.
      </p>
    </section>
  )
}
