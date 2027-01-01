import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BackgroundAssetPass } from "../electron/services/background-asset-pass.js";

/** A pass that runs until its signal aborts. */
function passUntilAborted(log: string[]): (signal: AbortSignal) => Promise<void> {
  return (signal) => new Promise((_resolve, reject) => {
    log.push("started");
    signal.addEventListener("abort", () => {
      log.push("aborted");
      reject(signal.reason);
    }, { once: true });
  });
}

describe("background asset pass", () => {
  it("stops the running pass and waits for it to settle", async () => {
    const pass = new BackgroundAssetPass();
    const log: string[] = [];
    const running = pass.run(passUntilAborted(log));
    expect(pass.active).toBe(true);
    await pass.stopAndHold();
    log.push("stopped");
    await running;
    expect(log).toEqual(["started", "aborted", "stopped"]);
    expect(pass.active).toBe(false);
  });

  it("starts no new pass while held, and again once released", async () => {
    const pass = new BackgroundAssetPass();
    await pass.stopAndHold();
    let runs = 0;
    await pass.run(async () => { runs += 1; });
    expect(runs).toBe(0);
    pass.release();
    await pass.run(async () => { runs += 1; });
    expect(runs).toBe(1);
  });

  it("lets a pass the player asked for wait on the running one", async () => {
    const pass = new BackgroundAssetPass();
    let finish!: () => void;
    const order: string[] = [];
    const running = pass.run(() => new Promise<void>((resolve) => { finish = resolve; }));
    const waiting = pass.settled.then(() => order.push("player pass"));
    order.push("background still running");
    finish();
    await Promise.all([running, waiting]);
    expect(order).toEqual(["background still running", "player pass"]);
  });

  it("swallows a failed pass and runs only one at a time", async () => {
    const pass = new BackgroundAssetPass();
    let runs = 0;
    const first = pass.run(async () => { runs += 1; await new Promise((resolve) => setTimeout(resolve, 10)); throw new Error("feed down"); });
    await pass.run(async () => { runs += 1; });
    await expect(first).resolves.toBeUndefined();
    expect(runs).toBe(1);
  });
});

describe("launcher update restart wiring", () => {
  it("stops the launcher's own pass and refuses while a player pass runs", async () => {
    const main = await readFile(fileURLToPath(new URL("../electron/main.ts", import.meta.url)), "utf8");
    const start = main.indexOf("IPC_CHANNELS.installLauncherUpdate,");
    const handler = main.slice(start, main.indexOf("launcherUpdate.install()", start));
    expect(start).toBeGreaterThan(0);
    expect(handler).toContain("if (assetSyncRunning && !backgroundAssetPass.active) return { ok: false, error: MAIN_COPY[currentLocale].assets.busy };");
    expect(handler.indexOf("await backgroundAssetPass.stopAndHold();")).toBeLessThan(handler.indexOf("recordUpdateAttempt"));
    expect(main).toContain('await backgroundAssetPass.run((signal) => runAssetSync("sync", true, signal));');
    expect(main).toContain("await assetSync.sync(root, { signal: background })");
  });
});
