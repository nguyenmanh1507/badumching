import { useEffect, useSyncExternalStore } from 'react'
import type { WeatherSetting } from './types'

/**
 * Weather for the day cards, from Open-Meteo (https://open-meteo.com): free, keyless, and callable
 * straight from the browser. Data is CC BY 4.0, credited in Settings › Weather.
 *
 * Only the chosen place's coordinates leave the device. The forecast itself is derived data: it is
 * kept in this browser (so cards fill in at once on load) and never synced.
 */

export type WeatherKind =
  | 'clear'
  | 'partly'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'snow'
  | 'heavy-snow'
  | 'storm'
  | 'hail'

export const WEATHER_KINDS: WeatherKind[] = ['clear', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'heavy-rain', 'snow', 'heavy-snow', 'storm', 'hail']

export type WeatherPlace = WeatherSetting
export type TempUnit = NonNullable<WeatherSetting['unit']>

export interface DayWeather {
  kind: WeatherKind
  code: number
  /** Daily high and low, °C. */
  hi: number
  lo: number
  /** Local times at the place, as Open-Meteo gives them (YYYY-MM-DDTHH:MM). */
  sunrise?: string
  sunset?: string
}

/** Days by ISO date (YYYY-MM-DD). */
export type Forecast = Record<string, DayWeather>

/** What a card shows: the scene to draw and the words beside the date. */
export interface CardWeather {
  kind: WeatherKind
  /** Draw the night version (today, after sunset). */
  night: boolean
  /** "24° / 18°", or "Sat 24° · Sun 19°" on the weekend card. */
  detail: string
  /** For a narrow card: the high alone ("24°"), or both highs ("24° · 19°"). */
  short: string
  /** The full sentence, for the tooltip and screen readers. */
  title: string
}

/* ————— codes and words ————— */

/** WMO weather interpretation codes, as Open-Meteo reports them, to the scenes the cards draw. */
export function kindOf(code: number): WeatherKind {
  if (code === 0) return 'clear'
  if (code === 1 || code === 2) return 'partly'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'drizzle'
  if (code === 65 || code === 82) return 'heavy-rain'
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if (code === 75 || code === 86) return 'heavy-snow'
  if ((code >= 71 && code <= 77) || code === 85) return 'snow'
  if (code === 96 || code === 99) return 'hail'
  if (code === 95) return 'storm'
  // Unknown codes are rare; a plain cloudy sky is the least surprising guess.
  return 'cloudy'
}

const LABELS: Record<WeatherKind, string> = {
  clear: 'Sunny',
  partly: 'Partly cloudy',
  cloudy: 'Cloudy',
  fog: 'Fog',
  drizzle: 'Drizzle',
  rain: 'Rain',
  'heavy-rain': 'Heavy rain',
  snow: 'Snow',
  'heavy-snow': 'Heavy snow',
  storm: 'Thunderstorm',
  hail: 'Hail',
}

export function labelOf(kind: WeatherKind, night = false): string {
  return night && kind === 'clear' ? 'Clear' : LABELS[kind]
}

/** A whole number of degrees with the degree sign, in the unit asked for. */
export function formatTemp(celsius: number, unit: TempUnit): string {
  const v = unit === 'f' ? (celsius * 9) / 5 + 32 : celsius
  // Math.round(-0.4) is -0, which prints as "0" but compares oddly; normalise it.
  return `${Math.round(v) || 0}°`
}

/** °F where people expect it (the US and a few others), °C everywhere else. */
export function defaultUnit(locale = typeof navigator !== 'undefined' ? navigator.language : 'en-US'): TempUnit {
  try {
    const region = new Intl.Locale(locale).maximize().region
    return region && ['US', 'LR', 'MM', 'BS', 'BZ', 'KY', 'PW', 'FM', 'MH'].includes(region) ? 'f' : 'c'
  } catch {
    return 'c'
  }
}

/* ————— parsing ————— */

