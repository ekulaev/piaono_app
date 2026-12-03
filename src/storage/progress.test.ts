import { describe, expect, it } from 'vitest'
import { DEFAULT_HINT_PROGRESS, type HintProgress } from '../engine/sequences/hints'
import type { SettingsStorage } from './browserStorage'
import { aggregate, emptyModeStats } from '../engine/stats/stats'
import {
  loadHintProgress,
  loadProgress,
  readProgress,
  resetHintProgress,
  resetModeStats,
  saveHintProgress,
  saveJournal,
  saveModeStats,
} from './progress'

function memoryStorage(): SettingsStorage {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  }
}

describe('Сохранение уровней подсказок', () => {
  it('первый запуск — уровень 3 у обоих ключей', () => {
    expect(loadHintProgress(memoryStorage())).toEqual(DEFAULT_HINT_PROGRESS)
  })

  it('Перезапуск: уровень сохранился', () => {
    const storage = memoryStorage()
    const hints: HintProgress = { treble: { level: 1, streak: 1 }, bass: { level: 3, streak: 0 } }
    saveHintProgress(hints, storage)
    expect(loadHintProgress(storage)).toEqual(hints)
  })

  it('Повреждённые данные — уровень 3, без ошибки', () => {
    const storage = memoryStorage()
    storage.setItem('piaono.progress.v1', '{не json')
    expect(loadHintProgress(storage)).toEqual(DEFAULT_HINT_PROGRESS)
    storage.setItem('piaono.progress.v1', '42')
    expect(loadHintProgress(storage)).toEqual(DEFAULT_HINT_PROGRESS)
  })

  it('недоступное хранилище не роняет приложение', () => {
    const broken: SettingsStorage = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    expect(loadHintProgress(broken)).toEqual(DEFAULT_HINT_PROGRESS)
    expect(() => saveHintProgress(DEFAULT_HINT_PROGRESS, broken)).not.toThrow()
    expect(loadHintProgress(null)).toEqual(DEFAULT_HINT_PROGRESS)
  })
})

describe('Хранение статистики (C-STF-4)', () => {
  const stats = aggregate([{ kind: 'note', key: 'bass:48', outcome: 'clean', ms: 800 }])

  it('Перезапуск: статистика обоих режимов и уровни на месте', () => {
    const storage = memoryStorage()
    const hints: HintProgress = { treble: { level: 2, streak: 1 }, bass: { level: 3, streak: 0 } }
    saveHintProgress(hints, storage)
    saveModeStats('sequences', stats, storage)
    saveModeStats('warmup', stats, storage)
    expect(loadProgress(storage)).toEqual({
      hints,
      journal: {},
      stats: {
        sequences: stats,
        contour: emptyModeStats(),
        rhythm: emptyModeStats(),
        warmup: stats,
        intervals: emptyModeStats(),
        durations: emptyModeStats(),
      },
    })
  })

  it('статистика «Ритма» хранится своим режимом (C-STF-6)', () => {
    const storage = memoryStorage()
    const rhythm = aggregate([{ kind: 'figure', key: 'dotted', outcome: 'error', ms: null }])
    saveModeStats('sequences', stats, storage)
    saveModeStats('rhythm', rhythm, storage)
    expect(loadProgress(storage).stats.rhythm).toEqual(rhythm)
    expect(loadProgress(storage).stats.sequences).toEqual(stats)
  })

  it('Уровни подсказок не стирают статистику, и наоборот', () => {
    const storage = memoryStorage()
    saveModeStats('warmup', stats, storage)
    saveHintProgress(DEFAULT_HINT_PROGRESS, storage)
    expect(loadProgress(storage).stats.warmup).toEqual(stats)
    const hints: HintProgress = { treble: { level: 0, streak: 0 }, bass: { level: 1, streak: 1 } }
    saveHintProgress(hints, storage)
    saveModeStats('sequences', stats, storage)
    expect(loadHintProgress(storage)).toEqual(hints)
  })

  it('Старая запись без статистики: уровни прочитаны, статистика пуста', () => {
    const storage = memoryStorage()
    const hints = { treble: { level: 1, streak: 0 }, bass: { level: 3, streak: 0 } }
    storage.setItem('piaono.progress.v1', JSON.stringify({ hints }))
    expect(loadProgress(storage)).toEqual({
      hints,
      journal: {},
      stats: {
        sequences: emptyModeStats(),
        contour: emptyModeStats(),
        rhythm: emptyModeStats(),
        warmup: emptyModeStats(),
        intervals: emptyModeStats(),
        durations: emptyModeStats(),
      },
    })
  })

  it('повреждённый режим — пустой, другой режим и уровни целы', () => {
    const storage = memoryStorage()
    storage.setItem(
      'piaono.progress.v1',
      JSON.stringify({
        hints: DEFAULT_HINT_PROGRESS,
        stats: { sequences: 'мусор', warmup: stats },
      }),
    )
    expect(loadProgress(storage).stats).toEqual({
      sequences: emptyModeStats(),
      contour: emptyModeStats(),
      rhythm: emptyModeStats(),
      warmup: stats,
      intervals: emptyModeStats(),
      durations: emptyModeStats(),
    })
  })
})

