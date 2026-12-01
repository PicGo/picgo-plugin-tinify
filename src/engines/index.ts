import type { IPicGo } from 'picgo'
import { apiOverride, type EngineId, type Settings } from '../config'
import type { ImageFormat } from '../format'
import { createPicGoTransport, type HttpTransport } from '../http'
import type { Translate } from '../i18n'
import { TINYPNG_INPUT_FORMATS, TinyPngEngine } from './tinypng'
import type { CompressionEngine } from './types'

export type { CompressionEngine, CompressOptions, CompressResult, ConvertFormat, PreserveKey } from './types'
export { EngineError } from './types'

/** Formats each engine accepts, known before any key is checked. */
export const ENGINE_INPUT_FORMATS: Record<EngineId, readonly ImageFormat[]> = {
  tinypng: TINYPNG_INPUT_FORMATS
}

/** Builds the engine chosen in the config. Add a case here for each new engine. */
export const createEngine = (ctx: IPicGo, settings: Settings, $T: Translate, transport: HttpTransport = createPicGoTransport(ctx)): CompressionEngine => {
  switch (settings.engine) {
    case 'tinypng':
      return new TinyPngEngine({ apiKey: settings.tinypngApiKey, transport, $T, baseUrl: apiOverride() })
  }
}
