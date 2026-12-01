import { EngineError, type CompressionEngine, type CompressOptions } from './engines'
import { detectFormat, type ImageFormat } from './format'

export type CompressOutcome =
  | { status: 'compressed', buffer: Buffer, format: ImageFormat, inputFormat: ImageFormat, before: number, after: number }
  | { status: 'unsupported' }
  | { status: 'notSmaller' }

/**
 * Compresses one image. Files the engine cannot read, by magic bytes or by its own answer, come back
 * as `unsupported` instead of an error. Without a format conversion, a result that is not smaller than the input
 * is dropped (`notSmaller`), so the original stays untouched.
 */
export const compressImage = async (engine: CompressionEngine, input: Buffer, options: CompressOptions): Promise<CompressOutcome> => {
  const inputFormat = detectFormat(input)
  if (!inputFormat || !engine.inputFormats.includes(inputFormat)) {
    return { status: 'unsupported' }
  }
  let result
  try {
    result = await engine.compress(input, options)
  } catch (e) {
    if (e instanceof EngineError && e.unsupported) {
      return { status: 'unsupported' }
    }
    throw e
  }
  if (result.format === inputFormat && result.buffer.length >= input.length) {
    return { status: 'notSmaller' }
  }
  return { status: 'compressed', buffer: result.buffer, format: result.format, inputFormat, before: input.length, after: result.buffer.length }
}

/** Runs `fn` over `items` with at most `limit` in flight. */
export const mapLimit = async <T>(items: T[], limit: number, fn: (item: T, index: number) => Promise<void>): Promise<void> => {
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++
      await fn(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
}
