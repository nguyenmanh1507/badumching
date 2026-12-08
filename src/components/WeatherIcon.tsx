import type { ReactNode } from 'react'
import type { WeatherKind } from '../weather'

/** A cloud across the whole box, for skies that are only cloud. */
const CLOUD = <path d="M4.6 12.5h6.9a2.6 2.6 0 0 0 .3-5.2A3.6 3.6 0 0 0 4.9 6.9a2.8 2.8 0 0 0-.3 5.6z" />
/** A cloud in the upper part, leaving room for what falls from it. */
const HIGH_CLOUD = <path d="M4.6 9.6h6.9a2.4 2.4 0 0 0 .3-4.8A3.4 3.4 0 0 0 5 4.4a2.6 2.6 0 0 0-.4 5.2z" />

const SUN = (
  <>
    <circle cx="8" cy="8" r="2.8" />
    <path d="M8 1.6v1.3M8 13.1v1.3M1.6 8h1.3M13.1 8h1.3M3.5 3.5l.9.9M11.6 11.6l.9.9M3.5 12.5l.9-.9M11.6 4.4l.9-.9" />
  </>
)
const MOON = <path d="M12.8 10.1A5.2 5.2 0 0 1 5.9 3.2a5.2 5.2 0 1 0 6.9 6.9z" />

const GLYPHS: Record<WeatherKind, ReactNode> = {
  clear: SUN,
  partly: (
    <>
      <circle cx="5.6" cy="5.6" r="2.1" />
      <path d="M5.6 1.6v.9M1.6 5.6h.9M2.8 2.8l.6.6M8.4 2.8l-.6.6" />
      <path d="M6.6 13.2h5.2a2.2 2.2 0 0 0 .2-4.4 3 3 0 0 0-5.5-.4 2.4 2.4 0 0 0 .1 4.8z" />
    </>
  ),
  cloudy: CLOUD,
  fog: <path d="M2.5 5.5h11M2.5 8.5h11M4 11.5h8" />,
  drizzle: (
    <>
      {HIGH_CLOUD}
      <path d="M6 12v.6M10 12v.6M8 13.3v.6" />
    </>
  ),
  rain: (
    <>
      {HIGH_CLOUD}
      <path d="M6 11.5l-.7 2M8.6 11.5l-.7 2M11.2 11.5l-.7 2" />
    </>
  ),
  'heavy-rain': (
    <>
      {HIGH_CLOUD}
      <path d="M5.2 11.3l-1 2.7M7.8 11.3l-1 2.7M10.4 11.3l-1 2.7M13 11.3l-.6 1.6" />
    </>
  ),
  snow: (
    <>
      {HIGH_CLOUD}
      <circle cx="6" cy="12.4" r=".5" fill="currentColor" />
      <circle cx="10" cy="12.4" r=".5" fill="currentColor" />
      <circle cx="8" cy="14" r=".5" fill="currentColor" />
    </>
  ),
  'heavy-snow': (
    <>
      {HIGH_CLOUD}
      <circle cx="5" cy="12.2" r=".5" fill="currentColor" />
      <circle cx="8" cy="12.2" r=".5" fill="currentColor" />
      <circle cx="11" cy="12.2" r=".5" fill="currentColor" />
      <circle cx="6.5" cy="14.2" r=".5" fill="currentColor" />
      <circle cx="9.5" cy="14.2" r=".5" fill="currentColor" />
    </>
  ),
  storm: (
    <>
      {HIGH_CLOUD}
      <path d="M8.6 10.2 7 12.6h2l-1.4 2.2" />
    </>
  ),
  hail: (
    <>
      {HIGH_CLOUD}
      <circle cx="6" cy="12.6" r="1" />
      <circle cx="10" cy="12.6" r="1" />
    </>
  ),
}

/** The small weather glyph beside a card's date: 16 × 16 strokes in the current colour. */
export function WeatherIcon({ kind, night = false, size = 14 }: { kind: WeatherKind; night?: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {night && kind === 'clear' ? MOON : GLYPHS[kind]}
    </svg>
  )
}
