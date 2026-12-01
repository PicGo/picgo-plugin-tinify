export type ImageFormat = 'png' | 'jpeg' | 'webp' | 'avif' | 'jxl' | 'heic' | 'gif'

export const MIME_TYPES: Record<ImageFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  jxl: 'image/jxl',
  heic: 'image/heic',
  gif: 'image/gif'
}

const EXTNAMES: Record<ImageFormat, string> = {
  png: '.png',
  jpeg: '.jpg',
  webp: '.webp',
  avif: '.avif',
  jxl: '.jxl',
  heic: '.heic',
  gif: '.gif'
}

export const formatFromMime = (mime: string | undefined): ImageFormat | undefined => {
  const type = (mime ?? '').split(';')[0].trim().toLowerCase()
  const found = (Object.keys(MIME_TYPES) as ImageFormat[]).find(f => MIME_TYPES[f] === type)
  return found ?? (type === 'image/jpg' ? 'jpeg' : undefined)
}

const ascii = (buf: Buffer, start: number, end: number): string => buf.subarray(start, end).toString('latin1')

/** Reads the format from the file's magic bytes, so a wrong extension does not matter. */
export const detectFormat = (buf: Buffer): ImageFormat | undefined => {
  if (buf.length >= 8 && buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a) {
    return 'png'
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpeg'
  }
  if (buf.length >= 12 && ascii(buf, 0, 4) === 'RIFF' && ascii(buf, 8, 12) === 'WEBP') {
    return 'webp'
  }
  if (buf.length >= 6 && (ascii(buf, 0, 6) === 'GIF87a' || ascii(buf, 0, 6) === 'GIF89a')) {
    return 'gif'
  }
  // Bare JPEG XL codestream, or the JPEG XL container box.
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0x0a) {
    return 'jxl'
  }
  if (buf.length >= 12 && buf.readUInt32BE(0) === 0x0c && ascii(buf, 4, 8) === 'JXL ') {
    return 'jxl'
  }
  // ISO BMFF: the `ftyp` box names the brand.
  if (buf.length >= 12 && ascii(buf, 4, 8) === 'ftyp') {
    const brand = ascii(buf, 8, 12)
    if (brand === 'avif' || brand === 'avis') {
      return 'avif'
    }
    if (['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'].includes(brand)) {
      return 'heic'
    }
  }
  return undefined
}

/**
 * The extension for a file in `format`. Keeps the old spelling when it already names the
 * same format (`.jpeg`, `.JPG`), so a file that only got smaller keeps its name.
 */
export const extnameFor = (format: ImageFormat, current = ''): string => {
  const ext = current.toLowerCase()
  if (ext && (ext === EXTNAMES[format] || (format === 'jpeg' && ext === '.jpeg'))) {
    return current
  }
  return EXTNAMES[format]
}

/** Replaces the extension of `fileName` (or appends one), e.g. `a.png` → `a.webp`. */
export const replaceExtname = (fileName: string, extname: string): string => {
  const dot = fileName.lastIndexOf('.')
  const base = dot > 0 ? fileName.slice(0, dot) : fileName
  return `${base}${extname}`
}

export const currentExtname = (fileName: string): string => {
  const dot = fileName.lastIndexOf('.')
  return dot > 0 ? fileName.slice(dot) : ''
}

export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

export const formatRatio = (before: number, after: number): string => {
  if (before === 0) {
    return '0%'
  }
  const change = Math.round((after - before) / before * 100)
  return `${change > 0 ? '+' : ''}${change}%`
}
