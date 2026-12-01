import type { ImageFormat } from '../format'

export type ConvertFormat = 'avif' | 'webp' | 'jpeg' | 'png'
export type PreserveKey = 'copyright' | 'creation' | 'location'

export interface CompressOptions {
  /** Target format; undefined keeps the input format. */
  convert?: ConvertFormat
  /** Fill for transparent areas when converting to JPEG: `white`, `black` or `#RRGGBB`. */
  background?: string
  preserve?: PreserveKey[]
  signal?: AbortSignal
}

export interface CompressResult {
  buffer: Buffer
  format: ImageFormat
}

/**
 * A compression service. New engines implement this and register in `engines/index.ts`;
 * the upload hook and the CLI only talk to this interface.
 */
export interface CompressionEngine {
  readonly id: string
  /** Shown to users, e.g. in the CLI progress line. */
  readonly name: string
  /** Input formats the engine accepts. */
  readonly inputFormats: readonly ImageFormat[]
  compress: (input: Buffer, options: CompressOptions) => Promise<CompressResult>
  /** One line about remaining quota for the logs, if the engine knows it. */
  usage?: () => string | undefined
}

export interface EngineErrorOptions {
  /** Other images will fail the same way (bad key, quota used up), so batch work should stop. */
  fatal?: boolean
  /** The engine cannot read this file; it is skipped like any other unsupported file, not reported as a failure. */
  unsupported?: boolean
}

/** An error meant for the user. */
export class EngineError extends Error {
  readonly fatal: boolean
  readonly unsupported: boolean

  constructor (message: string, options: EngineErrorOptions = {}) {
    super(message)
    this.name = 'EngineError'
    this.fatal = options.fatal ?? false
    this.unsupported = options.unsupported ?? false
  }
}
