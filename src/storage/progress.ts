// Прогресс ученика на устройстве — отдельно от настроек и со своей версией формата:
// уровни подсказок, статистика режимов и журнал занятий в одной записи.

import { packJournal, readJournal, type Journal } from '../engine/journal/journal'
import {
  DEFAULT_HINT_PROGRESS,
  readHintProgress,
  type HintProgress,
} from '../engine/sequences/hints'
import {
  emptyModeStats,
  readPracticeStats,
  type ModeStats,
  type PracticeStats,
  type StatsMode,
} from '../engine/stats/stats'
import { browserStorage, type SettingsStorage } from './browserStorage'

const STORAGE_KEY = 'piaono.progress.v1'

export interface Progress {
  hints: HintProgress
  stats: PracticeStats
  journal: Journal
}

/** Сырая запись: объект или пустой, если данных нет или они не читаются. */
function readRaw(storage: SettingsStorage | null): Record<string, unknown> {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/**
 * Весь прогресс. Каждая часть читается независимо: повреждённые уровни — уровень 3,
 * повреждённый режим статистики — пустой. Запись этапа 5 без статистики тоже читается.
 */
export function loadProgress(storage: SettingsStorage | null = browserStorage()): Progress {
  return readProgress(readRaw(storage))
}

/** Прогресс из уже разобранного объекта — с устройства или из резервной копии (C-APP-4). */
export function readProgress(value: unknown): Progress {
  const raw = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  return {
    hints: readHintProgress(raw.hints),
    stats: readPracticeStats(raw.stats),
    journal: readJournal(raw.journal),
  }
}

/** Одинаковое представление в хранилище и в файле копии. */
export function packProgress(progress: Progress) {
  return { ...progress, journal: packJournal(progress.journal) }
}

export function loadHintProgress(storage: SettingsStorage | null = browserStorage()): HintProgress {
  return loadProgress(storage).hints
}

/**
 * Заменить одну часть и записать. Остальное берётся из текущей записи, поэтому уровни
 * подсказок и статистика не стирают друг друга (C-STF-4, INV-4). Если записать нельзя —
 * молча: упражнение важнее памяти о прогрессе.
 */
function update(change: (progress: Progress) => Progress, storage: SettingsStorage | null) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(packProgress(change(loadProgress(storage)))))
  } catch {
    // Приватный режим или нет места: прогресс просто не переживёт перезапуск.
  }
}

export function saveHintProgress(
  hints: HintProgress,
  storage: SettingsStorage | null = browserStorage(),
): void {
  update((progress) => ({ ...progress, hints }), storage)
}

export function saveJournal(
  journal: Journal,
  storage: SettingsStorage | null = browserStorage(),
): void {
  update((progress) => ({ ...progress, journal }), storage)
}

export function saveModeStats(
  mode: StatsMode,
  stats: ModeStats,
  storage: SettingsStorage | null = browserStorage(),
): void {
  update((progress) => ({ ...progress, stats: { ...progress.stats, [mode]: stats } }), storage)
}

/** Стереть статистику одного режима (C-STF-7, «Сброс»): другие режимы и уровни не трогаются. */
export function resetModeStats(
  mode: StatsMode,
  storage: SettingsStorage | null = browserStorage(),
): void {
  saveModeStats(mode, emptyModeStats(), storage)
}

/** Вернуть подсказки: оба ключа на уровень 3 с нулевым счётом; статистика не трогается. */
export function resetHintProgress(storage: SettingsStorage | null = browserStorage()): void {
  saveHintProgress(DEFAULT_HINT_PROGRESS, storage)
}
