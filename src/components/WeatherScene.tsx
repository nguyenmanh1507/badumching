import { useEffect, useRef } from 'react'
import type { WeatherKind } from '../weather'
import { STILL_TIME, isDarkColor, paintScene, type SceneOptions } from '../weatherScene'

/** At most this many frames a second: the weather is slow, and the battery is not. */
const FRAME_MS = 1000 / 30

interface Props {
  kind: WeatherKind
  night: boolean
  /** Move (today's card); otherwise one still frame. Reduced motion, a hidden tab or an off-screen card also hold it still. */
  animate: boolean
  seed: number
}

/** The animated weather under a day card. Decorative: hidden from screen readers and from the pointer. */
export function WeatherScene({ kind, night, animate, seed }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const box = canvas?.parentElement
    const ctx = canvas?.getContext('2d')
    if (!canvas || !box || !ctx) return

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const scheme = window.matchMedia('(prefers-color-scheme: dark)')
    const readDark = () => isDarkColor(getComputedStyle(box).getPropertyValue('--surface'))
    const opts: SceneOptions = { kind, night, seed, dark: readDark() }
    let w = 0
    let h = 0
    let onScreen = true
    let raf = 0
    let last = 0

    const running = () => animate && !reduce.matches && onScreen && document.visibilityState === 'visible'
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (now - last < FRAME_MS) return
      last = now
      paintScene(ctx, w, h, now / 1000, opts, false)
    }
    const sync = () => {
      cancelAnimationFrame(raf)
      raf = 0
      if (running()) raf = requestAnimationFrame(frame)
      else paintScene(ctx, w, h, STILL_TIME, opts, true)
    }
    const retheme = () => {
      opts.dark = readDark()
      sync()
    }

    const resize = new ResizeObserver(([entry]) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = entry.contentRect.width
      h = entry.contentRect.height
      canvas.width = Math.max(1, Math.round(w * dpr))
      canvas.height = Math.max(1, Math.round(h * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      sync()
    })
    resize.observe(box)

    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      sync()
    })
    seen.observe(box)

    // Theme and look live on <html>; a change there can turn the card's surface dark or light.
    const themeWatch = new MutationObserver(retheme)
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-look'] })

    document.addEventListener('visibilitychange', sync)
    reduce.addEventListener('change', sync)
    scheme.addEventListener('change', retheme)
    return () => {
      cancelAnimationFrame(raf)
      resize.disconnect()
      seen.disconnect()
      themeWatch.disconnect()
      document.removeEventListener('visibilitychange', sync)
      reduce.removeEventListener('change', sync)
      scheme.removeEventListener('change', retheme)
    }
  }, [kind, night, animate, seed])

  return (
    <div className="weather-scene" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  )
}
