import { beforeEach, describe, expect, it, vi } from 'vitest'
import { change, MAX_AGE, parseSeries, read, refreshStock, resetStockCache, slice } from './stocks'

const DAY = 86400
const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response)

beforeEach(() => resetStockCache())

describe('stocks', () => {
  it('reads closes, skipping holes', () => {
    expect(parseSeries({ t: [1, 2, 3], c: [10, null, 12] })).toEqual({ t: [1, 3], c: [10, 12] })
    expect(parseSeries({ t: [], c: [] })).toBeNull()
    expect(() => parseSeries({ s: 'error' })).toThrow()
  })

  it('cuts a range back from the last day and compares the last two closes', () => {
    const series = { t: [0, 80 * DAY, 119 * DAY, 120 * DAY], c: [1, 2, 20, 19] }
    expect(slice(series, '1m').c).toEqual([20, 19])
    expect(change(series)).toMatchObject({ price: 19, diff: -1, percent: -5 })
  })

  it('fetches once while fresh, and keeps the old copy when a later fetch fails', async () => {
    const good = answer({ t: [1], c: [10] })
    await refreshStock('AAA', 1000, good)
    await refreshStock('AAA', 2000, good)
    expect(good).toHaveBeenCalledTimes(1)
    await refreshStock('AAA', 1000 + MAX_AGE + 1, answer({}, false))
    expect(read('AAA')?.series).toEqual({ t: [1], c: [10] })
  })
})
