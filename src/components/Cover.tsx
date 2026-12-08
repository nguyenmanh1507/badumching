import { useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { CoverCredit, CoverSlide } from '../types'
import { slideLabel } from '../coverSlides'
import { useSlider } from './useSlider'
import { SlideForm } from './SlideForm'
import { StockSlide } from './StockSlide'
import { VideoSlide } from './VideoSlide'
import { SceneSlide } from './SceneSlide'
import { useStore } from '../store'
import { trackUnsplashUse } from '../unsplash'
import { UnsplashPicker } from './UnsplashPicker'
import { useDismiss } from './dismiss'
import { COVER, optimizeImage } from '../images'

interface Props {
  cover?: string
  /** Vertical crop, 0–100; only meaningful with a cover image. */
  pos: number
  credit?: CoverCredit
  /** Seed for the Unsplash search, e.g. the page name. */
  searchHint?: string
  onCover(cover?: string, credit?: CoverCredit): void
  onPos(pos: number): void
  /** Hide the banner entirely; the view offers an "Add cover" button to undo. */
  onHide(): void
  /** The page whose cover this is; null for the week. */
  listId: string | null
  /** Charts, 3D scenes and videos after the picture. */
  slides?: CoverSlide[]
}

export interface CoverHandle {
  upload(): void
  unsplash(): void
  reposition(): void
  remove(): void
}

const NO_SLIDES: CoverSlide[] = []

/** Page cover: accent gradient placeholder, upload, Unsplash, reposition-by-drag, remove, and any
 *  slides after the picture. The picture is the cover's own background and the first slide is a
 *  clear window onto it, so the other slides pass over it. The actions live in a ⋯ menu that
 *  appears on hover, and a view can drive the picture's actions through the ref. */
export function Cover({ cover, pos: savedPos, credit, searchHint, onCover, onPos, onHide, listId, slides = NO_SLIDES, ref }: Props & { ref?: Ref<CoverHandle> }) {
  const addSlide = useStore((s) => s.addCoverSlide)
  const removeSlide = useStore((s) => s.removeCoverSlide)
  const setStockRange = useStore((s) => s.setStockRange)
  const ids = ['picture', ...slides.map((s) => s.id)]
  const { track, current, settled, status, go, step } = useSlider(ids, `badumching:cover:${listId ?? 'week'}`)
  const [adding, setAdding] = useState<CoverSlide['type'] | null>(null)
  const many = slides.length > 0
  const shown = current > 0 ? slides[current - 1] : undefined
  const unsplashKey = useStore((s) => s.data.settings.unsplashKey)
  const fileRef = useRef<HTMLInputElement>(null)
  const [unsplashOpen, setUnsplashOpen] = useState(false)
  // Non-null while in reposition mode; committed on Save, discarded on Cancel.
  const [draftPos, setDraftPos] = useState<number | null>(null)
  const drag = useRef<{ startY: number; startPos: number; height: number } | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  /** A new cover is being prepared: a sheen sweeps the banner until it lands. */
  const [busy, setBusy] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useDismiss(menuRef, menuOpen, () => setMenuOpen(false))
  const pick = (fn: () => void) => () => {
    setMenuOpen(false)
    fn()
  }
  useImperativeHandle(
    ref,
    () => ({
      upload: () => {
        go(0)
        fileRef.current?.click()
      },
      unsplash: () => {
        go(0)
        setUnsplashOpen(true)
      },
      reposition: () => {
        go(0, true)
        setDraftPos(savedPos)
      },
      remove: () => onCover(undefined),
    }),
    [savedPos, onCover, go],
  )

  const repositioning = draftPos !== null
  const pos = draftPos ?? savedPos

  return (
    <div
      className={
        'cover' +
        (cover ? '' : ' placeholder') +
        (repositioning ? ' repositioning' : '') +
        (busy ? ' busy' : '') +
        (many ? ' has-slides' : '') +
        (current > 0 ? ' on-slide' : '') +
        (shown?.type === 'video' ? ' on-video' : '')
      }
      {...(many ? { role: 'region', 'aria-roledescription': 'carousel', 'aria-label': 'Cover' } : {})}
      style={cover ? { backgroundImage: `url(${cover})`, backgroundPositionY: `${pos}%` } : undefined}
      onPointerDown={(e) => {
        if (!repositioning) return
        drag.current = { startY: e.clientY, startPos: pos, height: e.currentTarget.clientHeight }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (!repositioning || !drag.current) return
        const dy = e.clientY - drag.current.startY
        const next = drag.current.startPos - (dy / drag.current.height) * 100
        setDraftPos(Math.max(0, Math.min(100, next)))
      }}
      onPointerUp={() => {
        drag.current = null
      }}
    >
      {many && !repositioning && (
        <div className="cover-arrows" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" className="prev" aria-label="Previous slide" aria-disabled={current === 0} onClick={() => step(-1)}>
            ‹
          </button>
          <button type="button" className="next" aria-label="Next slide" aria-disabled={current === ids.length - 1} onClick={() => step(1)}>
            ›
          </button>
        </div>
      )}
      <div className="cover-track" ref={track} {...(many ? { tabIndex: 0, role: 'group', 'aria-label': 'Slides' } : {})}>
        <div className="cover-slide" {...(many ? { role: 'group', 'aria-roledescription': 'slide', 'aria-label': `1 of ${ids.length}: picture` } : {})}>
          {repositioning && <span className="cover-hint">Drag to reposition</span>}
          {cover && credit && !repositioning && (
            <a
              className="cover-credit"
              href={credit.url}
              target="_blank"
              rel="noreferrer"
              onPointerDown={(e) => e.stopPropagation()}
            >
              Photo: {credit.name} / Unsplash
            </a>
          )}
        </div>
        {slides.map((slide, i) => (
          <div
            key={slide.id}
            className="cover-slide extra"
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 2} of ${ids.length}: ${slideLabel(slide)}`}
            // A press on a slide is for the slide, not the page's "click empty space to write".
            onClick={(e) => e.stopPropagation()}
          >
            {slide.type === 'stock' ? (
              <StockSlide
                symbol={slide.symbol}
                range={slide.range ?? '3m'}
                active={settled === i + 1}
                onRange={(range) => setStockRange(listId, slide.id, range)}
              />
            ) : slide.type === 'video' ? (
              <VideoSlide url={slide.url} active={settled === i + 1} />
            ) : (
              <SceneSlide scene={slide.scene} active={settled === i + 1} />
            )}
          </div>
        ))}
      </div>
      {many && !repositioning && (
        <nav className="cover-dots" aria-label="Choose a slide" onPointerDown={(e) => e.stopPropagation()}>
          {ids.map((id, i) => (
            <button
              key={id}
              type="button"
              aria-label={`Go to slide ${i + 1}: ${i ? slideLabel(slides[i - 1]) : 'picture'}`}
              aria-current={i === current}
              onClick={() => go(i)}
            />
          ))}
        </nav>
      )}
      <p className="cover-status" role="status">
        {many ? status : ''}
      </p>
      {/* Keep button presses out of the drag handler — capturing the pointer
          on the cover would swallow the buttons' click events. */}
      <div className={'cover-actions' + (menuOpen ? ' open' : '')} onPointerDown={(e) => e.stopPropagation()}>
        {repositioning ? (
          <>
            <button
              onClick={() => {
                onPos(pos)
                setDraftPos(null)
              }}
            >
              Save position
            </button>
            <button onClick={() => setDraftPos(null)}>Cancel</button>
          </>
        ) : (
          <div className="more-wrap" ref={menuRef}>
            <button
              className={'cover-more' + (menuOpen ? ' open' : '')}
              aria-label="Cover options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
                <circle cx="3" cy="8" r="1.4" />
                <circle cx="8" cy="8" r="1.4" />
                <circle cx="13" cy="8" r="1.4" />
              </svg>
            </button>
            {menuOpen && (
              <div className="head-menu cover-menu" role="menu">
                {shown ? (
                  <button role="menuitem" onClick={pick(() => removeSlide(listId, shown.id))}>
                    Remove this slide
                  </button>
                ) : (
                  <>
                    <button role="menuitem" onClick={() => pick(() => fileRef.current?.click())()}>
                      {cover ? 'Change cover' : 'Upload a cover'}
                    </button>
                    <button role="menuitem" onClick={pick(() => setUnsplashOpen(true))}>
                      Pick from Unsplash
                    </button>
                    {cover && (
                      <button role="menuitem" onClick={pick(() => setDraftPos(savedPos))}>
                        Reposition
                      </button>
                    )}
                    {cover && (
                      <button role="menuitem" onClick={pick(() => onCover(undefined))}>
                        Remove
                      </button>
                    )}
                  </>
                )}
                <div className="menu-sep" role="separator" />
                <button role="menuitem" onClick={pick(() => setAdding('stock'))}>
                  Add a stock chart
                </button>
                <button role="menuitem" onClick={pick(() => setAdding('scene'))}>
                  Add a 3D scene
                </button>
                <button role="menuitem" onClick={pick(() => setAdding('video'))}>
                  Add a video
                </button>
                <div className="menu-sep" role="separator" />
                <button role="menuitem" onClick={pick(onHide)}>
                  Hide cover
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) {
            setBusy(true)
            void optimizeImage(file, COVER)
              .then((url) => onCover(url))
              .finally(() => setBusy(false))
          }
          e.target.value = ''
        }}
      />
      {adding && <SlideForm type={adding} onAdd={(slide) => addSlide(listId, slide)} onClose={() => setAdding(null)} />}
      {unsplashOpen && (
        <UnsplashPicker
          initialQuery={searchHint}
          onClose={() => setUnsplashOpen(false)}
          onPick={(photo) => {
            if (unsplashKey) trackUnsplashUse(unsplashKey, photo)
            onCover(photo.regular, photo.credit)
            setUnsplashOpen(false)
          }}
        />
      )}
    </div>
  )
}
