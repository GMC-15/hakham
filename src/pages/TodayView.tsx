import { useState } from 'react'
import { ArrowRight, BookOpen, Check, Flame, Heart, Target } from 'lucide-react'
import { hakhamDB, updateSettings, type BookRecord } from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import {
  computeEffectiveStreak,
  dailyGoal,
  formatDateEs,
  formatTargetDate,
  getTodayEntry,
} from '../lib/reading'
import { parsePassages } from '../lib/passageParser'
import { markDayManual } from '../lib/bibleAutoComplete'
import { todayLocalISO } from '../lib/dates'
import {
  INACTIVITY_MESSAGE,
  shouldShowInactivityAlert,
  type ActivitySnapshot,
} from '../lib/notify'
import type { TabId } from '../components/Layout/BottomNav'
import { PrayerSection } from '../components/PrayerSection'
import { HomeCarousel } from '../components/HomeCarousel'
import { QuickGuideModal } from '../components/QuickGuideModal'

interface TodayViewProps {
  onOpenBook: (bookId: number) => void
  onNavigate: (tab: TabId) => void
  onOpenStructuredBible: (textId: number, bookId?: number, chapter?: number) => void
  onGoToMyBibles: () => void
  startupActivity: ActivitySnapshot | null
}

export function TodayView({
  onOpenBook,
  onNavigate,
  onOpenStructuredBible,
  onGoToMyBibles,
  startupActivity,
}: TodayViewProps) {
  const plan = useLiveQuery(() => hakhamDB.biblePlan.orderBy('id').toArray(), [])
  const books = useLiveQuery(() => hakhamDB.books.orderBy('createdAt').toArray(), [])
  const settings = useLiveQuery(() => hakhamDB.settings.get(1), [])
  const [dismissedLocally, setDismissedLocally] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const rewardsMeta = useLiveQuery(() => hakhamDB.rewardsMeta.toArray(), [])

  const today = plan ? getTodayEntry(plan, settings?.planStartDate ?? null) : undefined
  const graceDates = (() => {
    const row = rewardsMeta?.find((r) => r.key === 'graceDates')
    if (!row) return [] as string[]
    try {
      const parsed = JSON.parse(row.value) as unknown
      return Array.isArray(parsed) ? parsed.filter((d): d is string => typeof d === 'string') : []
    } catch {
      return [] as string[]
    }
  })()
  const streak = plan
    ? computeEffectiveStreak(plan, {
        graceDates,
        lastBibleReadDate: settings?.lastBibleReadDate ?? null,
      })
    : 0
  const completedCount = plan?.filter((d) => d.completed).length ?? 0
  const totalDays = plan?.length ?? 0

  const sortedBooks = [...(books ?? [])].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
  // El libro que se está leyendo actualmente: el último abierto en el lector
  // (guardado al abrirlo). Si sigue sin terminar, siempre manda; si se terminó
  // hoy mismo, Hoy lo sigue mostrando hoy. Después, la heurística habitual.
  const lastOpenedBook = settings?.lastOpenedBookId
    ? sortedBooks.find((b) => b.id === settings.lastOpenedBookId)
    : undefined
  const lastOpenedToday =
    lastOpenedBook !== undefined &&
    settings?.lastOpenedAt &&
    todayLocalISO(new Date(settings.lastOpenedAt)) === todayLocalISO()
  const activeBook: BookRecord | undefined =
    (lastOpenedBook && lastOpenedBook.currentUnit < lastOpenedBook.totalUnits
      ? lastOpenedBook
      : undefined) ??
    (lastOpenedToday ? lastOpenedBook : undefined) ??
    sortedBooks.find((b) => b.category === 'book' && b.currentUnit < b.totalUnits) ??
    sortedBooks.find((b) => b.currentUnit < b.totalUnits) ??
    sortedBooks.find((b) => b.category === 'book') ??
    sortedBooks[0]
  const goal = activeBook ? dailyGoal(activeBook) : null

  const activeBookId = activeBook?.id
  const todayLog = useLiveQuery(
    () =>
      activeBookId !== undefined
        ? hakhamDB.bookDailyLogs.get(`${activeBookId}:${todayLocalISO()}`)
        : Promise.resolve(undefined),
    [activeBookId],
  )

  const toggleToday = async () => {
    if (!today) return
    await markDayManual(today.id, !today.completed)
  }

  /** Leer ahora: abre el pasaje de hoy en la versión activa (estructurada o MD/PDF). */
  const handleLeerAhora = async () => {
    const firstPassage = today ? parsePassages(today.passages)[0] : undefined

    const openFileBible = async (bible: BookRecord) => {
      if (bible.id === undefined) return
      if (
        bible.format === 'md' &&
        Array.isArray(bible.chapters) &&
        bible.chapters.length > 0 &&
        firstPassage
      ) {
        const wanted = firstPassage.bookName.toLowerCase()
        const chapter = bible.chapters.find((c) => {
          const t = c.title.toLowerCase()
          return t.includes(wanted) || wanted.includes(t)
        })
        if (chapter) {
          await hakhamDB.books.update(bible.id, { currentUnit: chapter.page })
        }
      }
      onOpenBook(bible.id)
    }

    // 1) Biblia estructurada activa (settings) o, si no hay activa, la más reciente.
    const settingsRow = await hakhamDB.settings.get(1)
    let textRecord = settingsRow?.activeBibleTextId
      ? await hakhamDB.bibleTexts.get(settingsRow.activeBibleTextId)
      : undefined
    if (!textRecord && settingsRow?.activeBibleBookId) {
      // El usuario eligió explícitamente una Biblia MD/PDF como activa.
      const activeFileBook = await hakhamDB.books.get(settingsRow.activeBibleBookId)
      if (activeFileBook && activeFileBook.category === 'bible') {
        await openFileBible(activeFileBook)
        return
      }
    }
    if (!textRecord) {
      const texts = await hakhamDB.bibleTexts.toArray()
      texts.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
      textRecord = texts[0]
    }
    if (textRecord?.id !== undefined) {
      const hasBook = firstPassage
        ? textRecord.booksIndex.some((b) => b.bookId === firstPassage.bookId)
        : false
      onOpenStructuredBible(
        textRecord.id,
        hasBook && firstPassage ? firstPassage.bookId : 1,
        hasBook && firstPassage ? firstPassage.startChapter : 1,
      )
      return
    }

    // 2) Biblia en MD/PDF: ábrela donde quedó; si es MD con índice, salta al capítulo del pasaje.
    const bibleBooks = await hakhamDB.books.where('category').equals('bible').toArray()
    bibleBooks.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
    const bible = bibleBooks[0]
    if (!bible?.id) {
      onGoToMyBibles()
      return
    }
    await openFileBible(bible)
  }

  const dismissReminder = () => {
    setDismissedLocally(true)
    void updateSettings({ lastReminderDismissedDate: todayLocalISO() })
  }

  if (!plan || !books) {
    return <p className="px-1 py-10 text-center text-sm text-stone-500">Cargando tu día…</p>
  }

  const hasPending = plan.some((d) => !d.completed)
  const showInactivityAlert =
    !dismissedLocally &&
    hasPending &&
    startupActivity !== null &&
    shouldShowInactivityAlert(startupActivity, {
      lastReminderDismissedDate: settings?.lastReminderDismissedDate ?? null,
    })

  return (
    <div className="space-y-4">
      <div className="px-1 pt-1">
        <p className="text-xs font-semibold tracking-widest text-amber-700 uppercase capitalize">
          {formatDateEs()}
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-stone-900">Home</h1>
      </div>

      <HomeCarousel onGuide={() => setShowGuide(true)} externalPaused={showGuide} />

      {showInactivityAlert && (
        <section className="rounded-3xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
          <p className="flex items-start gap-2.5 text-[15px] leading-relaxed font-medium text-amber-950">
            <Heart className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            {INACTIVITY_MESSAGE}
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => void handleLeerAhora()}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1A1513] text-sm font-semibold text-white active:bg-stone-800"
            >
              <BookOpen className="h-5 w-5" />
              Leer ahora
            </button>
            <button
              type="button"
              onClick={dismissReminder}
              className="min-h-12 flex-1 rounded-2xl border-2 border-amber-200 bg-white/60 text-sm font-semibold text-amber-900 active:bg-amber-100"
            >
              Más tarde
            </button>
          </div>
        </section>
      )}

      {/* Lectura bíblica del día */}
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xs font-semibold tracking-widest text-stone-500 uppercase">
            Lectura de hoy
          </h2>
          <span className="flex items-center gap-1.5">
            {todayLocalISO() < '2027-01-01' && (
              <span className="rounded-full bg-[#C59827]/15 px-2.5 py-1 text-[11px] font-bold text-[#8A6D1F]">
                Inicia 1 ene
              </span>
            )}
            {today && (
              <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600">
                {today.dateLabel}
              </span>
            )}
          </span>
        </div>

        <ul className="mt-4 space-y-2">
          {today?.passages.map((passage) => (
            <li
              key={passage}
              className="rounded-2xl bg-[#faf6ee] px-4 py-3 font-serif text-lg leading-snug text-stone-900"
            >
              {passage}
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() => void handleLeerAhora()}
          className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 text-base font-bold text-stone-900 transition-colors active:bg-amber-400"
        >
          <BookOpen className="h-6 w-6" />
          Leer ahora
        </button>

        <button
          type="button"
          onClick={() => void toggleToday()}
          className={`mt-2.5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold transition-colors ${
            today?.completed
              ? 'bg-emerald-700 text-white active:bg-emerald-800'
              : 'border-2 border-stone-200 bg-white text-stone-700 active:bg-stone-100'
          }`}
        >
          <Check className="h-5 w-5" strokeWidth={2.5} />
          {today?.completed ? 'Día completado · tocar para deshacer' : 'Marcar día como completado'}
        </button>

        {!showInactivityAlert && today && !today.completed && (
          <p className="mt-3 text-center text-xs text-stone-400 italic">
            Estás a tiempo para mantener tu constancia hoy.
          </p>
        )}

        <div className="mt-5 flex items-center justify-between text-sm">
          <span className="flex items-center gap-1.5 font-medium text-stone-600">
            <Flame className="h-5 w-5 text-amber-600" />
            Racha: <strong className="text-stone-900">{streak} {streak === 1 ? 'día' : 'días'}</strong>
          </span>
          <span className="text-stone-500">
            {completedCount}/{totalDays} días
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
          <div
            className="h-full rounded-full bg-amber-500 transition-all"
            style={{ width: `${totalDays > 0 ? Math.round((completedCount / totalDays) * 100) : 0}%` }}
          />
        </div>
        {totalDays < 365 && (
          <p className="mt-3 text-xs leading-relaxed text-stone-400">
            Tu plan actual tiene {totalDays} días. Puedes cambiarlo cuando quieras en Biblia →
            Plan Cronológico → «Elige tu plan de lectura».
          </p>
        )}
      </section>

      {/* Libro activo + meta diaria automática */}
      <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xs font-semibold tracking-widest text-stone-500 uppercase">
            Tu libro activo
          </h2>
          {activeBook && (
            <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
              <Target className="h-3.5 w-3.5" />
              Meta diaria
            </span>
          )}
        </div>

        {activeBook && goal ? (
          <>
            <h3 className="mt-3 font-serif text-xl leading-snug font-semibold text-stone-900">
              {activeBook.title}
            </h3>
            <p className="mt-0.5 text-sm text-stone-500">{activeBook.author}</p>

            <div className="mt-4 flex items-end justify-between text-sm">
              <span className="text-stone-600">
                Página {activeBook.currentUnit} de {activeBook.totalUnits}
              </span>
              <span className="font-semibold text-stone-900">
                {activeBook.totalUnits > 0
                  ? Math.round((activeBook.currentUnit / activeBook.totalUnits) * 100)
                  : 0}
                  %
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stone-100">
              <div
                className="h-full rounded-full bg-stone-800 transition-all"
                style={{
                  width: `${
                    activeBook.totalUnits > 0
                      ? (activeBook.currentUnit / activeBook.totalUnits) * 100
                      : 0
                  }%`,
                }}
              />
            </div>

            <p className="mt-4 rounded-2xl bg-[#faf6ee] px-4 py-3 text-sm leading-relaxed text-stone-700">
              {goal.finished ? (
                <>Libro terminado. ¡Buen trabajo! Elige otro libro en la pestaña Libros.</>
              ) : goal.perDay !== null ? (
                <>
                  Lee hoy unas <strong className="text-stone-900">{goal.perDay} páginas</strong>{' '}
                  para llegar a tu meta
                  {activeBook.targetDate ? (
                    <>
                      {' '}
                      del{' '}
                      <strong className="text-stone-900">
                        {formatTargetDate(activeBook.targetDate)}
                      </strong>
                    </>
                  ) : null}
                  . Te {goal.remaining === 1 ? 'queda' : 'quedan'}{' '}
                  <strong className="text-stone-900">{goal.remaining}</strong>.
                </>
              ) : (
                <>
                  Te {goal.remaining === 1 ? 'queda' : 'quedan'}{' '}
                  <strong className="text-stone-900">{goal.remaining} páginas</strong>. Sin fecha
                  meta todavía: define una al importar el próximo libro para ver tu ritmo diario.
                </>
              )}
            </p>

            {todayLog && todayLog.creditedDays >= 1 && !goal.finished && (
              <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                <Check className="h-5 w-5" strokeWidth={2.5} />
                Meta diaria completada hoy
                {todayLog.creditedDays >= 2 &&
                  ` · +${todayLog.creditedDays - 1} día${todayLog.creditedDays - 1 === 1 ? '' : 's'} adelantado${todayLog.creditedDays - 1 === 1 ? '' : 's'}`}
              </p>
            )}

            <button
              type="button"
              disabled={activeBook.id === undefined}
              onClick={() => activeBook.id !== undefined && onOpenBook(activeBook.id)}
              className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-100 text-base font-semibold text-stone-900 transition-colors enabled:active:bg-amber-200 disabled:opacity-50"
            >
              <BookOpen className="h-6 w-6" />
              Continuar lectura
            </button>
          </>
        ) : (
          <>
            <p className="mt-3 text-sm leading-relaxed text-stone-600">
              Aún no tienes libros personales. Ve a Libros para importar el primero y Hakham
              calculará cuánto leer por día según tu fecha meta.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('books')}
              className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] text-base font-semibold text-white active:bg-stone-800"
            >
              Ir a Libros
              <ArrowRight className="h-6 w-6" />
            </button>
          </>
        )}
      </section>

      {/* Pedidos de oración + reunión mensual (debajo de la lectura del día). */}
      <PrayerSection />

      <QuickGuideModal open={showGuide} onClose={() => setShowGuide(false)} />
    </div>
  )
}
