import { expect, it } from 'vitest'
import { calendarWeeks, canGoEarlier, canGoLater, journalTotals } from './calendar'
import type { Journal } from './journal'

it('показывает пять недель с понедельника и помечает будущие дни', () => {
  const weeks = calendarWeeks('2026-10-30', 0)
  expect(weeks.map((week) => week.length)).toEqual([7, 7, 7, 7, 7])
  expect(weeks[4][0]).toEqual({ day: '2026-10-26', future: false })
  expect(weeks[4].slice(4)).toEqual([
    { day: '2026-10-30', future: false },
    { day: '2026-10-31', future: true },
    { day: '2026-11-01', future: true },
  ])
  expect(calendarWeeks('2027-01-01', 0)[4].map(({ day }) => day)).toEqual([
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
  ])
})

it('считает все дни, а для недели — только с понедельника по сегодня', () => {
  const day = { ms: 30_000, modes: { warmup: { attempts: 8, clean: 7 } } }
  const journal: Journal = {
    '2026-10-31': day,
    '2026-10-25': day,
    '2026-10-01': day,
    '2026-10-26': day,
    '2026-10-30': day,
  }
  expect(journalTotals(journal, '2026-10-30')).toEqual({
    days: 5,
    firstDay: '2026-10-01',
    weekDays: 2,
    weekMs: 60_000,
  })
})

it('листается шагом в пять недель до первого дня и обратно', () => {
  const today = '2026-10-30'
  const firstDay = '2026-09-11'
  expect(canGoEarlier(today, 0, firstDay)).toBe(true)
  expect(canGoLater(0)).toBe(false)
  const older = calendarWeeks(today, 5)
  expect(older.flat().some(({ day }) => day === firstDay)).toBe(true)
  expect(canGoEarlier(today, 5, firstDay)).toBe(false)
  expect(canGoLater(5)).toBe(true)
})