interface OpenMeteoDaily {
  time?: string[]
  weather_code?: (number | null)[]
  temperature_2m_max?: (number | null)[]
  temperature_2m_min?: (number | null)[]
  sunrise?: (string | null)[]
  sunset?: (string | null)[]
}

/** An Open-Meteo daily forecast response, as days by date. Days with gaps are left out. */
export function parseForecast(json: unknown): Forecast {
  const daily = (json as { daily?: OpenMeteoDaily } | null)?.daily
  const out: Forecast = {}
  if (!daily?.time) return out
  daily.time.forEach((date, i) => {
    const code = daily.weather_code?.[i]
    const hi = daily.temperature_2m_max?.[i]
    const lo = daily.temperature_2m_min?.[i]
    if (typeof code !== 'number' || typeof hi !== 'number' || typeof lo !== 'number') return
    out[date] = {
      kind: kindOf(code),
      code,
      hi,
      lo,
      ...(daily.sunrise?.[i] ? { sunrise: daily.sunrise[i]! } : {}),
      ...(daily.sunset?.[i] ? { sunset: daily.sunset[i]! } : {}),
    }
  })
  return out
}

/** Whether it is dark at the place right now, read off today's sunrise and sunset. */
export function isNight(day: DayWeather, now: Date): boolean {
  if (!day.sunrise || !day.sunset) return false
  // Open-Meteo gives the place's local time with no zone; read it as local here, which is right
  // whenever the place is in the same zone as the browser (the usual case for your own city).
  const rise = new Date(day.sunrise).getTime()
  const set = new Date(day.sunset).getTime()
  if (Number.isNaN(rise) || Number.isNaN(set)) return false
  const t = now.getTime()
  return t < rise || t > set
}

/** A weekday card's weather: the day's sky and its high and low. */
export function dayCard(day: DayWeather | undefined, unit: TempUnit, night = false): CardWeather | undefined {
  if (!day) return undefined
  const label = labelOf(day.kind, night)
  return {
    kind: day.kind,
    night,
    detail: `${formatTemp(day.hi, unit)} / ${formatTemp(day.lo, unit)}`,
    short: formatTemp(day.hi, unit),
    title: `${label} · high ${formatTemp(day.hi, unit)}, low ${formatTemp(day.lo, unit)}`,
  }
}

/** The weekend card: Saturday's sky (or Sunday's, when Saturday has no data), both days' highs. */
export function weekendCard(sat: DayWeather | undefined, sun: DayWeather | undefined, unit: TempUnit, night = false): CardWeather | undefined {
  const lead = sat ?? sun
  if (!lead) return undefined
  const part = (name: string, d: DayWeather | undefined) => (d ? `${name} ${formatTemp(d.hi, unit)}` : null)
  const sentence = (name: string, d: DayWeather | undefined) =>
    d ? `${name}: ${labelOf(d.kind).toLowerCase()}, high ${formatTemp(d.hi, unit)}, low ${formatTemp(d.lo, unit)}` : null
  return {
    kind: lead.kind,
    night,
    detail: [part('Sat', sat), part('Sun', sun)].filter(Boolean).join(' · '),
    short: [sat, sun].filter((d): d is DayWeather => !!d).map((d) => formatTemp(d.hi, unit)).join(' · '),
    title: [sentence('Saturday', sat), sentence('Sunday', sun)].filter(Boolean).join('. '),
  }
}

/* ————— the network ————— */

export interface PlaceMatch {
  name: string
  /** Region and country, for telling two Springfields apart. */
  where: string
  lat: number
  lon: number
}

export async function fetchForecast(lat: number, lon: number, fetchImpl: typeof fetch = fetch): Promise<Forecast> {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset',
    timezone: 'auto',
    past_days: '7',
    forecast_days: '16',
  })
  const res = await fetchImpl(`https://api.open-meteo.com/v1/forecast?${params}`)
  if (!res.ok) throw new Error(`Weather request failed (${res.status})`)
  return parseForecast(await res.json())
}