describe('Сброс (C-STF-7)', () => {
  const stats = aggregate([{ kind: 'interval', key: 'up2', outcome: 'clean', ms: 500 }])
  const hints: HintProgress = { treble: { level: 1, streak: 1 }, bass: { level: 2, streak: 0 } }

  it('Сброс Контура: другие режимы и уровни не тронуты', () => {
    const storage = memoryStorage()
    saveHintProgress(hints, storage)
    saveModeStats('contour', stats, storage)
    saveModeStats('sequences', stats, storage)
    resetModeStats('contour', storage)
    const progress = loadProgress(storage)
    expect(progress.stats.contour).toEqual(emptyModeStats())
    expect(progress.stats.sequences).toEqual(stats)
    expect(progress.hints).toEqual(hints)
  })

  it('Вернуть подсказки: статистика не тронута', () => {
    const storage = memoryStorage()
    saveHintProgress(hints, storage)
    saveModeStats('sequences', stats, storage)
    resetHintProgress(storage)
    expect(loadProgress(storage).hints).toEqual(DEFAULT_HINT_PROGRESS)
    expect(loadProgress(storage).stats.sequences).toEqual(stats)
  })
})

describe('Статистика «Интервалов» (C-SOL-1, NFR-3)', () => {
  it('сохраняется рядом с прежними режимами и не трогает их', () => {
    const storage = memoryStorage()
    const warmup = aggregate([{ kind: 'note', key: 'treble:64', outcome: 'clean', ms: 700 }])
    const intervals = aggregate([{ kind: 'task', key: 'play:up:M3', outcome: 'clean', ms: 900 }])
    saveModeStats('warmup', warmup, storage)
    saveModeStats('intervals', intervals, storage)
    expect(loadProgress(storage).stats.warmup).toEqual(warmup)
    expect(loadProgress(storage).stats.intervals).toEqual(intervals)
  })

  it('повреждённая статистика «Интервалов» обнуляет только её', () => {
    const storage = memoryStorage()
    const warmup = aggregate([{ kind: 'note', key: 'treble:64', outcome: 'clean', ms: 700 }])
    storage.setItem(
      'piaono.progress.v1',
      JSON.stringify({ stats: { warmup, intervals: { notes: {}, tasks: 'мусор' } } }),
    )
    expect(loadProgress(storage).stats.intervals).toEqual(emptyModeStats())
    expect(loadProgress(storage).stats.warmup).toEqual(warmup)
  })
})

describe('Статистика «Длительностей» (C-SOL-3, OB-12)', () => {
  it('своя, рядом с «Интервалами»; старая запись без неё читается пустой', () => {
    const storage = memoryStorage()
    const intervals = aggregate([{ kind: 'task', key: 'play:up:M3', outcome: 'clean', ms: 900 }])
    storage.setItem('piaono.progress.v1', JSON.stringify({ stats: { intervals } }))
    expect(loadProgress(storage).stats.durations).toEqual(emptyModeStats())
    const durations = aggregate([{ kind: 'task', key: 'rest:h', outcome: 'skip', ms: null }])
    saveModeStats('durations', durations, storage)
    expect(loadProgress(storage).stats.durations).toEqual(durations)
    expect(loadProgress(storage).stats.intervals).toEqual(intervals)
  })

  it('повреждённая статистика «Длительностей» обнуляет только её', () => {
    const storage = memoryStorage()
    const intervals = aggregate([{ kind: 'task', key: 'name:up:TT', outcome: 'error', ms: null }])
    storage.setItem(
      'piaono.progress.v1',
      JSON.stringify({ stats: { intervals, durations: { notes: {}, tasks: { 'rest:x': 1 } } } }),
    )
    expect(loadProgress(storage).stats.durations).toEqual(emptyModeStats())
    expect(loadProgress(storage).stats.intervals).toEqual(intervals)
  })
})

describe('Чтение прогресса из объекта (C-APP-4, резервная копия)', () => {
  const empty = loadProgress(memoryStorage())

  it('не объект — пустой прогресс', () => {
    expect(readProgress(null)).toEqual(empty)
    expect(readProgress('прогресс')).toEqual(empty)
  })

  it('повреждённая статистика одного режима — пустая только у него', () => {
    const storage = memoryStorage()
    const stats = aggregate([{ kind: 'figure', key: 'dotted', outcome: 'error', ms: null }])
    saveModeStats('rhythm', stats, storage)
    const saved = JSON.parse(storage.getItem('piaono.progress.v1')!)
    const progress = readProgress({ ...saved, stats: { ...saved.stats, intervals: 'мусор' } })
    expect(progress.stats.intervals).toEqual(emptyModeStats())
    expect(progress.stats.rhythm).toEqual(loadProgress(storage).stats.rhythm)
  })
})

describe('Хранение журнала (C-STF-10)', () => {
  const stats = aggregate([{ kind: 'note', key: 'bass:48', outcome: 'clean', ms: 800 }])
  const hints: HintProgress = { treble: { level: 2, streak: 1 }, bass: { level: 3, streak: 0 } }
  const journal = { '2026-10-30': { ms: 800, modes: { warmup: { attempts: 1, clean: 1 } } } }

  it('старая запись сохраняет статистику и подсказки, журнал пуст', () => {
    const progress = readProgress({ stats: { warmup: stats }, hints })
    expect(progress.stats.warmup).toEqual(stats)
    expect(progress.hints).toEqual(hints)
    expect(progress.journal).toEqual({})
  })

  it('сохранения независимы, сброс статистики сохраняет журнал', () => {
    const storage = memoryStorage()
    saveModeStats('warmup', stats, storage)
    saveHintProgress(hints, storage)
    saveJournal(journal, storage)
    expect(loadProgress(storage)).toMatchObject({ stats: { warmup: stats }, hints, journal })
    saveModeStats('sequences', stats, storage)
    saveHintProgress(DEFAULT_HINT_PROGRESS, storage)
    resetModeStats('warmup', storage)
    expect(loadProgress(storage)).toMatchObject({
      stats: { warmup: emptyModeStats(), sequences: stats },
      hints: DEFAULT_HINT_PROGRESS,
      journal,
    })
  })
})
