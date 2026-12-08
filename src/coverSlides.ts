import { SCENES, type CoverSlide, type SceneName } from './types'

/** What the cover can slide on to: reading what someone typed into a slide, and naming one. */

export type NewSlide = CoverSlide extends infer S ? (S extends CoverSlide ? Omit<S, 'id'> : never) : never

/** A ticker or index as the exchanges write it ("FPT", "VNINDEX", "VN30"), or null. */
export function parseSymbol(input: string): string | null {
  const s = input.trim().toUpperCase()
  return /^[A-Z0-9]{3,12}$/.test(s) ? s : null
}

export type Video = { kind: 'youtube'; id: string } | { kind: 'file'; url: string }

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/

/**
 * A YouTube link (only its id is ever used, so nothing else of the address reaches the frame), or a
 * direct https link to an .mp4 or .webm file. Anything else is null: no other page is embedded.
 */
export function parseVideoUrl(input: string): Video | null {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.hostname.replace(/^(www|m)\./, '')
  let id: string | null | undefined
  if (host === 'youtu.be') id = url.pathname.split('/')[1]
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const [, first, second] = url.pathname.split('/')
    id = first === 'watch' ? url.searchParams.get('v') : ['shorts', 'embed', 'live'].includes(first) ? second : null
  }
  if (id !== undefined) return id && YOUTUBE_ID.test(id) ? { kind: 'youtube', id } : null
  return url.protocol === 'https:' && /\.(mp4|webm)$/i.test(url.pathname) ? { kind: 'file', url: url.href } : null
}

export const SCENE_LABEL: Record<SceneName, string> = { waves: 'Waves', stars: 'Stars', terrain: 'Terrain' }

/** A slide from a kind and what was typed for it, or why that does not work. */
export function makeSlide(type: CoverSlide['type'], value: string): NewSlide | { error: string } {
  if (type === 'stock') {
    const symbol = parseSymbol(value)
    return symbol ? { type, symbol } : { error: 'A symbol is 3 to 12 letters or digits, like FPT or VNINDEX.' }
  }
  if (type === 'scene') {
    const scene = SCENES.find((s) => s === value.trim().toLowerCase())
    return scene ? { type, scene } : { error: `A scene is one of ${SCENES.join(', ')}.` }
  }
  return parseVideoUrl(value)
    ? { type: 'video', url: value.trim() }
    : { error: 'Paste a YouTube link, or an https link to an .mp4 or .webm file.' }
}

export function slideLabel(slide: CoverSlide | NewSlide): string {
  if (slide.type === 'stock') return `${slide.symbol} chart`
  if (slide.type === 'scene') return `${SCENE_LABEL[slide.scene]} scene`
  return 'Video'
}
