import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  MAX_AGE,
  dayCard,
  defaultUnit,
  formatTemp,
  isNight,
  isStale,
  kindOf,
  parseForecast,
  placeKey,
  refreshForecast,
  resetForecastCache,
  searchPlaces,
  weekendCard,
  type DayWeather,
} from './weather'

/** A trimmed Open-Meteo daily response, as the API returns it. */
const SAMPLE = {
  latitude: 37.76,
  longitude: -122.43,
  timezone: 'America/Los_Angeles',
  daily: {
    time: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'],
    weather_code: [0, 63, 75, null],
    temperature_2m_max: [21.4, 15.6, -0.4, 12],
    temperature_2m_min: [11.2, 9.5, -6.6, 5],
    sunrise: ['2026-12-07T07:12', '2026-12-08T07:13', '2026-12-09T07:14', '2026-12-10T07:14'],
    sunset: ['2026-12-07T16:51', '2026-12-08T16:51', '2026-12-09T16:51', '2026-12-10T16:52'],
  },
}

describe('kindOf', () => {
  it('maps every WMO code Open-Meteo documents to a scene', () => {
    const cases: [number, string][] = [
      [0, 'clear'], [1, 'partly'], [2, 'partly'], [3, 'cloudy'], [45, 'fog'], [48, 'fog'],
      [51, 'drizzle'], [53, 'drizzle'], [55, 'drizzle'], [56, 'drizzle'], [57, 'drizzle'],
      [61, 'rain'], [63, 'rain'], [65, 'heavy-rain'], [66, 'rain'], [67, 'rain'],
      [71, 'snow'], [73, 'snow'], [75, 'heavy-snow'], [77, 'snow'],
      [80, 'rain'], [81, 'rain'], [82, 'heavy-rain'], [85, 'snow'], [86, 'heavy-snow'],
      [95, 'storm'], [96, 'hail'], [99, 'hail'],
    ]
    for (const [code, kind] of cases) expect(kindOf(code), `code ${code}`).toBe(kind)
  })

  it('treats an unknown code as cloudy', () => {
    expect(kindOf(42)).toBe('cloudy')
  })
})

