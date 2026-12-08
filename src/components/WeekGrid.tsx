import type { Week } from '../types'
import { WEEKDAYS } from '../types'
import { dayDate, toISODate } from '../week'
import { useStore } from '../store'
import { DEFAULT_DAY_HOURS } from '../capacity'
import { dayCard, defaultUnit, devWeather, isNight, useForecast, weekendCard, type CardWeather, type DayWeather } from '../weather'
import { TodoSection } from './TodoSection'

const month = (d: Date) => d.toLocaleDateString(undefined, { month: 'short' })

/** Made-up readings for `?weather=…` in development, so every scene can be looked at. */
const FAKE_DAY = (kind: DayWeather['kind']): DayWeather => ({ kind, code: 0, hi: 24, lo: 17 })

/** The Mon–Fri / Weekend / Notes grid. `live` wires up editing; false renders an archived week. */
export function WeekGrid({ week, live }: { week: Week; live: boolean }) {
  const now = new Date()
  const todayISO = toISODate(now)
  const sat = dayDate(week.start, 5)
  const sun = dayDate(week.start, 6)
  const weekendMonth = sat.getMonth() === sun.getMonth() ? month(sat) : `${month(sat)}–${month(sun)}`
  const weekendIsToday = live && (toISODate(sat) === todayISO || toISODate(sun) === todayISO)
  const dayHours = useStore((s) => s.data.settings.dayHours) ?? DEFAULT_DAY_HOURS

  // ————— weather: the current week only, and only once a place is set —————
  const place = useStore((s) => s.data.settings.weather)
  const forecast = useForecast(live ? place : undefined)
  const unit = place?.unit ?? defaultUnit()
  const dev = live ? devWeather() : null
  const dayAt = (d: Date): DayWeather | undefined => (dev ? FAKE_DAY(dev.kind) : forecast?.[toISODate(d)])
  /** Night only ever applies to today's card: the other days show their daytime sky. */
  const nightAt = (d: Date, isToday: boolean): boolean => {
    if (dev) return dev.night && isToday
    const day = forecast?.[toISODate(d)]
    return isToday && !!day && isNight(day, now)
  }
  const weekdayWeather = (d: Date, isToday: boolean): CardWeather | undefined =>
    live && (place || dev) ? dayCard(dayAt(d), unit, nightAt(d, isToday)) : undefined
  const weekendWeather: CardWeather | undefined =
    live && (place || dev)
      ? weekendCard(dayAt(sat), dayAt(sun), unit, weekendIsToday && nightAt(toISODate(sat) === todayISO ? sat : sun, true))
      : undefined

  return (
    <div className="week-grid">
      {WEEKDAYS.map(({ key, label, offset }) => {
        const date = dayDate(week.start, offset)
        const isToday = live && toISODate(date) === todayISO
        return (
          <TodoSection
            key={key}
            className={'weekday' + (isToday ? ' today' : '')}
            title={label}
            date={{ month: month(date), day: String(date.getDate()) }}
            blocks={week.days[key]}
            loc={live ? { kind: 'day', day: key } : undefined}
            capacity={dayHours * 60}
            weather={weekdayWeather(date, isToday)}
            animateWeather={isToday}
            weatherSeed={offset}
          />
        )
      })}
      <TodoSection
        className={'weekend' + (weekendIsToday ? ' today' : '')}
        title="Weekend"
        date={{ month: weekendMonth, day: `${sat.getDate()}–${sun.getDate()}` }}
        blocks={week.days.weekend}
        loc={live ? { kind: 'day', day: 'weekend' } : undefined}
        capacity={null}
        weather={weekendWeather}
        animateWeather={weekendIsToday}
        weatherSeed={5}
      />
      <TodoSection
        className="notes"
        title="Notes"
        meta="icebox · meta · triage"
        hint={live ? 'Unfinished items from last week land here each Monday.' : undefined}
        blocks={week.days.notes}
        loc={live ? { kind: 'day', day: 'notes' } : undefined}
      />
    </div>
  )
}
