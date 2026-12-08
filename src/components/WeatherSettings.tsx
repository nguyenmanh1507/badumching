import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { defaultUnit, searchPlaces, type PlaceMatch } from '../weather'

/**
 * Settings › Weather: pick the place the day cards show weather for, by searching for a city or
 * asking the browser where you are, and choose °C or °F. Off until a place is picked.
 */
export function WeatherSettings() {
  const place = useStore((s) => s.data.settings.weather)
  const setPlace = useStore((s) => s.setWeatherPlace)
  const setUnit = useStore((s) => s.setWeatherUnit)

  const [editing, setEditing] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlaceMatch[]>([])
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Each search gets a number, so a slow answer to an old query never replaces a newer one. */
  const latest = useRef(0)

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) return
    const id = ++latest.current
    const timer = window.setTimeout(() => {
      searchPlaces(q)
        .then((found) => {
          if (id !== latest.current) return
          setResults(found)
          setError(found.length ? null : `No places found for “${q}”.`)
        })
        .catch(() => {
          if (id === latest.current) setError('Could not search right now. Check your connection and try again.')
        })
        .finally(() => {
          if (id === latest.current) setSearching(false)
        })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [query])

  const type = (value: string) => {
    setQuery(value)
    setSearching(value.trim().length >= 2)
    if (value.trim().length < 2) {
      // Nothing to search for: forget the last answer, and any search still on its way.
      latest.current++
      setResults([])
      setError(null)
    }
  }

  const done = () => {
    setEditing(false)
    type('')
  }

  const pick = (p: { name: string; lat: number; lon: number }) => {
    setPlace(p)
    done()
  }

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError('This browser cannot share its location. Search for a city instead.')
      return
    }
    setLocating(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        pick({ name: 'Current location', lat: pos.coords.latitude, lon: pos.coords.longitude })
      },
      (err) => {
        setLocating(false)
        setError(
          err.code === err.PERMISSION_DENIED
            ? 'Location access was turned down. Search for a city instead.'
            : 'Could not find your location. Search for a city instead.',
        )
      },
      { timeout: 10_000, maximumAge: 60 * 60 * 1000 },
    )
  }

  const unit = place?.unit ?? defaultUnit()
  const choosing = !place || editing

  return (
    <div className="settings-group">
      <div className="panel-title">Weather</div>
      {choosing ? (
        <div className="weather-pick">
          <input
            className="text-field"
            type="search"
            value={query}
            placeholder="Search for a city"
            aria-label="Search for a city"
            autoFocus={editing}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) pick(results[0])
              if (e.key === 'Escape' && editing) {
                e.stopPropagation()
                done()
              }
            }}
          />
          {results.length > 0 && (
            <ul className="weather-results" aria-label="Places">
              {results.map((r) => (
                <li key={`${r.lat},${r.lon}`}>
                  <button onClick={() => pick({ name: r.name, lat: r.lat, lon: r.lon })}>
                    <span className="weather-result-name">{r.name}</span>
                    {r.where && <span className="weather-result-where">{r.where}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {searching && !results.length && <p className="field-help">Searching…</p>}
          <div className="weather-pick-actions">
            <button className="ghost-btn subtle" disabled={locating} onClick={useMyLocation}>
              {locating ? 'Finding you…' : 'Use my location'}
            </button>
            {editing && (
              <button className="ghost-btn subtle" onClick={done}>
                Cancel
              </button>
            )}
          </div>
          {error && <p className="field-help error">{error}</p>}
          {!place && <p className="field-help">Shows each day’s weather on its card. Only the place you pick is sent to Open-Meteo.</p>}
        </div>
      ) : (
        <>
          <div className="weather-place">
            <span className="weather-place-name" title={`${place.lat.toFixed(2)}, ${place.lon.toFixed(2)}`}>
              {place.name}
            </span>
            <button className="ghost-btn subtle" onClick={() => setEditing(true)}>
              Change
            </button>
            <button className="ghost-btn subtle" onClick={() => setPlace(undefined)}>
              Turn off
            </button>
          </div>
          <div className="theme-seg" role="group" aria-label="Temperature unit">
            <button className={unit === 'c' ? 'active' : ''} onClick={() => setUnit('c')}>
              °C
            </button>
            <button className={unit === 'f' ? 'active' : ''} onClick={() => setUnit('f')}>
              °F
            </button>
          </div>
        </>
      )}
      <p className="field-help weather-credit">
        Weather data by{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          Open-Meteo.com
        </a>
      </p>
    </div>
  )
}
