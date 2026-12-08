import { useEffect, useRef, useState } from 'react'
import type { SceneName } from '../types'
import { SCENE_LABEL } from '../coverSlides'
import type { CoverScene } from '../coverScene'

const FRAME_MS = 1000 / 30
/** The moment a held scene shows. */
const STILL = 4

/**
 * A 3D scene on the cover. It exists only while its slide is the one shown, and holds still for
 * reduced motion, a hidden tab or a cover scrolled out of view. Without WebGL, the accent gradient stays.
 */
export function SceneSlide({ scene, active }: { scene: SceneName; active: boolean }) {
  return <div className="slide-scene">{active && <SceneCanvas scene={scene} />}</div>
}

function SceneCanvas({ scene }: { scene: SceneName }) {
  const host = useRef<HTMLDivElement>(null)
  const [none, setNone] = useState(false)

  useEffect(() => {
    const box = host.current
    if (!box) return
    // A fresh canvas each time: a context given back cannot be asked for again from the same one.
    const canvas = document.createElement('canvas')
    box.append(canvas)

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const scheme = window.matchMedia('(prefers-color-scheme: dark)')
    let three: CoverScene | null = null
    let gone = false
    let onScreen = true
    let raf = 0
    let last = 0

    const paint = () => {
      const css = getComputedStyle(box)
      // The computed colours of the box, since three.js cannot read color-mix().
      three?.recolor(css.color, css.backgroundColor)
    }
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (now - last < FRAME_MS) return
      last = now
      three?.draw(now / 1000)
    }
    const sync = () => {
      cancelAnimationFrame(raf)
      if (!three) return
      if (!reduce.matches && onScreen && document.visibilityState === 'visible') raf = requestAnimationFrame(frame)
      else three.draw(STILL)
    }
    const retheme = () => {
      paint()
      sync()
    }

    const resize = new ResizeObserver(() => {
      three?.resize(box.clientWidth, box.clientHeight)
      sync()
    })
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      sync()
    })
    const theme = new MutationObserver(retheme)

    void import('../coverScene')
      .then(({ createCoverScene }) => {
        if (gone) return
        three = createCoverScene(canvas, scene)
        if (!three) return setNone(true)
        paint()
        resize.observe(box)
        seen.observe(box)
        theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-look', 'data-accent', 'style'] })
        document.addEventListener('visibilitychange', sync)
        reduce.addEventListener('change', sync)
        scheme.addEventListener('change', retheme)
      })
      .catch(() => !gone && setNone(true))

    return () => {
      gone = true
      cancelAnimationFrame(raf)
      resize.disconnect()
      seen.disconnect()
      theme.disconnect()
      document.removeEventListener('visibilitychange', sync)
      reduce.removeEventListener('change', sync)
      scheme.removeEventListener('change', retheme)
      three?.dispose()
      canvas.remove()
    }
  }, [scene])

  return <div ref={host} className={'scene-host' + (none ? ' none' : '')} role="img" aria-label={`${SCENE_LABEL[scene]} 3D scene`} />
}
