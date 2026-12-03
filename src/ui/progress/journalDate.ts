import { dayKey } from '../../engine/journal/journal'

/** Местная дата устройства с границей дня занятий. */
export function localJournalDay(date: Date): string {
  return dayKey({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
  })
}
