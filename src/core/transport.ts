/** Moves raw 32-byte reports to and from one keyboard. */
export interface Transport {
  send(report: Uint8Array): Promise<void>
  onReport(cb: (report: Uint8Array) => void): () => void
}

export class ViaError extends Error {
  constructor(public kind: 'timeout' | 'unsupported' | 'mismatch', message: string) { super(message) }
}

const REFUSED = 0xff

/** Sends one request at a time and waits for its own answer. */
export class Requests {
  private tail: Promise<unknown> = Promise.resolve()
  constructor(private transport: Transport, private timeoutMs: number) {}

  /** `echo`: how many argument bytes the answer repeats. Resolves to null when the keyboard refuses. */
  request(command: number, args: number[] = [], echo = 0): Promise<Uint8Array | null> {
    const next = this.tail.then(() => this.exchange(command, args, echo))
    this.tail = next.catch(() => {})
    return next
  }

  private exchange(command: number, args: number[], echo: number) {
    const report = new Uint8Array(32)
    report.set([command, ...args])
    return new Promise<Uint8Array | null>((resolve, reject) => {
      const finish = (end: () => void) => { clearTimeout(timer); stop(); end() }
      const stop = this.transport.onReport(r => {
        if (r[0] !== command && r[0] !== REFUSED) return
        for (let i = 1; i <= echo; i++) if (r[i] !== report[i]) return
        finish(() => resolve(r[0] === REFUSED ? null : r))
      })
      const timer = setTimeout(
        () => finish(() => reject(new ViaError('timeout', 'The keyboard did not answer'))), this.timeoutMs)
      this.transport.send(report).catch(e => finish(() => reject(new ViaError('timeout', String(e)))))
    })
  }
}
