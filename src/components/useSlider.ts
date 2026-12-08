import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * The state of a natively scrolling, snapping row of full-width slides. `current` is the slide the
 * markers show (it follows the scroll, or a press at once); `settled` is the one the scroll came to
 * rest on, which is the only one that mounts anything heavy. The slide last looked at is remembered
 * on this device.
 */
export function useSlider(ids: string[], storeKey: string) {
  const track = useRef<HTMLDivElement>(null)
  const pending = useRef<number | null>(null)
  const [current, setCurrent] = useState(0)
  const [settled, setSettled] = useState(0)
  /** Said to screen readers once a move the person made has come to rest. */
  const [status, setStatus] = useState('')
  const idsRef = useRef(ids)
  useLayoutEffect(() => {
    idsRef.current = ids
  })

  const at = (el: HTMLElement) => Math.max(0, Math.min(idsRef.current.length - 1, Math.round(el.scrollLeft / (el.clientWidth || 1))))

  const settle = useCallback(
    (announce: boolean) => {
      const el = track.current
      if (!el) return
      const i = at(el)
      pending.current = null
      setCurrent(i)
      setSettled(i)
      if (announce) setStatus(`Slide ${i + 1} of ${idsRef.current.length}`)
      try {
        localStorage.setItem(storeKey, idsRef.current[i])
      } catch {
        /* private mode: the cover just opens on its picture next time */
      }
    },
    [storeKey],
  )

  const go = useCallback(
    (index: number, instant = false) => {
      const el = track.current
      if (!el) return
      const i = Math.max(0, Math.min(idsRef.current.length - 1, index))
      const left = i * el.clientWidth
      pending.current = i
      setCurrent(i)
      if (Math.abs(el.scrollLeft - left) < 1) return settle(false)
      el.scrollTo({ left, behavior: instant ? 'instant' : 'auto' })
      if (instant) settle(false)
    },
    [settle],
  )

  // Open on the slide last looked at.
  useLayoutEffect(() => {
    let id: string | null = null
    try {
      id = localStorage.getItem(storeKey)
    } catch {
      /* nothing remembered */
    }
    const i = id ? idsRef.current.indexOf(id) : -1
    if (i > 0) go(i, true)
  }, [storeKey, go])

  // A slide just added is shown; after one is removed, take stock of where the scroll ended up.
  const count = useRef(ids.length)
  useEffect(() => {
    const before = count.current
    count.current = ids.length
    if (ids.length > before) go(ids.length - 1)
    else if (ids.length < before) settle(false)
  }, [ids.length, go, settle])

  useEffect(() => {
    const el = track.current
    if (!el) return
    const native = 'onscrollend' in window
    let raf = 0
    let timer = 0
    const onScroll = () => {
      if (!native) {
        window.clearTimeout(timer)
        timer = window.setTimeout(() => settle(true), 140)
      }
      if (pending.current !== null || raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        setCurrent(at(el))
      })
    }
    const onEnd = () => settle(true)
    // A finger or wheel takes over from a press still on its way.
    const takeOver = () => {
      pending.current = null
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    if (native) el.addEventListener('scrollend', onEnd)
    el.addEventListener('pointerdown', takeOver)
    el.addEventListener('wheel', takeOver, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('scrollend', onEnd)
      el.removeEventListener('pointerdown', takeOver)
      el.removeEventListener('wheel', takeOver)
    }
  }, [settle])

  /** Previous and next build on the slide already being scrolled to. */
  const step = (by: number) => go((pending.current ?? current) + by)

  return { track, current: Math.min(current, ids.length - 1), settled: Math.min(settled, ids.length - 1), status, go, step }
}
