import type { StockRange } from '../types'
import { change, slice, useStock } from '../stocks'

const RANGES: { id: StockRange; label: string; name: string }[] = [
  { id: '1m', label: '1M', name: 'One month' },
  { id: '3m', label: '3M', name: 'Three months' },
  { id: '1y', label: '1Y', name: 'One year' },
]

const number = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const W = 600
const H = 100

interface Props {
  symbol: string
  range: StockRange
  active: boolean
  onRange(range: StockRange): void
}

/** A symbol's closing prices on the cover. Colours follow Vietnam's boards: green up, red down, amber flat. */
export function StockSlide({ symbol, range, active, onRange }: Props) {
  const { kept, failed } = useStock(symbol, active)
  const series = kept?.series ? slice(kept.series, range) : null

  if (!series) {
    return (
      <div className="slide-stock empty">
        <strong>{symbol}</strong>
        <span>
          {kept && !kept.series
            ? 'No prices under this symbol.'
            : failed
              ? 'Could not load prices. They will be tried again shortly.'
              : 'Loading prices…'}
        </span>
      </div>
    )
  }

  const { price, diff, percent } = change(kept!.series!)
  const trend = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat'
  const low = Math.min(...series.c)
  const span = Math.max(...series.c) - low || 1
  const step = series.c.length > 1 ? W / (series.c.length - 1) : 0
  const line = series.c.map((c, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)} ${(H - 4 - ((c - low) / span) * (H - 8)).toFixed(1)}`).join('')
  const lastDay = new Date(series.t[series.t.length - 1] * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

  return (
    <div className={`slide-stock ${trend}`}>
      <div className="stock-head">
        <strong>{symbol}</strong>
        <span className="stock-price">{number(price)}</span>
        <span className="stock-change">
          {trend === 'up' ? '▲' : trend === 'down' ? '▼' : '■'} {number(Math.abs(diff))} ({number(Math.abs(percent))}%)
        </span>
        <span className="stock-when" title={`Fetched ${new Date(kept!.fetchedAt).toLocaleString()} from VNDirect`}>
          Close {lastDay}
          {failed ? ' · offline' : ''}
        </span>
        <span className="stock-ranges" role="group" aria-label="Time range">
          {RANGES.map((r) => (
            <button key={r.id} type="button" aria-label={r.name} aria-pressed={range === r.id} onClick={() => onRange(r.id)}>
              {r.label}
            </button>
          ))}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${symbol} closing prices`}>
        <path className="stock-area" d={`${line}L${W} ${H}L0 ${H}Z`} />
        <path className="stock-line" d={line} />
      </svg>
    </div>
  )
}
