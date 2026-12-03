// Числа и даты по правилам языка: десятичный знак, формат даты (C-APP-3, OB-10).

import { DEFAULT_LOCALE, findLocale } from './registry'
import { translate } from './translate'

/** Секунды с одним знаком после запятой: «2,1» / «2.1». */
export function formatSeconds(code: string, ms: number): string {
  return new Intl.NumberFormat(code, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
    ms / 1000,
  )
}

/**
 * Дата сборки из ISO 8601 по местному времени планшета: «27.09.2026» / «27 September 2026».
 * Месяц английского — полным словом: короткие названия у разных версий ICU пишутся по-разному
 * («Sep» / «Sept»). Английский — британский (флаг языка), порядок «день месяц год».
 */
export function formatDate(code: string, iso: string): string {
  const date = new Date(iso)
  if (code === 'ru') {
    return new Intl.DateTimeFormat('ru', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date)
  }
  return new Intl.DateTimeFormat(code === 'en' ? 'en-GB' : code, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

/** Дата со временем: день, месяц, год, часы и минуты — как в `formatDate`, плюс «, 14:05». */
export interface WallClock {
  year: number
  /** 1–12. */
  month: number
  day: number
  hour: number
  minute: number
}

/**
 * Дата резервной копии (C-APP-4): «30.10.2026, 14:05» / «30 October 2026, 14:05». Время —
 * «настенное», как записано в копии: форматируем в UTC, чтобы пояс планшета его не сдвинул.
 */
export function formatDateTime(code: string, clock: WallClock): string {
  const date = new Date(Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute))
  const time = `${String(clock.hour).padStart(2, '0')}:${String(clock.minute).padStart(2, '0')}`
  const day =
    code === 'ru'
      ? new Intl.DateTimeFormat('ru', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(date)
      : new Intl.DateTimeFormat(code === 'en' ? 'en-GB' : code, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(date)
  return `${day}, ${time}`
}

/** Местная дата журнала уже определена при записи — часовой пояс её не сдвигает. */
export function formatDayTitle(code: string, day: string, withYear = false): string {
  const date = new Date(`${day}T00:00:00Z`)
  const weekday = new Intl.DateTimeFormat(code, {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(date)
  return `${weekday[0].toLocaleUpperCase(code)}${weekday.slice(1)}, ${formatJournalDate(code, day, withYear)}`
}

export function formatJournalDate(code: string, day: string, withYear = true): string {
  return new Intl.DateTimeFormat(code === 'en' ? 'en-GB' : code, {
    day: 'numeric',
    month: 'long',
    year: withYear ? 'numeric' : undefined,
    timeZone: 'UTC',
  })
    .formatToParts(new Date(`${day}T00:00:00Z`))
    .filter(({ type }) => type !== 'literal')
    .map(({ value }) => value)
    .join(' ')
}

export function formatDuration(code: string, ms: number): string {
  const locale = findLocale(code) ?? DEFAULT_LOCALE
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 60) return translate(locale, DEFAULT_LOCALE, 'journal.minutes', { n: minutes })

  const hours = translate(locale, DEFAULT_LOCALE, 'journal.hours', { n: Math.floor(minutes / 60) })
  const rest = minutes % 60
  return rest === 0
    ? hours
    : `${hours} ${translate(locale, DEFAULT_LOCALE, 'journal.minutes', { n: rest })}`
}
