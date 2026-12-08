import { useState } from 'react'
import { parseVideoUrl } from '../coverSlides'

/**
 * A video on the cover. Nothing plays by itself: YouTube shows its still until pressed, and the
 * player is taken away when the slide is left, which stops its sound.
 */
export function VideoSlide({ url, active }: { url: string; active: boolean }) {
  const video = parseVideoUrl(url)
  const [playing, setPlaying] = useState(false)
  // Leaving the slide forgets that it was playing (set during render, so no frame shows the old player).
  if (playing && !active) setPlaying(false)

  if (!video) return <div className="slide-video empty">This video link cannot be played.</div>

  if (video.kind === 'file') {
    return <div className="slide-video">{active && <video src={video.url} controls playsInline preload="metadata" />}</div>
  }

  const still = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`
  return (
    <div className="slide-video">
      {playing && active ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&playsinline=1`}
          title="Video"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button type="button" className="video-still" aria-label="Play video" onClick={() => setPlaying(true)}>
          {active && <img src={still} alt="" />}
          <span className="video-play" aria-hidden="true">
            ▶
          </span>
        </button>
      )}
    </div>
  )
}
