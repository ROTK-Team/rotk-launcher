/**
 * The asset pass the launcher starts by itself (at startup and every quarter
 * of an hour) can be stopped: a pack download resumes from its `.part` file
 * on the next pass. A pass the player asked for (Play, Verify) cannot.
 */
export class BackgroundAssetPass {
  private running: Promise<unknown> | null = null;
  private controller: AbortController | null = null;
  private held = false;

  /** Whether a launcher-started pass is running. */
  get active(): boolean {
    return this.running !== null;
  }

  /** The running pass, for a pass the player asked for to wait on. */
  get settled(): Promise<unknown> {
    return this.running ?? Promise.resolve();
  }

  /**
   * Runs `pass` unless one is already running or the passes are held.
   * Resolves when it has settled; its failures are swallowed.
   */
  async run(pass: (signal: AbortSignal) => Promise<unknown>): Promise<void> {
    if (this.running || this.held) return;
    const controller = new AbortController();
    this.controller = controller;
    this.running = pass(controller.signal).catch(() => undefined);
    try {
      await this.running;
    } finally {
      this.running = null;
      this.controller = null;
    }
  }

  /**
   * Stops the running pass, if any, and waits for it to settle. No new pass
   * starts until `release()`. A pack already extracting finishes first.
   */
  async stopAndHold(): Promise<void> {
    this.held = true;
    const running = this.running;
    this.controller?.abort(new Error("Stopped for a launcher update."));
    await running;
  }

  /** Lets passes start again, when the update did not go ahead. */
  release(): void {
    this.held = false;
  }
}
