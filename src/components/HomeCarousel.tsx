import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'
import {
  Bookmark,
  BookmarkCheck,
  HeartHandshake,
  NotebookPen,
  Send,
  Share2,
  Video,
  X,
} from 'lucide-react'
import { hakhamDB } from '../db/hakhamDB'
import { useLiveQuery } from '../hooks/useLiveQuery'
import { levelForPoints } from '../data/levels'
import { removeVersesFromHighlights, saveHighlight } from '../lib/highlights'
import { resolveDailyVerse, type DailyVerseResolved } from '../lib/dailyVerse'
import { awardNote } from '../services/rewards'
import {
  MEETING_UPDATED_EVENT,
  computeMeetingWindow,
  fetchMeeting,
  getCachedMeeting,
  type MeetingWindow,
} from '../services/prayerMeeting'
import { useBodyScrollLock, useEscapeKey } from '../lib/modalHooks'
import { formatDateTime } from '../i18n/format'
import { LevelStatusCard } from './LevelStatusCard'
import { ActiveChallengeCard } from './ActiveChallengeCard'
import { VerseShareModal } from './VerseShareModal'

const SLIDE_COUNT = 4
const AUTOROTATE_MS = 6500

function VerseSlide({ onOverlayChange }: { onOverlayChange: (open: boolean) => void }) {
  const { t } = useTranslation()
  const [verse, setVerse] = useState<DailyVerseResolved | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [reflectOpen, setReflectOpen] = useState(false)
  const [reflectText, setReflectText] = useState('')
  const [shareOpen, setShareOpen] = useState(false)

  useBodyScrollLock(reflectOpen)
  useEscapeKey(reflectOpen, () => setReflectOpen(false))

  const { i18n: i18nInstance } = useTranslation()
  const lang = i18nInstance.resolvedLanguage ?? 'es'

  useEffect(() => {
    let cancelled = false
    void resolveDailyVerse().then((v) => {
      if (!cancelled) setVerse(v)
    })
    return () => {
      cancelled = true
    }
  }, [lang])

  // Al cambiar de idioma, descartar el versículo anterior para nunca mostrar
  // la tarjeta/modal en el idioma anterior (p. ej. inglés) tras pasar a ES.
  const [verseLang, setVerseLang] = useState(lang)
  if (verseLang !== lang) {
    setVerseLang(lang)
    setVerse(null)
  }

  useEffect(() => {
    onOverlayChange(reflectOpen || shareOpen)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reflectOpen, shareOpen])

  const highlights = useLiveQuery(
    () =>
      verse
        ? hakhamDB.bibleHighlights
            .where('[bookId+chapter]')
            .equals([verse.bookId, verse.chapter])
            .toArray()
        : Promise.resolve(undefined),
    [verse?.bookId, verse?.chapter],
  )
  const savedEntry = (highlights ?? []).find((h) => h.verses.includes(verse?.verse ?? -1))
  const saved = savedEntry !== undefined

  const toggleSave = async () => {
    if (!verse) return
    if (saved) {
      await removeVersesFromHighlights(verse.bookId, verse.chapter, [verse.verse])
    } else {
      await saveHighlight({
        bookId: verse.bookId,
        bookName: verse.bookName,
        chapter: verse.chapter,
        verses: [verse.verse],
        text: verse.text,
        versionId: verse.versionId,
        versionShortName: verse.versionShortName,
        color: 'amber',
      })
    }
  }

  const openReflect = () => {
    setReflectText(savedEntry?.note ?? '')
    setReflectOpen(true)
  }

  const saveReflection = async () => {
    if (!verse) return
    await saveHighlight({
      bookId: verse.bookId,
      bookName: verse.bookName,
      chapter: verse.chapter,
      verses: [verse.verse],
      text: verse.text,
      versionId: verse.versionId,
      versionShortName: verse.versionShortName,
      color: savedEntry?.color ?? 'amber',
      note: reflectText,
    })
    if (reflectText.trim().length > 0) {
      await awardNote().catch(() => undefined)
    }
    setReflectOpen(false)
  }

  return (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="min-h-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold tracking-widest text-[#C59827] uppercase">
            {t('verse.label')}
          </p>
          {verse && (
            <span className="rounded-full bg-[#1A1513]/5 px-2 py-0.5 text-[10px] font-bold text-stone-600">
              {verse.versionShortName}
            </span>
          )}
        </div>
        {verse ? (
          <>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="mt-1.5 block w-full text-left"
            >
              <span
                className={`font-serif text-[16px] leading-snug text-[#1A1513] ${
                  expanded ? '' : 'line-clamp-4'
                }`}
              >
                «{verse.text}»
              </span>
            </button>
            <p className="mt-1 text-xs font-bold text-[#8A6D1F]">
              {verse.referenceLabel}
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-stone-500">{t('verse.loading')}</p>
        )}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          disabled={!verse}
          onClick={() => void toggleSave()}
          aria-pressed={saved}
          className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold ${
            saved
              ? 'bg-[#1A1513] text-white'
              : 'border-2 border-[#C59827]/60 text-[#1A1513] active:bg-[#C59827]/10'
          } disabled:opacity-40`}
        >
          {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          {saved ? t('verse.saved') : t('verse.save')}
        </button>
        <button
          type="button"
          disabled={!verse}
          onClick={openReflect}
          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[#1A1513]/70 px-3 text-sm font-bold text-[#1A1513] active:bg-[#1A1513]/5 disabled:opacity-40"
        >
          <NotebookPen className="h-4 w-4" />
          {t('verse.reflect')}
        </button>
        <button
          type="button"
          disabled={!verse}
          onClick={() => setShareOpen(true)}
          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1A1513] px-3 text-sm font-bold text-white active:bg-stone-800 disabled:opacity-40"
        >
          <Share2 className="h-4 w-4" />
          {t('common.share')}
        </button>
      </div>

      {reflectOpen &&
        verse &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end justify-center bg-[#1A1513]/70 px-4 backdrop-blur-[2px] sm:items-center"
            style={{
              paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)',
              paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)',
            }}
            role="dialog"
            aria-modal="true"
            aria-label={t('verse.reflect')}
            onClick={() => setReflectOpen(false)}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            <div
              className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-semibold text-stone-900">{t('verse.reflectTitle')}</h3>
              <button
                type="button"
                onClick={() => setReflectOpen(false)}
                aria-label={t('verse.closeReflect')}
                className="flex h-10 w-10 items-center justify-center rounded-full text-stone-500 active:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 font-serif text-[15px] leading-relaxed text-stone-800">
              «{verse.text}»
            </p>
            <p className="mt-1 text-xs font-bold text-[#8A6D1F]">{verse.referenceLabel}</p>
            <div className="mt-3">
              <div className="flex items-baseline justify-between gap-3">
                <label
                  htmlFor="verse-reflection"
                  className="text-xs font-semibold tracking-wide text-stone-500 uppercase"
                >
                  {t('verse.yourReflection')}
                </label>
                <span className="text-xs text-stone-400 tabular-nums">
                  {reflectText.length}/1000
                </span>
              </div>
              <textarea
                id="verse-reflection"
                value={reflectText}
                onChange={(e) => setReflectText(e.target.value.slice(0, 1000))}
                maxLength={1000}
                rows={4}
                autoFocus
                className="mt-1.5 w-full resize-y rounded-xl border border-stone-200 bg-[#F9F6F0] px-3.5 py-3 text-base leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-[#E99313] focus:ring-2 focus:ring-[#E99313]/30 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => void saveReflection()}
              className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-[#1A1513] px-4 text-base font-semibold text-white active:bg-stone-800"
            >
              {t('common.save')}
            </button>
            </div>
          </div>,
          document.body,
        )}

      {shareOpen && verse && (
        <VerseShareModal
          data={{
            text: verse.text,
            referenceLabel: verse.referenceLabel,
            versionLabel: verse.versionShortName,
          }}
          onClose={() => setShareOpen(false)}
          onShareStateChange={setShareOpen}
        />
      )}
    </div>
  )
}

function PrayerSlide() {
  const { t } = useTranslation()
  const [meeting, setMeeting] = useState<MeetingWindow>(() =>
    computeMeetingWindow(getCachedMeeting()),
  )
  const pendingCount = useLiveQuery(
    () => hakhamDB.prayerOutbox.where('status').equals('pending').count(),
    [],
  )

  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      if (!cancelled) setMeeting(computeMeetingWindow(getCachedMeeting()))
    }
    window.addEventListener(MEETING_UPDATED_EVENT, refresh)
    void fetchMeeting().then((m) => {
      if (!cancelled) setMeeting(m)
    })
    return () => {
      cancelled = true
      window.removeEventListener(MEETING_UPDATED_EVENT, refresh)
    }
  }, [])

  const goToPrayerForm = () => {
    const section = document.getElementById('oracion')
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.setTimeout(() => {
      document.getElementById('prayer-name')?.focus({ preventScroll: true })
    }, 450)
  }

  return (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <h3 className="flex items-center gap-1.5 font-serif text-lg font-semibold text-[#F9F6F0]">
          <HeartHandshake className="h-4 w-4 text-[#E99313]" />
          {t('carousel.prayer')}
        </h3>
        {meeting.showMeetingCard && meeting.startsAt ? (
          <div className="mt-2">
            <p className="text-xs font-bold tracking-wide text-[#E99313] uppercase">
              {t('meeting.title')}
            </p>
            <p className="mt-0.5 text-sm text-stone-200">
              {formatDateTime(new Date(meeting.startsAt))}
            </p>
            {meeting.meetUrl && (
              <a
                href={meeting.meetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2.5 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#E99313] px-3 text-sm font-bold text-[#16221E] active:opacity-85"
              >
                <Video className="h-4 w-4" />
                {t('meeting.join')}
              </a>
            )}
          </div>
        ) : (
          <p className="mt-1 text-xs text-stone-400">{t('meeting.title')}</p>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={goToPrayerForm}
          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E99313] px-3 text-sm font-bold text-[#16221E] active:opacity-85"
        >
          <Send className="h-4 w-4" />
          {t('prayer.sendRequest')}
        </button>
        {pendingCount !== undefined && pendingCount > 0 && (
          <span className="rounded-full bg-white/10 px-2.5 py-1.5 text-xs font-bold text-stone-100">
            {t('prayer.pendingShort', { count: pendingCount })}
          </span>
        )}
      </div>
    </div>
  )
}

interface HomeCarouselProps {
  onGuide?: () => void
  /** Pausa externa (p. ej. Guía rápida abierta). */
  externalPaused?: boolean
}

/** Carrusel de Home: estatus, challenge, versículo del día y oración. */
export function HomeCarousel({ onGuide, externalPaused = false }: HomeCarouselProps) {
  const { t } = useTranslation()
  const [index, setIndex] = useState(0)
  const [hoverPaused, setHoverPaused] = useState(false)
  const [focusPaused, setFocusPaused] = useState(false)
  const [touching, setTouching] = useState(false)
  const [overlayOpen, setOverlayOpen] = useState(false)
  const [hidden, setHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
  )
  const [reduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const touchStartX = useRef<number | null>(null)

  const events = useLiveQuery(() => hakhamDB.rewardEvents.toArray(), [])
  const totalPoints = (events ?? []).reduce((sum, e) => sum + e.points, 0)
  const level = levelForPoints(totalPoints).level

  useEffect(() => {
    const onVisibility = () => setHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const paused = hoverPaused || focusPaused || touching || overlayOpen || externalPaused || hidden

  useEffect(() => {
    if (paused || reduced) return
    const timer = window.setTimeout(() => {
      setIndex((i) => (i + 1) % SLIDE_COUNT)
    }, AUTOROTATE_MS)
    return () => window.clearTimeout(timer)
  }, [paused, reduced, index])

  const goTo = (i: number) => setIndex(((i % SLIDE_COUNT) + SLIDE_COUNT) % SLIDE_COUNT)

  const slides: Array<{ key: string; label: string; node: React.ReactNode; style: React.CSSProperties }> = [
    {
      key: 'estatus',
      label: t('carousel.status'),
      node: (
        <LevelStatusCard
          variant="carousel"
          onGuide={onGuide}
          onOverlayOpen={setOverlayOpen}
        />
      ),
      style: {
        backgroundColor: '#1A1513',
        backgroundImage: `radial-gradient(circle at 18% 0%, ${level.accent}30 0%, transparent 58%)`,
      },
    },
    {
      key: 'challenge',
      label: t('challenge.title'),
      node: <ActiveChallengeCard variant="carousel" onOverlayOpen={setOverlayOpen} />,
      style: { background: 'linear-gradient(135deg, #2D2117 0%, #3E2D1F 100%)' },
    },
    {
      key: 'versiculo',
      label: t('verse.label'),
      node: <VerseSlide onOverlayChange={setOverlayOpen} />,
      style: { backgroundColor: '#F6F1E7' },
    },
    {
      key: 'oracion',
      label: t('carousel.prayer'),
      node: <PrayerSlide />,
      style: { backgroundColor: '#16221E' },
    },
  ]

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') goTo(index - 1)
      else if (e.key === 'ArrowRight') goTo(index + 1)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
    // Solo re-suscribe al cambiar la diapositiva actual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index])

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label={t('carousel.label')}
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onFocus={() => setFocusPaused(true)}
      onBlur={() => setFocusPaused(false)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null
        setTouching(true)
      }}
      onTouchEnd={(e) => {
        setTouching(false)
        if (touchStartX.current === null) return
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current
        touchStartX.current = null
        if (dx <= -40) goTo(index + 1)
        else if (dx >= 40) goTo(index - 1)
      }}
      onTouchCancel={() => {
        setTouching(false)
        touchStartX.current = null
      }}
    >
      <div className="relative h-[248px] overflow-hidden rounded-3xl shadow-sm">
        <div
          className={`flex h-full ${reduced ? 'transition-none' : 'transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'}`}
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {slides.map((slide, i) => (
            <div
              key={slide.key}
              role="group"
              aria-roledescription="slide"
              aria-label={t('carousel.slideOf', { current: i + 1, total: SLIDE_COUNT, label: slide.label })}
              aria-hidden={i !== index}
              inert={i !== index}
              className="h-full min-w-full"
              style={slide.style}
            >
              {slide.node}
            </div>
          ))}
        </div>

        {/* Zonas táctiles invisibles en los bordes (sin flechas visibles).
            pointer-events solo en el borde: no bloquea botones internos,
            que viven dentro del padding de cada tarjeta. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-7"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-7"
        />
        <button
          type="button"
          onClick={() => goTo(index - 1)}
          aria-label={t('carousel.previous')}
          className="absolute inset-y-0 left-0 z-20 w-7 bg-transparent opacity-0 focus-visible:opacity-100"
        />
        <button
          type="button"
          onClick={() => goTo(index + 1)}
          aria-label={t('carousel.next')}
          className="absolute inset-y-0 right-0 z-20 w-7 bg-transparent opacity-0 focus-visible:opacity-100"
        />
      </div>

      <div className="mt-2.5 flex justify-center gap-1.5">
        {slides.map((slide, i) => (
          <button
            key={slide.key}
            type="button"
            onClick={() => goTo(i)}
            aria-label={t('carousel.goTo', { label: slide.label })}
            aria-current={i === index ? 'true' : undefined}
            className={`h-2.5 rounded-full transition-all ${
              i === index ? 'w-6 bg-[#C59827]' : 'w-2.5 bg-stone-300 active:bg-stone-400'
            }`}
          />
        ))}
      </div>
    </section>
  )
}
