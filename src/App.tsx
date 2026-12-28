import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { CloudOff, RotateCcw, Trash2 } from 'lucide-react'
import { BottomNav, type TabId } from './components/Layout/BottomNav'
import { Header } from './components/Layout/Header'
import { InstallPrompt } from './components/InstallPrompt'
import { ensureSeeded, hakhamDB, updateSettings } from './db/hakhamDB'
import { BibleView, type BibleSubtab } from './pages/BibleView'
import { OnboardingFlow } from './components/OnboardingFlow'
import { SplashScreen } from './components/SplashScreen'
import { useLiveQuery } from './hooks/useLiveQuery'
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
  const settingsRow = useLiveQuery(() => hakhamDB.settings.get(1), [])
  const [bibleImportHint, setBibleImportHint] = useState(false)
  // Splash de arranque: solo en sesión fría (sessionStorage), no al navegar.
  const [splashGone, setSplashGone] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('hakham-splash-shown') === '1'
    } catch {
      return false
    }
  })
  // Rol local: 'user' por defecto; 'admin' solo en sesión (sessionStorage).
  const [role, setRoleState] = useState<RoleMode>(() => getStoredRole())
  const setRole = (mode: RoleMode) => {
    storeRole(mode)
    setRoleState(mode)
  }

  const [dbError, setDbError] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const resetBusy = useRef(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        // ORDEN CRÍTICO: primero leer la actividad PREVIA y calcular los días
        // de ausencia; solo después actualizar lastActiveDate a hoy.
        // Si la BD no abre en 8 s (p. ej. bloqueada por otra pestaña con una
        // versión anterior en iOS), mostramos la pantalla de recuperación en
        // vez de quedarnos en «Cargando» para siempre.
        const openProbe = Promise.race([
          hakhamDB.settings.get(1),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('db-open-timeout')), 8000),
          ),
        ])
        const prev = await openProbe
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

        await ensureSeeded()
        await updateSettings({ lastActiveDate: today })
        if (prev) await trySendInactivityNotification(prev, snapshot)
      } catch {
        if (!cancelled) setDbError(true)
      } finally {
        if (!cancelled) setReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  /** Borrado total de datos locales (último recurso) y reinicio limpio de la PWA. */
  const resetLocalData = async () => {
    if (resetBusy.current) return
    resetBusy.current = true
    try {
      hakhamDB.close()
    } catch {
      // Ya estaba cerrada.
    }
    await new Promise<void>((resolve) => {
      try {
        const del = indexedDB.deleteDatabase('hakham-db')
        del.onsuccess = () => resolve()
        del.onerror = () => resolve()
        del.onblocked = () => resolve()
      } catch {
        resolve()
      }
    })
    try {
      const regs = await navigator.serviceWorker?.getRegistrations()
      if (regs) await Promise.all(regs.map((r) => r.unregister()))
      const cacheKeys = await caches.keys()
      await Promise.all(cacheKeys.map((k) => caches.delete(k)))
    } catch {
      // Sin Service Worker disponible: se recarga igualmente.
    }
    try {
      localStorage.clear()
      sessionStorage.clear()
    } catch {
      // Sin almacenamiento: la recarga continúa.
    }
    window.location.reload()
  }

  const showOnboarding =
    ready &&
    !dbError &&
    settingsRow !== undefined &&
    settingsRow.onboardingCompleted !== true

  const content = showOnboarding ? (
    <OnboardingFlow
      onComplete={() => undefined}
      initialAnnualGoal={settingsRow?.annualBookGoal ?? 5}
      initialActiveTextId={settingsRow?.activeBibleTextId ?? null}
      initialPlanStartDate={settingsRow?.planStartDate ?? null}
      remindersEnabled={settingsRow?.remindersEnabled === true}
    />
  ) : bibleReader !== null ? (
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[#1A1513] text-stone-300">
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
          <div className="flex min-h-dvh items-center justify-center bg-[#1A1513] text-stone-300">
            <p className="text-base">Cargando el lector…</p>
          </div>
        }
      >
        <ReaderView bookId={readerBookId} onBack={() => setReaderBookId(null)} />
      </Suspense>
    ) : (
    <div className="flex min-h-dvh flex-col bg-[#F9F6F0] text-stone-900">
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
      {dbError ? (
        <div className="flex min-h-dvh items-center justify-center bg-[#F9F6F0] px-4 text-stone-900">
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 text-center shadow-sm">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
              <CloudOff className="h-7 w-7" />
            </span>
            <h1 className="mt-4 font-serif text-xl font-semibold">
              Hakham no pudo abrir tus datos locales
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              Puede ocurrir si quedó abierta otra pestaña de Hakham con una versión anterior, si
              el almacenamiento del dispositivo está lleno o si los datos locales se dañaron.
              Cierra las demás pestañas de Hakham y reintenta; si sigue igual, borra los datos
              locales y empezarás de cero (tu plan, libros y Biblias se descargarán de nuevo).
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1513] px-4 text-sm font-semibold text-white active:bg-stone-800"
            >
              <RotateCcw className="h-5 w-5" />
              Reintentar
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirmReset) void resetLocalData()
                else setConfirmReset(true)
              }}
              className={`mt-2.5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold ${
                confirmReset
                  ? 'bg-red-600 text-white active:bg-red-700'
                  : 'border-2 border-red-200 bg-red-50 text-red-700 active:bg-red-100'
              }`}
            >
              <Trash2 className="h-5 w-5" />
              {confirmReset
                ? 'Confirmar: borrar todo y reiniciar'
                : 'Borrar datos locales y empezar de cero'}
            </button>
          </div>
        </div>
      ) : (
        content
      )}
      {!splashGone && (
        <SplashScreen
          ready={ready}
          onExited={() => {
            try {
              sessionStorage.setItem('hakham-splash-shown', '1')
            } catch {
              // Sin sessionStorage: el estado en memoria evita repetirlo en esta sesión.
            }
            setSplashGone(true)
          }}
        />
      )}
    </AppRoleContext.Provider>
  )
}