describe('parseForecast', () => {
  it('keys days by date and keeps temperatures in °C', () => {
    const f = parseForecast(SAMPLE)
    expect(Object.keys(f)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09'])
    expect(f['2026-12-08']).toEqual({ kind: 'rain', code: 63, hi: 15.6, lo: 9.5, sunrise: '2026-12-08T07:13', sunset: '2026-12-08T16:51' })
    expect(f['2026-12-09'].kind).toBe('heavy-snow')
  })

  it('leaves out days with gaps and survives junk', () => {
    expect(parseForecast(SAMPLE)['2026-12-10']).toBeUndefined()
    expect(parseForecast(null)).toEqual({})
    expect(parseForecast({ error: true })).toEqual({})
  })
})

describe('temperatures', () => {
  it('rounds and converts', () => {
    expect(formatTemp(21.4, 'c')).toBe('21°')
    expect(formatTemp(21.6, 'c')).toBe('22°')
    expect(formatTemp(0, 'f')).toBe('32°')
    expect(formatTemp(-40, 'f')).toBe('-40°')
    expect(formatTemp(-0.4, 'c')).toBe('0°')
  })

  it('picks °F for the US and °C elsewhere', () => {
    expect(defaultUnit('en-US')).toBe('f')
    expect(defaultUnit('en')).toBe('f')
    expect(defaultUnit('en-GB')).toBe('c')
    expect(defaultUnit('vi-VN')).toBe('c')
    expect(defaultUnit('not a locale!!')).toBe('c')
  })
})

describe('cards', () => {
  const f = parseForecast(SAMPLE)

  it('describes a weekday', () => {
    expect(dayCard(f['2026-12-08'], 'c')).toEqual({ kind: 'rain', night: false, detail: '16° / 10°', short: '16°', title: 'Rain · high 16°, low 10°' })
    expect(dayCard(undefined, 'c')).toBeUndefined()
  })

  it('names a clear night clear rather than sunny', () => {
    expect(dayCard(f['2026-12-07'], 'c', true)?.title).toBe('Clear · high 21°, low 11°')
  })

  it('shows both weekend days, drawing Saturday', () => {
    const w = weekendCard(f['2026-12-07'], f['2026-12-08'], 'f')
    expect(w?.kind).toBe('clear')
    expect(w?.detail).toBe('Sat 71° · Sun 60°')
    expect(w?.short).toBe('71° · 60°')
    expect(w?.title).toBe('Saturday: sunny, high 71°, low 52°. Sunday: rain, high 60°, low 49°')
  })

  it('falls back to Sunday, and to nothing', () => {
    expect(weekendCard(undefined, f['2026-12-08'], 'c')?.detail).toBe('Sun 16°')
    expect(weekendCard(undefined, f['2026-12-08'], 'c')?.kind).toBe('rain')
    expect(weekendCard(undefined, undefined, 'c')).toBeUndefined()
  })

  it('knows night from day by sunrise and sunset', () => {
    const day = f['2026-12-08'] as DayWeather
    expect(isNight(day, new Date('2026-12-08T12:00'))).toBe(false)
    expect(isNight(day, new Date('2026-12-08T20:00'))).toBe(true)
    expect(isNight(day, new Date('2026-12-08T05:00'))).toBe(true)
    expect(isNight({ ...day, sunset: undefined }, new Date('2026-12-08T20:00'))).toBe(false)
  })
})

describe('searchPlaces', () => {
  it('asks the geocoder and labels each match', async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({
        results: [
          { name: 'Hanoi', admin1: 'Hanoi', country: 'Vietnam', latitude: 21.02, longitude: 105.84 },
          { name: 'Springfield', admin1: 'Illinois', country: 'United States', latitude: 39.8, longitude: -89.64 },
        ],
      }),
    ) as unknown as typeof fetch
    const found = await searchPlaces('  Han ', fetchImpl)
    expect(String((fetchImpl as unknown as { mock: { calls: string[][] } }).mock.calls[0][0])).toContain('name=Han&')
    expect(found).toEqual([
      { name: 'Hanoi', where: 'Vietnam', lat: 21.02, lon: 105.84 },
      { name: 'Springfield', where: 'Illinois, United States', lat: 39.8, lon: -89.64 },
    ])
  })

  it('does not search for one letter, and copes with no results', async () => {
    const fetchImpl = vi.fn(async () => Response.json({})) as unknown as typeof fetch
    expect(await searchPlaces('H', fetchImpl)).toEqual([])
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(await searchPlaces('Nowhereville', fetchImpl)).toEqual([])
  })
})

describe('the kept forecast', () => {
  const place = { lat: 37.7749, lon: -122.4194 }
  const store = new Map<string, string>()

  beforeEach(() => {
    store.clear()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    })
    resetForecastCache()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is stale when missing, for another place, or over an hour old', () => {
    const now = 1_000_000_000
    const k = { place: placeKey(place), fetchedAt: now, days: {} }
    expect(isStale(null, place, now)).toBe(true)
    expect(isStale(k, place, now + MAX_AGE - 1)).toBe(false)
    expect(isStale(k, place, now + MAX_AGE + 1)).toBe(true)
    expect(isStale(k, { lat: 21.02, lon: 105.84 }, now)).toBe(true)
  })

  it('fetches once, keeps it, and skips a second fetch while fresh', async () => {
    const fetchImpl = vi.fn(async () => Response.json(SAMPLE)) as unknown as typeof fetch
    await refreshForecast(place, Date.now(), fetchImpl)
    await refreshForecast(place, Date.now(), fetchImpl)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const saved = JSON.parse(store.get('badumching:weather')!)
    expect(saved.place).toBe(placeKey(place))
    expect(saved.days['2026-12-08'].kind).toBe('rain')
  })

  it('fetches again for a new place, and keeps the last forecast when offline', async () => {
    const ok = vi.fn(async () => Response.json(SAMPLE)) as unknown as typeof fetch
    await refreshForecast(place, Date.now(), ok)
    const down = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    await refreshForecast({ lat: 21.02, lon: 105.84 }, Date.now(), down)
    expect(down).toHaveBeenCalledTimes(1)
    expect(JSON.parse(store.get('badumching:weather')!).place).toBe(placeKey(place))
  })
})
