import { describe, expect, it } from 'vitest'
import { MAIN_KIND, type StatEvent, type StatsMode } from '../stats/stats'
import { dayKey, journalEntry, packJournal, readJournal, recordAttempts } from './journal'

describe('День занятий (C-STF-10)', () => {
  it('начинается в 04:00 по времени устройства', () => {
    const local = { year: 2026, month: 11, day: 1 }
    expect(dayKey({ ...local, hour: 3 })).toBe('2026-10-31')
    expect(dayKey({ ...local, hour: 4 })).toBe('2026-11-01')
    expect(dayKey({ year: 2027, month: 1, day: 1, hour: 1 })).toBe('2026-12-31')
  })

  it('считает шесть нот последовательности, включая ошибку, а не интервалы', () => {
    const notes: StatEvent[] = Array.from({ length: 6 }, (_, index) => ({
      kind: 'note',
      key: 'treble:60',
      outcome: index === 5 ? 'error' : 'clean',
      ms: null,
    }))
    expect(
      journalEntry('sequences', [
        ...notes,
        { kind: 'interval', key: 'up2', outcome: 'clean', ms: null },
      ]),
    ).toEqual({ attempts: 6, clean: 5 })
    expect(
      journalEntry('durations', [{ kind: 'task', key: 'rest:h', outcome: 'skip', ms: null }]),
    ).toEqual({ attempts: 1, clean: 0 })
  })

  it('суммирует попытки и только короткие промежутки, не меняя исходный журнал', () => {
    const day = '2026-10-31'
    const empty = {}
    expect(recordAttempts(empty, day, 'warmup', { attempts: 0, clean: 0 }, 3_000)).toBe(empty)
    const journal = recordAttempts(empty, day, 'warmup', { attempts: 2, clean: 1 }, 120_000)
    const next = recordAttempts(journal, day, 'warmup', { attempts: 1, clean: 1 }, 121_000)
    expect(next[day]).toEqual({ ms: 120_000, modes: { warmup: { attempts: 3, clean: 2 } } })
    expect(journal[day].modes.warmup).toEqual({ attempts: 2, clean: 1 })
    expect(empty).toEqual({})
  })
})

describe('Чтение журнала', () => {
  it.each([null, [], 42])('пустой журнал при значении %j', (value) => {
    expect(readJournal(value)).toEqual({})
  })

  it('отбрасывает повреждённые дни и режимы, сохраняя всё остальное', () => {
    expect(
      readJournal({
        вчера: { ms: 1000, modes: { warmup: [1, 1] } },
        '2026-10-28': { ms: 'x', modes: { warmup: [2, 1] } },
        '2026-10-29': { ms: 3000, modes: { rhythm: [2, 1], piano: [3, 3], warmup: [3, 5] } },
        '2026-10-30': { ms: 2000, modes: { rhythm: ['x', 1] } },
        '2026-10-31': { ms: 4200, modes: { warmup: [3, 2] } },
        '2026-11-31': { ms: 1000, modes: { warmup: [1, 1] } },
      }),
    ).toEqual({
      '2026-10-29': { ms: 3000, modes: { rhythm: { attempts: 2, clean: 1 } } },
      '2026-10-31': { ms: 4200, modes: { warmup: { attempts: 3, clean: 2 } } },
    })
  })

  it('хранит день с шестью режимами в пределах 200 байт и читает без потерь', () => {
    const day = '2026-10-31'
    const journal = (Object.keys(MAIN_KIND) as StatsMode[]).reduce(
      (current, mode) => recordAttempts(current, day, mode, { attempts: 160, clean: 120 }, 120_000),
      {},
    )
    const json = JSON.stringify(packJournal(journal))
    expect(new TextEncoder().encode(json).length).toBeLessThanOrEqual(200)
    expect(readJournal(JSON.parse(json))).toEqual(journal)
  })
})
