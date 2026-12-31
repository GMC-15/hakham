import { useEffect, useState } from 'react'
import { Bell, BellOff, Video, X } from 'lucide-react'
import { hakhamDB, updateSettings } from '../../db/hakhamDB'
import { useLiveQuery } from '../../hooks/useLiveQuery'
import { useRoleMode } from '../../utils/roleMode'
import { enableReminders } from '../../lib/notify'
import {
  MEETING_REMINDER_MESSAGE,
  MEETING_UPDATED_EVENT,
  computeMeetingWindow,
  fetchMeeting,
  getCachedMeeting,
  maybeNotifyMeeting,
  type MeetingWindow,
} from '../../services/prayerMeeting'
import { ReadingAlarmSettings } from '../ReadingAlarmSettings'

interface HeaderProps {
  /** Navega a Home y enfoca la tarjeta de la reunión mensual. */
  onGoHome?: () => void
}

/** Cabecera superior fija con respeto al área segura (notch) de iOS. */
export function Header({ onGoHome }: HeaderProps) {
  const { isAdmin } = useRoleMode()
  const settings = useLiveQuery(() => hakhamDB.settings.get(1), [])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [meeting, setMeeting] = useState<MeetingWindow>(() =>
    computeMeetingWindow(getCachedMeeting()),
  )

  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      if (!cancelled) setMeeting(computeMeetingWindow(getCachedMeeting()))
    }
    window.addEventListener(MEETING_UPDATED_EVENT, refresh)
    void fetchMeeting().then((m) => {
      if (!cancelled) setMeeting(m)
      void maybeNotifyMeeting()
    })
    return () => {
      cancelled = true
      window.removeEventListener(MEETING_UPDATED_EVENT, refresh)
    }
  }, [])
  const enabled = settings?.remindersEnabled === true

  const toggleReminders = async () => {
    if (busy) return
    if (enabled) {
      await updateSettings({ remindersEnabled: false })
      setStatusMsg(
        'Recordatorios desactivados. El aviso dentro de la app seguirá funcionando si pasas 2 días sin leer.',
      )
      return
    }
    setBusy(true)
    try {
      setStatusMsg(await enableReminders())
    } finally {
      setBusy(false)
    }
  }

  return (
    <header className="pt-safe sticky top-0 z-30 bg-[#1A1513] text-stone-100">
      <div className="mx-auto flex h-14 w-full max-w-md items-center justify-between px-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F9F6F0] p-1">
            <img src="/logo.png" alt="" className="h-full w-full object-contain" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-serif text-lg font-bold tracking-[0.22em]">HAKHAM</span>
            <span className="mt-1 hidden text-[8px] font-medium tracking-[0.32em] text-amber-200/70 min-[400px]:block">
              SABIDURÍA DIARIA
            </span>
          </span>
          {isAdmin && (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold tracking-widest text-stone-900">
              ADMIN
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="hidden text-[11px] font-medium tracking-widest text-stone-400 uppercase min-[400px]:block">
            Lectura diaria
          </span>
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={
                enabled
                  ? 'Recordatorios de lectura activados: abrir ajustes'
                  : 'Activar recordatorios de lectura'
              }
              className="relative flex h-11 w-11 items-center justify-center rounded-full text-stone-200 active:bg-stone-800"
            >
              {enabled ? (
                <Bell className="h-5 w-5 text-amber-300" />
              ) : (
                <BellOff className="h-5 w-5 text-stone-400" />
              )}
              {(enabled || meeting.reminderActive) && (
                <span
                  aria-hidden
                  className={`absolute top-2 right-2.5 rounded-full ${
                    meeting.reminderActive
                      ? 'h-2.5 w-2.5 bg-[#E99313] ring-2 ring-[#1A1513]'
                      : 'h-2 w-2 bg-amber-400'
                  }`}
                />
              )}
            </button>

            {open && (
              <>
                <button
                  type="button"
                  aria-hidden
                  tabIndex={-1}
                  className="fixed inset-0 z-40 cursor-default bg-transparent"
                  onClick={() => setOpen(false)}
                />
                <div
                  className="absolute top-[calc(100%+8px)] right-0 z-50 max-h-[calc(100dvh-6rem)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-3xl bg-white p-4 text-stone-900 shadow-2xl"
                  role="dialog"
                  aria-label="Recordatorios de lectura"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-serif text-base font-semibold">Recordatorios de lectura</h2>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      aria-label="Cerrar recordatorios"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-stone-500 active:bg-stone-100"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  {meeting.reminderActive && (
                    <div className="mt-2 rounded-2xl border border-[#E99313]/40 bg-[#F9F6F0] p-3">
                      <p className="text-sm leading-snug text-stone-800">
                        {MEETING_REMINDER_MESSAGE}
                      </p>
                      {onGoHome && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false)
                            onGoHome()
                          }}
                          className="mt-2 flex min-h-11 w-full items-center justify-center rounded-xl border-2 border-[#1A1513] px-3 text-sm font-semibold text-stone-900 active:bg-white"
                        >
                          Ver reunión mensual
                        </button>
                      )}
                      {meeting.showMeetingCard && meeting.meetUrl && (
                        <a
                          href={meeting.meetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#1A1513] px-3 text-sm font-semibold text-white active:bg-stone-800"
                        >
                          <Video className="h-4 w-4 text-[#E99313]" />
                          Unirse por Google Meet
                        </a>
                      )}
                    </div>
                  )}

                  <ReadingAlarmSettings />

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    disabled={busy}
                    onClick={() => void toggleReminders()}
                    className="mt-2 flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl px-1 text-left text-base font-medium disabled:opacity-50"
                  >
                    Recordatorios de lectura
                    <span
                      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                        enabled ? 'bg-amber-600' : 'bg-stone-300'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
                          enabled ? 'left-[22px]' : 'left-0.5'
                        }`}
                      />
                    </span>
                  </button>

                  <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500">
                    Si pasas 2 o más días sin abrir la app o sin leer la Biblia, te avisaremos
                    (máx. 1 vez al día). Sin servidor: el aviso dentro de la app siempre
                    funciona; las notificaciones con la app cerrada dependen del navegador y del
                    sistema (iOS/Android pueden limitar las PWA en segundo plano).
                  </p>

                  {statusMsg && (
                    <p className="mt-2.5 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                      {statusMsg}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
