import { useEffect, useSyncExternalStore } from 'react'
import type { StockRange } from './types'

/**
 * Daily closing prices of Vietnamese stocks and indexes for the cover's chart slide, from VNDirect's
 * public chart service (no key; undocumented, so a failure just keeps what was last fetched). Share
 * prices are in thousands of đồng, indexes in points. Kept on this device, never synced.
 */

export interface Series {
  /** Seconds since the epoch, oldest first. */
  t: number[]
  /** Closing price of each day. */
  c: number[]
}

export interface Kept {
  fetchedAt: number
  /** Null → the service answered and has nothing under this symbol. */
  series: Series | null
}

export const MAX_AGE = 15 * 60 * 1000
export const RANGE_DAYS: Record<StockRange, number> = { '1m': 31, '3m': 92, '1y': 366 }
const URL_BASE = 'https://dchart-api.vndirect.com.vn/dchart/history'
const STORE_KEY = 'badumching:stock:'

export function parseSeries(body: unknown): Series | null {
  const { t, c } = (body ?? {}) as { t?: unknown; c?: unknown }
  if (!Array.isArray(t) || !Array.isArray(c) || t.length !== c.length) throw new Error('Unexpected price data')
  const keep = t.map((_, i) => i).filter((i) => Number.isFinite(t[i]) && Number.isFinite(c[i]))
  return keep.length ? { t: keep.map((i) => t[i] as number), c: keep.map((i) => c[i] as number) } : null
}

/** The part of a year's series the range asks for, counting back from its last day. */
export function slice(series: Series, range: StockRange): Series {
  const from = series.t[series.t.length - 1] - RANGE_DAYS[range] * 86400
  const i = series.t.findIndex((t) => t >= from)
  return { t: series.t.slice(i), c: series.c.slice(i) }
}

/** The last close against the one before it. */
export function change(series: Series): { price: number; diff: number; percent: number } {
  const price = series.c[series.c.length - 1]
  const before = series.c[series.c.length - 2] ?? price
  const diff = Math.round((price - before) * 100) / 100
  return { price, diff, percent: before ? (diff / before) * 100 : 0 }
}

const cache = new Map<string, Kept | undefined>()
const failed = new Set<string>()
const inFlight = new Map<string, Promise<void>>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function read(symbol: string): Kept | undefined {
  if (!cache.has(symbol)) {
    let kept: Kept | undefined
    try {
      kept = JSON.parse(localStorage.getItem(STORE_KEY + symbol) ?? 'null') ?? undefined
    } catch {
      kept = undefined
    }
    cache.set(symbol, kept)
  }
  return cache.get(symbol)
}

/** Fetch a year of the symbol unless a fresh copy is kept. A failure leaves the old copy in place. */
export function refreshStock(symbol: string, now = Date.now(), fetchImpl: typeof fetch = fetch): Promise<void> {
  const kept = read(symbol)
  if (kept && now - kept.fetchedAt < MAX_AGE) return Promise.resolve()
  const running = inFlight.get(symbol)
  if (running) return running
  const to = Math.floor(now / 1000)
  const from = to - (RANGE_DAYS['1y'] + 7) * 86400
  const job = fetchImpl(`${URL_BASE}?resolution=D&symbol=${encodeURIComponent(symbol)}&from=${from}&to=${to}`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`Prices answered ${res.status}`)
      const next: Kept = { fetchedAt: now, series: parseSeries(await res.json()) }
      cache.set(symbol, next)
      failed.delete(symbol)
      try {
        localStorage.setItem(STORE_KEY + symbol, JSON.stringify(next))
      } catch {
        /* no room: the copy in memory still serves this visit */
      }
    })
    .catch(() => {
      failed.add(symbol)
    })
    .finally(() => {
      inFlight.delete(symbol)
      emit()
    })
  inFlight.set(symbol, job)
  return job
}

/** For tests: forget everything in memory. */
export function resetStockCache() {
  cache.clear()
  failed.clear()
  inFlight.clear()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** A symbol's prices, kept fresh while `active` (the slide being looked at, in a visible tab). */
export function useStock(symbol: string, active: boolean): { kept?: Kept; failed: boolean } {
  const kept = useSyncExternalStore(subscribe, () => read(symbol), () => undefined)
  const down = useSyncExternalStore(subscribe, () => failed.has(symbol), () => false)

  useEffect(() => {
    if (!active) return
    const check = () => {
      if (document.visibilityState === 'visible') void refreshStock(symbol)
    }
    check()
    const timer = window.setInterval(check, 60 * 1000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [symbol, active])

  return { kept, failed: down }
}
