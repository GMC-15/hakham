import { lazy, Suspense, useEffect, useState } from 'react'
import { BottomNav, type TabId } from './components/Layout/BottomNav'
import { Header } from './components/Layout/Header'
import { InstallPrompt } from './components/InstallPrompt'
import { ensureSeeded, hakhamDB, updateSettings } from './db/hakhamDB'
import { BibleView, type BibleSubtab } from './pages/BibleView'
import { BooksView } from './pages/BooksView'
import { ProgressView } from './pages/ProgressView'
import { TodayView } from './pages/TodayView'
import { daysBetweenLocalISO, todayLocalISO } from './lib/dates'
import {
  trySendInactivityNotification,
  type ActivitySnapshot,
} from './lib/notify'
import {
  AppRoleContext,
  getStoredRole,
  storeRole,
  type RoleMode,
} from './utils/roleMode'

// El lector (marked + pdf.js) se carga solo al abrir un libro: arranque móvil más ligero.
const ReaderView = lazy(() =>
  import('./pages/ReaderView').then((m) => ({ default: m.ReaderView })),
)
// Lector de Biblias estructuradas (versículos seleccionables/resaltables).
const BibleReaderView = lazy(() =>
  import('./pages/BibleReaderView').then((m) => ({ default: m.BibleReaderView })),
)

export default function App() {
  const [tab, setTab] = useState<TabId>('today')
  const [readerBookId, setReaderBookId] = useState<number | null>(null)
  const [bibleReader, setBibleReader] = useState<{
    textId: number
    bookId?: number
    chapter?: number
  } | null>(null)
  const [ready, setReady] = useState(false)
  const [startupActivity, setStartupActivity] = useState<ActivitySnapshot | null>(null)
  const [bibleSubtab, setBibleSubtab] = useState<BibleSubtab>('plan')
  const [bibleImportHint, setBibleImportHint] = useState(false)
  // Rol local: 'user' por defecto; 'admin' solo en sesión (sessionStorage).
  const [role, setRoleState] = useState<RoleMode>(() => getStoredRole())
  const setRole = (mode: RoleMode) => {
    storeRole(mode)
    setRoleState(mode)
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      // ORDEN CRÍTICO: primero leer la actividad PREVIA y calcular los días
      // de ausencia; solo después actualizar lastActiveDate a hoy.
      const prev = await hakhamDB.settings.get(1).catch(() => undefined)
      const today = todayLocalISO()
      const snapshot: ActivitySnapshot = {
        daysSinceActive: prev?.lastActiveDate
          ? daysBetweenLocalISO(prev.lastActiveDate, today)
          : null,
        daysSinceBibleRead: prev?.lastBibleReadDate
          ? daysBetweenLocalISO(prev.lastBibleReadDate, today)
          : null,
      }
      if (!cancelled) setStartupActivity(snapshot)

      await ensureSeeded().catch(() => undefined)
      await updateSettings({ lastActiveDate: today }).catch(() => undefined)
      if (prev) await trySendInactivityNotification(prev, snapshot)

      if (!cancelled) setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const content =
    bibleReader !== null ? (
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[#1c1917] text-stone-300">
            <p className="text-base">Cargando la Biblia…</p>
          </div>
        }
      >
        <BibleReaderView
          key={`${bibleReader.textId}:${bibleReader.bookId ?? 1}:${bibleReader.chapter ?? 1}`}
          textId={bibleReader.textId}
          initialBookId={bibleReader.bookId}
          initialChapter={bibleReader.chapter}
          onBack={() => setBibleReader(null)}
        />
      </Suspense>
    ) : readerBookId !== null ? (
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[#1c1917] text-stone-300">
            <p className="text-base">Cargando el lector…</p>
          </div>
        }
      >
        <ReaderView bookId={readerBookId} onBack={() => setReaderBookId(null)} />
      </Suspense>
    ) : (
    <div className="flex min-h-dvh flex-col bg-[#fafaf9] text-stone-900">
      <Header />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-5 pb-36">
        {!ready ? (
          <p className="py-16 text-center text-sm text-stone-500">Preparando Hakham…</p>
        ) : tab === 'today' ? (
          <TodayView
            onOpenBook={setReaderBookId}
            onNavigate={setTab}
            onOpenStructuredBible={(textId, bookId, chapter) =>
              setBibleReader({ textId, bookId, chapter })
            }
            onGoToMyBibles={() => {
              setBibleImportHint(true)
              setBibleSubtab('bibles')
              setTab('bible')
            }}
            startupActivity={startupActivity}
          />
        ) : tab === 'bible' ? (
          <BibleView
            onOpenBook={setReaderBookId}
            onNavigate={setTab}
            onOpenStructuredBible={(textId, bookId, chapter) =>
              setBibleReader({ textId, bookId, chapter })
            }
            subtab={bibleSubtab}
            onSubtabChange={setBibleSubtab}
            importHint={bibleImportHint}
            onCloseImportHint={() => setBibleImportHint(false)}
          />
        ) : tab === 'books' ? (
          <BooksView onOpenBook={setReaderBookId} />
        ) : (
          <ProgressView />
        )}
      </main>
      <InstallPrompt />
      <BottomNav active={tab} onChange={setTab} />
    </div>
    )

  return (
    <AppRoleContext.Provider value={{ role, isAdmin: role === 'admin', setRole }}>
      {content}
    </AppRoleContext.Provider>
  )
}