export async function searchPlaces(query: string, fetchImpl: typeof fetch = fetch): Promise<PlaceMatch[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const params = new URLSearchParams({ name: q, count: '6', format: 'json' })
  const res = await fetchImpl(`https://geocoding-api.open-meteo.com/v1/search?${params}`)
  if (!res.ok) throw new Error(`Place search failed (${res.status})`)
  const json = (await res.json()) as {
    results?: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }[]
  }
  return (json.results ?? []).map((r) => ({
    name: r.name,
    where: [r.admin1, r.country].filter((s) => s && s !== r.name).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }))
}

/* ————— the forecast kept in this browser ————— */

const STORE_KEY = 'badumching:weather'
/** How long a forecast is good for before it is fetched again. */
export const MAX_AGE = 60 * 60 * 1000

interface Kept {
  place: string
  fetchedAt: number
  days: Forecast
}

/** Two places are the same forecast when they round to the same spot (about 100 m). */
export const placeKey = (p: Pick<WeatherPlace, 'lat' | 'lon'>) => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`

let kept: Kept | null | undefined
const listeners = new Set<() => void>()
const inFlight = new Map<string, Promise<void>>()

function read(): Kept | null {
  if (kept !== undefined) return kept
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORE_KEY) : null
    kept = raw ? (JSON.parse(raw) as Kept) : null
  } catch {
    kept = null
  }
  return kept
}

function write(next: Kept) {
  kept = next
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(next))
  } catch {
    /* storage full or blocked: the forecast still lives for this visit */
  }
  listeners.forEach((l) => l())
}

/** Whether the kept forecast needs fetching again for this place. */
export function isStale(k: Kept | null, place: Pick<WeatherPlace, 'lat' | 'lon'>, now: number): boolean {
  return !k || k.place !== placeKey(place) || now - k.fetchedAt > MAX_AGE
}

/**
 * Fetch the forecast for a place unless a fresh one is kept. A failure keeps whatever was there:
 * cards without weather simply look as they always have.
 */
export function refreshForecast(place: Pick<WeatherPlace, 'lat' | 'lon'>, now = Date.now(), fetchImpl: typeof fetch = fetch): Promise<void> {
  if (!isStale(read(), place, now)) return Promise.resolve()
  const key = placeKey(place)
  const running = inFlight.get(key)
  if (running) return running
  const job = fetchForecast(place.lat, place.lon, fetchImpl)
    .then((days) => write({ place: key, fetchedAt: Date.now(), days }))
    .catch(() => {
      /* offline or the service is down: keep the last forecast */
    })
    .finally(() => inFlight.delete(key))
  inFlight.set(key, job)
  return job
}

/** For tests: forget the kept forecast. */
export function resetForecastCache() {
  kept = undefined
  inFlight.clear()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/**
 * The forecast for a place, kept fresh: fetched when the place changes, when the kept copy is
 * over an hour old, and whenever the tab comes back into view. Undefined place → no weather.
 */
export function useForecast(place: WeatherPlace | undefined): Forecast | undefined {
  const k = useSyncExternalStore(subscribe, read, () => null)
  const key = place ? placeKey(place) : null

  useEffect(() => {
    if (!place) return
    const check = () => {
      if (document.visibilityState === 'visible') void refreshForecast(place)
    }
    check()
    const timer = window.setInterval(check, 10 * 60 * 1000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
    // The place object is rebuilt on every settings change; only where it points matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return key && k?.place === key ? k.days : undefined
}

/* ————— checking the look ————— */

/**
 * Development only: `?weather=rain` (any kind, or `night`) puts that weather on every card with
 * made-up temperatures, so each scene can be checked without waiting for the sky to change.
 */
export function devWeather(): { kind: WeatherKind; night: boolean } | null {
  if (!import.meta.env.DEV || typeof location === 'undefined') return null
  const v = new URLSearchParams(location.search).get('weather')
  if (!v) return null
  if (v === 'night') return { kind: 'clear', night: true }
  return WEATHER_KINDS.includes(v as WeatherKind) ? { kind: v as WeatherKind, night: false } : null
}
