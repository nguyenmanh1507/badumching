import { describe, expect, it } from 'vitest'
import { makeSlide, parseSymbol, parseVideoUrl } from './coverSlides'

describe('parseVideoUrl', () => {
  it('takes the id from every YouTube address form', () => {
    for (const url of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3s',
      'https://youtu.be/dQw4w9WgXcQ?si=abc',
      'https://m.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
    ]) {
      expect(parseVideoUrl(url), url).toEqual({ kind: 'youtube', id: 'dQw4w9WgXcQ' })
    }
  })

  it('takes a direct https video file', () => {
    expect(parseVideoUrl('https://example.com/a/clip.MP4?x=1')).toMatchObject({ kind: 'file' })
  })

  it('refuses everything else', () => {
    for (const url of [
      '',
      'not a link',
      'javascript:alert(1)',
      'data:video/mp4;base64,AAAA',
      'http://example.com/clip.mp4',
      'https://example.com/page.html',
      'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
      'https://youtube.com/watch?v=../../x',
      'https://youtube.com/@channel',
    ]) {
      expect(parseVideoUrl(url), url).toBeNull()
    }
  })
})

describe('makeSlide', () => {
  it('reads symbols and scenes, and says why not', () => {
    expect(parseSymbol(' vnindex ')).toBe('VNINDEX')
    expect(parseSymbol('FPT&x=1')).toBeNull()
    expect(makeSlide('scene', 'Waves')).toEqual({ type: 'scene', scene: 'waves' })
    expect(makeSlide('scene', 'lava')).toHaveProperty('error')
  })
})
