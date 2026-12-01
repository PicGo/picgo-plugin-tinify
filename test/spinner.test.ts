import type { IPicGo } from 'picgo'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSpinner } from '../src/spinner'

const fakeStream = (isTTY: boolean): NodeJS.WriteStream & { output: string } => {
  const stream = { isTTY, columns: 40, output: '', write: (chunk: string) => { stream.output += chunk; return true } }
  return stream as unknown as NodeJS.WriteStream & { output: string }
}

const fakeCtx = (extra: Record<string, unknown> = {}, config: Record<string, unknown> = {}): IPicGo => ({
  getConfig: (key: string) => config[key],
  ...extra
}) as unknown as IPicGo

const savedCI = process.env.CI

afterEach(() => {
  vi.useRealTimers()
  process.env.CI = savedCI
})

describe('createSpinner', () => {
  it('draws, steps aside for log lines and clears on stop', () => {
    delete process.env.CI
    vi.useFakeTimers()
    const stream = fakeStream(true)
    const spinner = createSpinner(fakeCtx(), stream)
    spinner.update('Compressing 0/2')
    expect(stream.output).toBe('\r\x1b[2K⠋ Compressing 0/2')
    vi.advanceTimersByTime(80)
    expect(stream.output.endsWith('⠙ Compressing 0/2')).toBe(true)

    stream.output = ''
    const order: string[] = []
    spinner.log(() => order.push(`log after "${stream.output}"`))
    expect(order).toEqual(['log after "\r\x1b[2K"'])
    expect(stream.output.endsWith('Compressing 0/2')).toBe(true)

    stream.output = ''
    spinner.update('a very long text that does not fit into forty columns')
    expect(stream.output.length).toBeLessThanOrEqual('\r\x1b[2K'.length + 39)

    stream.output = ''
    spinner.stop()
    expect(stream.output).toBe('\r\x1b[2K')
    vi.advanceTimersByTime(500)
    expect(stream.output).toBe('\r\x1b[2K')
  })

  it.each([
    ['in the GUI', fakeCtx({ GUI_VERSION: '3.0.0' }), true],
    ['in silent mode', fakeCtx({}, { silent: true }), true],
    ['when stderr is not a terminal', fakeCtx(), false]
  ])('stays off %s', (_, ctx, isTTY) => {
    delete process.env.CI
    const stream = fakeStream(isTTY)
    const spinner = createSpinner(ctx, stream)
    const logged: string[] = []
    spinner.update('Compressing')
    spinner.log(() => logged.push('line'))
    spinner.stop()
    expect(stream.output).toBe('')
    expect(logged).toEqual(['line'])
  })
})
