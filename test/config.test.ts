import type { IPicGo } from 'picgo'
import { describe, expect, it } from 'vitest'
import { ConfigError, getSettings, parseBackground, parseConvert, parseMinSize, parsePreserve, pluginConfig } from '../src/config'
import { en, type ILocalesKey } from '../src/i18n/en'

const $T = (key: ILocalesKey): string => en[key]

const fakeCtx = (config: Record<string, unknown> | undefined): IPicGo => ({
  getConfig: () => config
}) as unknown as IPicGo

describe('config parsing', () => {
  it('reads the target format', () => {
    expect(parseConvert($T, undefined)).toBeUndefined()
    expect(parseConvert($T, 'none')).toBeUndefined()
    expect(parseConvert($T, 'WEBP')).toBe('webp')
    expect(parseConvert($T, 'jpg')).toBe('jpeg')
    expect(() => parseConvert($T, 'jxl')).toThrow(ConfigError)
  })

  it('reads the JPEG background', () => {
    expect(parseBackground($T, '')).toBe('white')
    expect(parseBackground($T, 'Black')).toBe('black')
    expect(parseBackground($T, '#00ff00')).toBe('#00ff00')
    expect(() => parseBackground($T, '#000')).toThrow(ConfigError)
  })

  it('reads metadata keys from a list or a string', () => {
    expect(parsePreserve($T, ['copyright', 'location'])).toEqual(['copyright', 'location'])
    expect(parsePreserve($T, 'creation, copyright')).toEqual(['creation', 'copyright'])
    expect(parsePreserve($T, '')).toEqual([])
    expect(() => parsePreserve($T, ['gps'])).toThrow(ConfigError)
  })

  it('reads the minimum size in KB', () => {
    expect(parseMinSize($T, undefined)).toBe(0)
    expect(parseMinSize($T, '10')).toBe(10240)
    expect(parseMinSize($T, 0.5)).toBe(512)
    expect(() => parseMinSize($T, '-1')).toThrow(ConfigError)
    expect(() => parseMinSize($T, 'abc')).toThrow(ConfigError)
  })
})

describe('getSettings', () => {
  it('needs an API key', () => {
    expect(() => getSettings(fakeCtx(undefined), $T, {})).toThrow(en.TINIFY_NO_API_KEY)
  })

  it('prefers TINYPNG_API_KEY over the saved key', () => {
    const settings = getSettings(fakeCtx({ tinypngApiKey: 'saved' }), $T, { TINYPNG_API_KEY: 'env' })
    expect(settings.tinypngApiKey).toBe('env')
  })

  it('fills defaults', () => {
    expect(getSettings(fakeCtx({ tinypngApiKey: 'k' }), $T, {})).toEqual({
      engine: 'tinypng',
      tinypngApiKey: 'k',
      convert: undefined,
      background: 'white',
      preserve: [],
      minSizeBytes: 0
    })
  })

  it('rejects an unknown engine', () => {
    expect(() => getSettings(fakeCtx({ engine: 'squoosh', tinypngApiKey: 'k' }), $T, {})).toThrow(ConfigError)
  })
})

describe('pluginConfig', () => {
  it('lists the fields with saved values as defaults', () => {
    const fields = pluginConfig(fakeCtx({ tinypngApiKey: 'k', convert: 'webp', preserve: ['creation'] }), $T)
    expect(fields.map(f => f.name)).toEqual(['engine', 'tinypngApiKey', 'convert', 'background', 'preserve', 'minSize'])
    expect(fields.find(f => f.name === 'convert')?.default).toBe('webp')
    const preserve = fields.find(f => f.name === 'preserve')
    expect(preserve?.default).toEqual(['creation'])
    expect((preserve?.choices as Array<{ value: string, checked: boolean }>).filter(c => c.checked).map(c => c.value)).toEqual(['creation'])
  })
})
