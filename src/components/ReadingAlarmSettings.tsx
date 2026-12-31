import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlarmClock, CalendarPlus, Check } from 'lucide-react'
import {
  downloadReadingAlarmIcs,
  loadReadingAlarm,
  saveReadingAlarm,
  triggerTestReadingAlarm,
  type ReadingAlarmPref,
} from '../services/readingAlarm'

const DAY_KEYS = [
  { day: 1, key: 'lu' },
  { day: 2, key: 'ma' },
  { day: 3, key: 'mi' },
  { day: 4, key: 'ju' },
  { day: 5, key: 'vi' },
  { day: 6, key: 'sa' },
  { day: 0, key: 'do' },
] as const

function isStandalone(): boolean {
  try {
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    )
  } catch {
    return false
  }
}

type PermissionState = NotificationPermission | 'unsupported'

function currentPermission(): PermissionState {
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission
}

/** {t('alarm.title')} diaria: hora y días elegidos por el usuario (localStorage). */
export function ReadingAlarmSettings() {
  const { t } = useTranslation()
  const [initial] = useState<ReadingAlarmPref>(loadReadingAlarm)
  const [enabled, setEnabled] = useState(initial.enabled)
  const [timeValue, setTimeValue] = useState(
    `${String(initial.hour).padStart(2, '0')}:${String(initial.minute).padStart(2, '0')}`,
  )
  const [days, setDays] = useState<number[]>(initial.days)
  const [permission, setPermission] = useState<PermissionState>(() => currentPermission())
  const [standalone] = useState(() => isStandalone())
  const [savedMsg, setSavedMsg] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [showPreview, setShowPreview] = useState(false)
  const timersRef = useRef<number[]>([])

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      for (const t of timers) window.clearTimeout(t)
    }
  }, [])

  const later = (fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms))
  }

  const toggleDay = (day: number) => {
    setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]))
    setErrorMsg(null)
  }

  const parseTime = (): { hour: number; minute: number } | null => {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeValue)
    if (!match) return null
    return { hour: Number(match[1]), minute: Number(match[2]) }
  }

  const handleSave = () => {
    setErrorMsg(null)
    if (days.length === 0) {
      setErrorMsg(t('alarm.selectDayError'))
      return
    }
    const parsed = parseTime()
    if (!parsed) {
      setErrorMsg(t('alarm.invalidTime'))
      return
    }
    const current = loadReadingAlarm()
    saveReadingAlarm({
      ...current,
      enabled,
      hour: parsed.hour,
      minute: parsed.minute,
      days,
    })
    setSavedMsg(true)
    later(() => setSavedMsg(false), 2200)
  }

  const handleTest = async () => {
    setErrorMsg(null)
    const result = await triggerTestReadingAlarm()
    setPermission(currentPermission())
    if (result === 'denied') {
      // La línea «Permiso bloqueado…» se muestra solo si el permiso sigue denegado.
      return
    }
    setShowPreview(true)
    later(() => setShowPreview(false), 4500)
  }

  const handleCalendar = () => {
    setErrorMsg(null)
    if (days.length === 0) {
      setErrorMsg(t('alarm.selectDayError'))
      return
    }
    const parsed = parseTime()
    if (!parsed) {
      setErrorMsg(t('alarm.invalidTime'))
      return
    }
    const current = loadReadingAlarm()
    downloadReadingAlarmIcs({
      ...current,
      enabled,
      hour: parsed.hour,
      minute: parsed.minute,
      days,
    })
  }

  const showBlocked = permission === 'denied'
  const showInstallHint = permission === 'unsupported' && !standalone

  return (
    <div className="mt-3 border-t border-stone-100 pt-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-stone-900">
          <AlarmClock className="h-4 w-4 text-[#E99313]" />
          {t('alarm.title')}
        </h3>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={t('alarm.active')}
          onClick={() => setEnabled((v) => !v)}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
            enabled ? 'bg-[#E99313]' : 'bg-stone-300'
          }`}
        >
          <span
            className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
              enabled ? 'left-[22px]' : 'left-0.5'
            }`}
          />
        </button>
      </div>

      <div className="mt-2 flex items-center justify-between gap-3">
        <label
          htmlFor="reading-alarm-time"
          className="text-xs font-semibold tracking-wide text-stone-500 uppercase"
        >
          {t('alarm.hour')}
        </label>
        <input
          id="reading-alarm-time"
          type="time"
          value={timeValue}
          onChange={(e) => setTimeValue(e.target.value)}
          className="min-h-11 rounded-xl border border-stone-200 bg-[#F6F1E7] px-3 text-base text-stone-900 focus:border-[#E99313] focus:ring-2 focus:ring-[#E99313]/30 focus:outline-none"
        />
      </div>

      <div className="mt-3">
        <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">{t('alarm.days')}</p>
        <div className="mt-1.5 grid grid-cols-7 gap-1">
          {DAY_KEYS.map(({ day, key }) => {
            const active = days.includes(day)
            return (
              <button
                key={day}
                type="button"
                aria-label={t(`alarm.dayFull.${key}`)}
                aria-pressed={active}
                onClick={() => toggleDay(day)}
                className={`flex h-11 w-full min-w-9 items-center justify-center rounded-full text-xs font-bold ${
                  active
                    ? 'bg-[#1A1513] text-white'
                    : 'border border-stone-200 text-stone-500 active:bg-stone-100'
                }`}
              >
                {t(`alarm.dayShort.${key}`)}
              </button>
            )
          })}
        </div>
      </div>

      {showBlocked && (
        <p role="alert" className="mt-2 text-[11px] font-medium text-red-600">
          {t('alarm.blocked')}
        </p>
      )}
      {showInstallHint && (
        <p className="mt-2 text-[11px] text-stone-500">
          {t('alarm.installHint')}
        </p>
      )}
      {errorMsg && !showBlocked && (
        <p role="alert" className="mt-2 text-[11px] font-medium text-red-600">
          {errorMsg}
        </p>
      )}

      {showPreview && (
        <p
          role="status"
          className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-[#E99313]/40 bg-[#F6F1E7] px-3 py-2 text-sm font-medium text-stone-800"
        >
          <AlarmClock className="h-4 w-4 shrink-0 text-[#E99313]" />
          {t('alarm.message')}
        </p>
      )}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={handleSave}
          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1A1513] px-3 text-sm font-semibold text-white active:bg-stone-800"
        >
          {savedMsg ? <Check className="h-4 w-4 text-[#E99313]" /> : null}
          {savedMsg ? t('alarm.saved') : t('alarm.save')}
        </button>
        <button
          type="button"
          onClick={() => void handleTest()}
          className="flex min-h-11 flex-1 items-center justify-center rounded-xl border-2 border-stone-200 text-sm font-semibold text-stone-700 active:bg-stone-100"
        >
          {t('alarm.test')}
        </button>
      </div>
      <button
        type="button"
        onClick={handleCalendar}
        className="mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-[#8A6D1F] active:bg-stone-100"
      >
        <CalendarPlus className="h-4 w-4" />
        {t('alarm.addCalendar')}
      </button>
    </div>
  )
}
