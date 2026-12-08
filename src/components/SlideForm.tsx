import { useState, type FormEvent } from 'react'
import { SCENES, type CoverSlide } from '../types'
import { makeSlide, SCENE_LABEL, type NewSlide } from '../coverSlides'
import { Modal } from './Modal'

const COPY = {
  stock: { title: 'Add a stock chart', label: 'Symbol', placeholder: 'VNINDEX, FPT, VCB…', help: 'A stock or index on HOSE, HNX or UPCoM. Add one slide for each.' },
  video: { title: 'Add a video', label: 'Link', placeholder: 'https://youtu.be/…', help: 'A YouTube link, or an https link to an .mp4 or .webm file.' },
  scene: { title: 'Add a 3D scene', label: 'Scene', placeholder: '', help: 'Drawn in your accent colour.' },
}

/** The small window behind the cover menu's "Add …" items. */
export function SlideForm({ type, onAdd, onClose }: { type: CoverSlide['type']; onAdd(slide: NewSlide): void; onClose(): void }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const copy = COPY[type]

  const add = (input: string) => {
    const slide = makeSlide(type, input)
    if ('error' in slide) return setError(slide.error)
    onAdd(slide)
    onClose()
  }

  return (
    <Modal label={copy.title} onClose={onClose} press="mousedown">
      <form
        className="modal"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          add(value)
        }}
      >
        <h2>{copy.title}</h2>
        <p className="modal-sub">{copy.help}</p>
        <div className="field">
          {type === 'scene' ? (
            <div className="theme-seg" role="group" aria-label={copy.label}>
              {SCENES.map((s) => (
                <button key={s} type="button" onClick={() => add(s)}>
                  {SCENE_LABEL[s]}
                </button>
              ))}
            </div>
          ) : (
            <input
              className="text-field"
              aria-label={copy.label}
              placeholder={copy.placeholder}
              value={value}
              autoFocus
              onChange={(e) => {
                setValue(e.target.value)
                setError(null)
              }}
            />
          )}
          {error && (
            <p className="field-help" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="ghost-btn" onClick={onClose}>
            Cancel
          </button>
          {type !== 'scene' && (
            <button type="submit" className="primary-btn" disabled={!value.trim()}>
              Add
            </button>
          )}
        </div>
      </form>
    </Modal>
  )
}
