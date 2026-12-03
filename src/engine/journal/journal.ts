import { MAIN_KIND, type StatEvent, type StatsMode } from '../stats/stats'

export interface ModeDay {
  attempts: number
  clean: number
}

export interface JournalDay {
  ms: number
  modes: Partial<Record<StatsMode, ModeDay>>
}

/** Ключ — местная дата дня занятий: ГГГГ-ММ-ДД. */
export type Journal = Record<string, JournalDay>

const DAY_START_HOUR = 4
const MAX_GAP_MS = 2 * 60 * 1000

const two = (n: number) => String(n).padStart(2, '0')

export function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function dayKey(local: { year: number; month: number; day: number; hour: number }): string {
  const date = `${String(local.year).padStart(4, '0')}-${two(local.month)}-${two(local.day)}`
  return local.hour < DAY_START_HOUR ? shiftDay(date, -1) : date
}

/** Считаем только события основной таблицы режима, как на «Прогрессе». */
export function journalEntry(mode: StatsMode, events: readonly StatEvent[]): ModeDay {
  let attempts = 0
  let clean = 0
  for (const event of events) {
    if (event.kind !== MAIN_KIND[mode]) continue
    attempts++
    if (event.outcome === 'clean') clean++
  }
  return { attempts, clean }
}

export function recordAttempts(
  journal: Journal,
  day: string,
  mode: StatsMode,
  entry: ModeDay,
  gapMs: number,
): Journal {
  if (entry.attempts === 0) return journal
  const previous = journal[day]
  const count = previous?.modes[mode]
  const ms = gapMs >= 0 && gapMs <= MAX_GAP_MS ? gapMs : 0
  return {
    ...journal,
    [day]: {
      ms: (previous?.ms ?? 0) + ms,
      modes: {
        ...previous?.modes,
        [mode]: {
          attempts: (count?.attempts ?? 0) + entry.attempts,
          clean: (count?.clean ?? 0) + entry.clean,
        },
      },
    },
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function readJournal(value: unknown): Journal {
  const journal: Journal = {}
  if (!isRecord(value)) return journal

  for (const [day, raw] of Object.entries(value)) {
    if (!isDateKey(day) || !isRecord(raw) || !isCount(raw.ms) || !isRecord(raw.modes)) continue
    const modes: JournalDay['modes'] = {}
    for (const [mode, pair] of Object.entries(raw.modes)) {
      if (!Object.hasOwn(MAIN_KIND, mode) || !Array.isArray(pair) || pair.length !== 2) continue
      const [attempts, clean] = pair
      if (isCount(attempts) && attempts > 0 && isCount(clean) && clean <= attempts) {
        modes[mode as StatsMode] = { attempts, clean }
      }
    }
    // При частичном повреждении сохраняем остальные режимы. Без попыток дня занятий нет.
    if (Object.keys(modes).length > 0) journal[day] = { ms: raw.ms, modes }
  }
  return journal
}

/** На диске счётчики — короткие пары, в коде — именованные поля. */
export function packJournal(journal: Journal) {
  return Object.fromEntries(
    Object.entries(journal).map(([day, { ms, modes }]) => [
      day,
      {
        ms,
        modes: Object.fromEntries(
          Object.entries(modes).map(([mode, { attempts, clean }]) => [mode, [attempts, clean]]),
        ),
      },
    ]),
  )
}
