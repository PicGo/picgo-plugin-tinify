import { describe, expect, it } from 'vitest'
import { detectFormat, extnameFor, formatFromMime, formatRatio, replaceExtname } from '../src/format'
import { fakeImage } from './helpers/mockTinify'

describe('detectFormat', () => {
  it.each(['png', 'jpeg', 'webp', 'avif', 'heic', 'jxl', 'gif'] as const)('reads %s magic bytes', format => {
    expect(detectFormat(fakeImage(format))).toBe(format)
  })

  it('returns undefined for other files', () => {
    expect(detectFormat(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeUndefined()
    expect(detectFormat(Buffer.alloc(0))).toBeUndefined()
  })
})

describe('file names', () => {
  it('maps MIME types', () => {
    expect(formatFromMime('image/webp')).toBe('webp')
    expect(formatFromMime('image/jpeg; charset=binary')).toBe('jpeg')
    expect(formatFromMime('application/json')).toBeUndefined()
  })

  it('keeps an existing spelling of the same format', () => {
    expect(extnameFor('jpeg', '.JPEG')).toBe('.JPEG')
    expect(extnameFor('jpeg', '.png')).toBe('.jpg')
    expect(extnameFor('webp')).toBe('.webp')
  })

  it('replaces or appends the extension', () => {
    expect(replaceExtname('a.b.png', '.webp')).toBe('a.b.webp')
    expect(replaceExtname('noext', '.png')).toBe('noext.png')
    expect(replaceExtname('.hidden', '.png')).toBe('.hidden.png')
  })

  it('formats the size change', () => {
    expect(formatRatio(1000, 330)).toBe('-67%')
    expect(formatRatio(100, 120)).toBe('+20%')
  })
})
