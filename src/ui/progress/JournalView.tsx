import { useState } from 'react'
import {
  CALENDAR_WEEKS,
  calendarWeeks,
  canGoEarlier,
  canGoLater,
  journalTotals,
} from '../../engine/journal/calendar'
import type { Journal } from '../../engine/journal/journal'
import { MODES } from '../../engine/modes/modes'
import { formatDayTitle, formatDuration, formatJournalDate } from '../../i18n'
import { useI18n } from '../i18n/useI18n'
import { localJournalDay } from './journalDate'

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

export default function JournalView({ journal }: { journal: Journal }) {
  const [today] = useState(() => localJournalDay(new Date()))
  const [selected, setSelected] = useState(today)
  const [offset, setOffset] = useState(0)
  const { language, t, percent } = useI18n()
  const { days, firstDay, weekDays, weekMs } = journalTotals(journal, today)

  if (firstDay === null) return <p className="progress__invite">{t('journal.empty')}</p>

  const selectedDay = journal[selected]
  return (
    <div className="journal">
      <div className="journal__calendar">
        <div className="journal__grid">
          {WEEKDAYS.map((day) => (
            <span className="journal__weekday" key={day} aria-hidden="true">
              {t(`journal.weekday.${day}`)}
            </span>
          ))}
          {calendarWeeks(today, offset)
            .flat()
            .map(({ day, future }) => {
              if (future) return <span key={day} aria-hidden="true" />
              const practiced = Boolean(journal[day])
              return (
                <button
                  type="button"
                  key={day}
                  className={practiced ? 'journal__day journal__day--practiced' : 'journal__day'}
                  aria-pressed={day === selected}
                  aria-current={day === today ? 'date' : undefined}
                  aria-label={t(practiced ? 'journal.dayPracticed' : 'journal.dayNotPracticed', {
                    date: formatDayTitle(language, day, true),
                  })}
                  onClick={() => setSelected(day)}
                >
                  {Number(day.slice(-2))}
                  {practiced && <span aria-hidden="true">✓</span>}
                </button>
              )
            })}
        </div>
        <div className="journal__paging">
          {canGoEarlier(today, offset, firstDay) && (
            <button
              type="button"
              className="button"
              onClick={() => setOffset(offset + CALENDAR_WEEKS)}
            >
              {t('journal.earlier')}
            </button>
          )}
          {canGoLater(offset) && (
            <button
              type="button"
              className="button"
              onClick={() => setOffset(offset - CALENDAR_WEEKS)}
            >
              {t('journal.later')}
            </button>
          )}
        </div>
      </div>
      <div className="journal__summary">
        <div>
          <h2>{t('journal.total', { days: t('journal.dayCount', { n: days }) })}</h2>
          <p>{t('journal.since', { date: formatJournalDate(language, firstDay) })}</p>
        </div>
        <p>
          {t('journal.thisWeek', {
            days: t('journal.dayCount', { n: weekDays }),
            time: formatDuration(language, weekMs),
          })}
        </p>
        <div className="journal__detail" aria-live="polite">
          {selectedDay ? (
            <>
              <h2>{formatDayTitle(language, selected)}</h2>
              <p>
                {t('journal.time', {
                  time:
                    selectedDay.ms < 60_000
                      ? t('journal.lessThanMinute')
                      : formatDuration(language, selectedDay.ms),
                })}
              </p>
              <ul>
                {MODES.map(({ id }) => {
                  const mode = selectedDay.modes[id]
                  if (!mode) return null
                  return (
                    <li key={id}>
                      {t('journal.modeLine', {
                        mode: t(`mode.${id}`),
                        attempts: t('progress.attemptsCount', { n: mode.attempts }),
                        clean: t('progress.cleanShare', {
                          share: percent(mode.clean / mode.attempts),
                        }),
                      })}
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <p>{t(selected === today ? 'journal.noPracticeToday' : 'journal.noPractice')}</p>
          )}
        </div>
      </div>
    </div>
  )
}
