import type { IPicGo } from 'picgo'

const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
const INTERVAL_MS = 80
const CLEAR_LINE = '\r\x1b[2K'

export interface Spinner {
  /** Changes the text next to the spinner. */
  update: (text: string) => void
  /** Clears the spinner line, runs `fn` (which prints a log line), then draws the spinner again. */
  log: (fn: () => void) => void
  stop: () => void
}

const noopSpinner: Spinner = {
  update: () => undefined,
  log: fn => { fn() },
  stop: () => undefined
}

const isEnabled = (ctx: IPicGo, stream: NodeJS.WriteStream): boolean => {
  if (ctx.GUI_VERSION !== undefined) {
    return false
  }
  // `picgo -s` sets it; any truthy value means silent, like PicGo's logger.
  if (ctx.getConfig('silent')) {
    return false
  }
  return stream.isTTY && !process.env.CI
}

/**
 * A one-line spinner on stderr for the CLI, like the progress line `picgo upload` shows for PicGo
 * Cloud. It stays off in the GUI, in silent mode, and when stderr is not a terminal (pipes, CI),
 * so logs and `--format json` output stay clean.
 */
export const createSpinner = (ctx: IPicGo, stream: NodeJS.WriteStream = process.stderr): Spinner => {
  if (!isEnabled(ctx, stream)) {
    return noopSpinner
  }
  let text = ''
  let frame = 0
  let timer: NodeJS.Timeout | undefined

  const render = (): void => {
    const line = `${FRAMES[frame]} ${text}`
    // Keep it on one line so `\r` can redraw it.
    const width = stream.columns > 1 ? stream.columns - 1 : line.length
    stream.write(`${CLEAR_LINE}${line.slice(0, width)}`)
  }
  const start = (): void => {
    if (timer) {
      return
    }
    render()
    timer = setInterval(() => {
      frame = (frame + 1) % FRAMES.length
      render()
    }, INTERVAL_MS)
    // Never keep the process alive just for the spinner.
    timer.unref()
  }
  const clear = (): void => { stream.write(CLEAR_LINE) }

  return {
    update: value => {
      text = value
      if (timer) {
        render()
      } else {
        start()
      }
    },
    log: fn => {
      if (!timer) {
        fn()
        return
      }
      clear()
      fn()
      render()
    },
    stop: () => {
      if (timer) {
        clearInterval(timer)
        timer = undefined
        clear()
      }
    }
  }
}

export interface SpinnerLogger {
  info: (message: string) => void
  success: (message: string) => void
  warn: (message: string) => void
  error: (message: unknown) => void
}

/** `ctx.log` that moves the spinner out of the way for each line. */
export const spinnerLogger = (ctx: IPicGo, spinner: Spinner): SpinnerLogger => ({
  info: message => { spinner.log(() => { ctx.log.info(message) }) },
  success: message => { spinner.log(() => { ctx.log.success(message) }) },
  warn: message => { spinner.log(() => { ctx.log.warn(message) }) },
  error: message => { spinner.log(() => { ctx.log.error(message instanceof Error ? message : String(message)) }) }
})
