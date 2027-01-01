import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { appendFile, chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GAME_STARTUP_MARKER, GAME_STARTUP_STALL_MS, GAMEPLAY_PATCH_LOG_NAME, GameLauncher, gameLauncherInternals, type GameLaunchDiagnostics, type LaunchRequest } from '../electron/services/game-launcher.js';
import { localizeServiceError } from '../electron/i18n.js';
import { RUNTIME_CONFIGS } from '../electron/services/runtime-config.js';

// Captured before any test fakes the timers.
const realSetTimeout = globalThis.setTimeout;

const mocks = vi.hoisted(() => ({ spawn: vi.fn(), gatewayClose: vi.fn(async () => undefined),
  deployVoice: vi.fn(async () => undefined), checkVoice: vi.fn(async () => undefined) }));
vi.mock('node:child_process', () => ({ spawn: mocks.spawn }));
vi.mock('../electron/services/path-policy.js', () => ({ validateInstallDestination: async (root: string) => root }));
vi.mock('../electron/services/installer.js', () => ({ readInstallationMarker: async () => ({ schemaVersion: 1, installId: 'fixture' }) }));
vi.mock('../electron/services/vivox-client.js', () => ({ deployVivoxCompatibility: mocks.deployVoice,
  assertVivoxCompatibility: mocks.checkVoice }));
vi.mock('../electron/services/gameplay-patch.js', () => ({
  assertGameplayPatchState: async () => undefined,
  applyGameplayPatchMode: async () => "up-to-date",
}));
vi.mock('../electron/services/client-config.js', () => ({ synchronizeClientConfig: (current: string) => current,
  synchronizeUserOptions: (current: string) => `${current}ROTKSocialLanguage=en\n`, GAME_LOCALE: { en: 'en_us', fr: 'en_us', zh: 'zh_cn' },
  synchronizeGraphicsOptions: (current: string) => `${current}OverallQuality=-1\n`,
  validateLocalCreateSessionUrl: (url: string) => url }));
vi.mock('../electron/services/launch-ticket.js', () => ({ assertLaunchTicketFresh: () => undefined,
  createLaunchTicket: async () => ({ ticket: 'test-only-ticket', displayName: 'FixturePlayer', steamId: '76561190000000000' }) }));
vi.mock('../electron/services/session-gateway.js', () => ({
  startLocalSessionGateway: async () => ({ createSessionUrl: 'http://127.0.0.1:45678/createsession', close: mocks.gatewayClose }),
}));
const runtimeCheck = vi.hoisted(() => vi.fn(async (_root: string) => undefined));
vi.mock('../electron/services/visual-cpp-runtime.js', () => ({ assertVisualCppRuntime: runtimeCheck }));

class GameChild extends EventEmitter {
  pid: number | undefined = 4242;
  exitCode: number | null = null;
  killed = false;
  stdout = new PassThrough();
  stderr = new PassThrough();
  unref = vi.fn();
  kill = vi.fn();
  exit(code: number): void { this.exitCode = code; this.emit('exit', code, null); }
}
const roots: string[] = [];
const children: GameChild[] = [];
beforeEach(() => {
  mocks.deployVoice.mockClear();
  mocks.checkVoice.mockReset().mockResolvedValue(undefined);
  mocks.gatewayClose.mockClear();
  mocks.spawn.mockReset().mockImplementation(() => { const child = new GameChild(); children.push(child); return child; });
});
afterEach(async () => {
  vi.useRealTimers();
  for (const child of children.splice(0)) { child.stdout?.destroy(); child.stderr.destroy(); }
  for (const root of roots.splice(0)) {
    if (!resolve(root).startsWith(resolve(join(tmpdir(), 'rotk-game-lifecycle-test-')))) throw new Error('Unsafe test cleanup');
    await rm(root, { recursive: true, force: true });
  }
});
function deferred() { let resolve!: () => void; const promise = new Promise<void>(yes => { resolve = yes; }); return { promise, resolve }; }
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'rotk-game-lifecycle-test-')); roots.push(root);
  for (const name of ['H1Z1.exe', 'steam_api64.original.dll', 'bundled-shim.dll', 'bundled-rotkc.dll']) await writeFile(join(root, name), 'fixture bytes');
  await writeFile(join(root, 'ClientConfig.ini'), '[Client]\n');
  const diagnostics: GameLaunchDiagnostics = { onIdentity: vi.fn(), onSpawned: vi.fn(), onOutput: vi.fn(), onExit: vi.fn(async () => undefined) };
  const request: LaunchRequest = {
    config: { schemaVersion: 1, installation: { installId: 'fixture', root, sourceRoot: root,
      clientBuildId: 'fixture', installedAt: new Date().toISOString(), criticalHashes: {} } },
    identity: { playerKey: 'test-only-player-key' } as LaunchRequest['identity'],
    runtime: RUNTIME_CONFIGS.test, locale: 'en', logsRoot: join(root, 'logs'), bundledShimPath: join(root, 'bundled-shim.dll'),
    bundledVivoxProxyPath: join(root, 'unused-proxy.dll'), bundledVivoxRuntimePath: join(root, 'unused-runtime.dll'),
    bundledGameplayPatchPath: join(root, 'unused-dinput8.dll'), bundledRotkcPath: join(root, 'bundled-rotkc.dll'), bundledFontsPath: join(root, 'unused-fonts'), clientPatchModeFallback: 'clean',
    diagnostics, onExit: vi.fn(),
  };
  return { launcher: new GameLauncher(), request, diagnostics, child: () => children.at(-1)! };
}

describe('game lifecycle remains independent of diagnostics', () => {
  it('starts presence only after stable startup and clears it before diagnostic collection finishes', async () => {
    const f = await fixture(), collection = deferred();
    f.request.presence = { start: vi.fn(), stop: vi.fn() };
    vi.mocked(f.diagnostics.onExit).mockReturnValue(collection.promise);
    const launched = f.launcher.launch(f.request);
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalledWith(4242));
    expect(f.request.presence.start).not.toHaveBeenCalled();
    expect(await launched).toBe(4242);
    expect(f.request.presence.start).toHaveBeenCalledWith(4242);
    f.child().exit(0);
    expect(f.request.presence.stop).toHaveBeenCalledOnce();
    expect(f.request.onExit).not.toHaveBeenCalled();
    collection.resolve();
    await vi.waitFor(() => expect(f.request.onExit).toHaveBeenCalledOnce());
  });

  it('stops only its own running game, and the exit event hands Play back', async () => {
    const f = await fixture();
    expect(f.launcher.stop()).toBe(false);
    expect(await f.launcher.launch(f.request)).toBe(4242);
    f.child().kill.mockReturnValue(true);
    expect(f.launcher.stop()).toBe(true);
    expect(f.child().kill).toHaveBeenCalledOnce();
    f.child().exit(1);
    await vi.waitFor(() => expect(f.request.onExit).toHaveBeenCalledWith(1));
    expect(f.launcher.stop()).toBe(false);
    expect(f.child().kill).toHaveBeenCalledOnce();
  });

  it('never publishes presence for a startup crash and tolerates a broken presence hook', async () => {
    const f = await fixture();
    f.request.presence = { start: vi.fn(), stop: vi.fn(() => { throw new Error('Discord unavailable'); }) };
    const launched = f.launcher.launch(f.request).catch(error => error);
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalled());
    f.child().exit(-1073741819);
    expect((await launched).message).toContain('0xC0000005');
    expect(f.request.presence.start).not.toHaveBeenCalled();
    expect(f.request.presence.stop).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(f.request.onExit).toHaveBeenCalledOnce());
  });
  it('refuses an outdated Visual C++ runtime before repairing voice or attesting', async () => {
    const f = await fixture();
    f.request.attest = vi.fn(async () => ({ status: 'not-applicable', clientPatchMode: 'clean' } as const));
    runtimeCheck.mockRejectedValueOnce(new Error('runtime too old'));
    await expect(f.launcher.launch(f.request)).rejects.toThrow('runtime too old');
    expect(runtimeCheck).toHaveBeenLastCalledWith(f.request.config.installation!.root);
    expect(mocks.deployVoice).not.toHaveBeenCalled();
    expect(f.request.attest).not.toHaveBeenCalled();
    expect(mocks.spawn).not.toHaveBeenCalled();
  });
  it.runIf(process.platform === 'win32')('launches when a read-only InputProfile_User.xml cannot take the shortcuts', async () => {
    const f = await fixture();
    const profile = join(f.request.config.installation!.root, 'InputProfile_User.xml');
    const locked = '<Profile name="User"><ActionSet name="Generic"><Action name="OpenMap"><Trigger>M</Trigger></Action></ActionSet></Profile>';
    await writeFile(profile, locked);
    await chmod(profile, 0o444);
    const launched = f.launcher.launch(f.request).catch(error => error);
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalledWith(4242));
    expect(await readFile(profile, 'utf8')).toBe(locked);
    await chmod(profile, 0o666);
    f.child().exit(0);
    await launched;
  });
  it.runIf(process.platform === 'win32')('launches when UserOptions.ini cannot be rewritten', async () => {
    const f = await fixture();
    const options = join(f.request.config.installation!.root, 'UserOptions.ini');
    await writeFile(options, '[UI]\n');
    await chmod(options, 0o444);
    const launched = f.launcher.launch(f.request).catch(error => error);
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalledWith(4242));
    expect(await readFile(options, 'utf8')).toBe('[UI]\n');
    await chmod(options, 0o666);
    f.child().exit(0);
    await launched;
  });
  it('repairs voice once before attestation and refuses drift before spawn', async () => {
    const f = await fixture();
    f.request.attest = vi.fn(async () => {
      expect(mocks.deployVoice).toHaveBeenCalledOnce();
      expect(mocks.checkVoice).not.toHaveBeenCalled();
      return { status: 'not-applicable', clientPatchMode: 'clean' } as const;
    });
    mocks.checkVoice.mockRejectedValueOnce(new Error('installed voice changed'));
    await expect(f.launcher.launch(f.request)).rejects.toThrow('installed voice changed');
    expect(mocks.deployVoice).toHaveBeenCalledOnce();
    expect(mocks.checkVoice).toHaveBeenCalledOnce();
    expect(mocks.spawn).not.toHaveBeenCalled();
  });
  it('launches without the vanilla steam_api64.dll backup, which nothing reads back', async () => {
    const f = await fixture();
    await rm(join(f.request.config.installation!.root, 'steam_api64.original.dll'));
    const launched = f.launcher.launch(f.request).catch(error => error);
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalledWith(4242));
    f.child().exit(0);
    await launched;
  });
  it('deploys the bundled Steam shim before attestation and refuses drift before spawn', async () => {
    const f = await fixture();
    const shim = join(f.request.config.installation!.root, 'steam_api64.dll');
    await writeFile(shim, 'previous release shim');
    f.request.attest = vi.fn(async () => {
      expect(await readFile(shim, 'utf8')).toBe('fixture bytes');
      await writeFile(shim, 'changed after attestation');
      return { status: 'not-applicable', clientPatchMode: 'clean' } as const;
    });
    await expect(f.launcher.launch(f.request)).rejects.toThrow(/shim Steam ROTK/);
    expect(f.request.attest).toHaveBeenCalledOnce();
    expect(await readFile(shim, 'utf8')).toBe('changed after attestation');
    expect(mocks.spawn).not.toHaveBeenCalled();
  });
  it('awaits prepared session evidence before creating the game process', async () => {
    const f = await fixture(), prepared = deferred();
    const clientRoot = f.request.config.installation!.root;
    const defaultProfile = '<Profile name="Default"><ActionSet name="Generic"><Action name="OpenMap" ignoreModifiers="false"><Trigger>M</Trigger></Action><Action name="ToggleInventory" ignoreModifiers="false"><Trigger>Tab</Trigger></Action></ActionSet></Profile>';
    await writeFile(join(clientRoot, 'InputProfile_Default.xml'), defaultProfile);
    await writeFile(join(clientRoot, 'InputProfile_User.xml'), '<Profile name="User"></Profile>');
    f.diagnostics.onPreparing = vi.fn(() => prepared.promise);
    const launched = f.launcher.launch(f.request).catch(error => error);
    await vi.waitFor(() => expect(f.diagnostics.onPreparing).toHaveBeenCalledOnce());
    expect(mocks.spawn).not.toHaveBeenCalled();
    const userProfile = await readFile(join(clientRoot, 'InputProfile_User.xml'), 'utf8');
    expect(userProfile).toContain('<Trigger>V</Trigger>');
    expect(userProfile).toContain('<Trigger>Shift+M</Trigger>');
    expect(userProfile).toContain('<Trigger>Shift+Tab</Trigger>');
    expect(await readFile(join(clientRoot, 'InputProfile_Default.xml'), 'utf8')).toBe(defaultProfile);
    expect(await readFile(join(clientRoot, 'rotkc.dll'), 'utf8')).toBe('fixture bytes');
    prepared.resolve();
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalledWith(4242));
    f.child().exit(0);
    await launched;
    expect(f.diagnostics.onPreparing).toHaveBeenCalledOnce();
  });

  it('reports a real startup exit code and waits for collection before invoking the launcher exit callback', async () => {
    const f = await fixture(), collection = deferred();
    vi.mocked(f.diagnostics.onExit).mockReturnValue(collection.promise);
    const launched = f.launcher.launch(f.request).catch(error => error);
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalledWith(4242));
    f.child().exit(-1073741819);
    expect((await launched).message).toContain('0xC0000005');
    expect(f.diagnostics.onExit).toHaveBeenCalledWith(-1073741819, null);
    expect(f.launcher.isRunning()).toBe(false);
    expect(f.request.onExit).not.toHaveBeenCalled();
    expect(mocks.gatewayClose).toHaveBeenCalled();
    collection.resolve();
    await vi.waitFor(() => expect(f.request.onExit).toHaveBeenCalledWith(-1073741819));
    expect(f.child().kill).not.toHaveBeenCalled();
  });

  it('throwing diagnostic callbacks cannot prevent launch, output processing or final game cleanup', async () => {
    const f = await fixture();
    f.diagnostics.onPreparing = vi.fn(async () => { throw new Error('Diagnostic disk unavailable'); });
    for (const hook of ['onIdentity', 'onSpawned', 'onOutput', 'onExit'] as const)
      vi.mocked(f.diagnostics[hook]).mockImplementation(() => { throw new Error('Diagnostic callback failed'); });
    const launched = f.launcher.launch(f.request);
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalledWith(4242));
    expect(() => f.child().stdout.write('game message')).not.toThrow();
    vi.useFakeTimers();
    await vi.advanceTimersByTimeAsync(3_100);
    await expect(launched).resolves.toBe(4242);
    expect(f.launcher.isRunning()).toBe(true);
    expect(() => f.child().exit(0)).not.toThrow();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.request.onExit).toHaveBeenCalledOnce();
    expect(f.launcher.isRunning()).toBe(false);
    expect(f.child().kill).not.toHaveBeenCalled();
  });

  it('a rejected asynchronous collector still delivers onExit exactly once', async () => {
    const f = await fixture();
    vi.mocked(f.diagnostics.onExit).mockRejectedValue(new Error('Collection disk failure'));
    const launched = f.launcher.launch(f.request).catch(error => error);
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalled());
    f.child().exit(-1073741571);
    f.child().emit('error', new Error('late process error'));
    expect((await launched).message).toContain('0xC00000FD');
    await vi.waitFor(() => expect(f.request.onExit).toHaveBeenCalledWith(-1073741571));
    expect(f.request.onExit).toHaveBeenCalledOnce();
    expect(f.diagnostics.onExit).toHaveBeenCalledOnce();
    expect(f.child().kill).not.toHaveBeenCalled();
  });

  it('spawn failures with no PID have an error listener before the process emits its failure', async () => {
    const f = await fixture();
    mocks.spawn.mockImplementation(() => { const child = new GameChild(); child.pid = undefined; children.push(child); return child; });
    await expect(f.launcher.launch(f.request)).rejects.toThrow(/identifiant|Windows/);
    expect(f.diagnostics.onSpawned).not.toHaveBeenCalled();
    expect(() => f.child().emit('error', new Error('ENOENT'))).not.toThrow();
    expect(f.child().kill).not.toHaveBeenCalled();
    expect(mocks.gatewayClose).toHaveBeenCalled();
  });
});

describe('the H1Z1 process the launcher starts', () => {
  it('runs from the game folder, detached, with its output piped and the ticket identity in its environment', async () => {
    process.env.H1Z1_LEFTOVER = 'from another launcher';
    process.env.STEAMAPPID = '433850';
    try {
      const f = await fixture();
      const launched = f.launcher.launch(f.request).catch(error => error);
      await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalledWith(4242));
      const [executable, , options] = mocks.spawn.mock.calls[0];
      const root = f.request.config.installation!.root;
      expect(executable).toBe(join(root, 'H1Z1.exe'));
      // rotkc.dll and the proxies are loaded by name from this folder, and the
      // launcher reads the game's own startup lines from its stdout.
      expect(options).toMatchObject({ cwd: root, detached: true, shell: false, windowsHide: false,
        stdio: ['ignore', 'pipe', 'pipe'] });
      expect(options.env).toMatchObject({ STEAMID: '76561190000000000',
        H1Z1_OVERRIDE_STEAMID: '76561190000000000', H1Z1_OVERRIDE_PERSONA: 'FixturePlayer' });
      // Nothing inherited may name another identity or another Steam game.
      expect(options.env).not.toHaveProperty('H1Z1_LEFTOVER');
      expect(options.env).not.toHaveProperty('STEAMAPPID');
      f.child().exit(0);
      await launched;
    } finally {
      delete process.env.H1Z1_LEFTOVER;
      delete process.env.STEAMAPPID;
    }
  });
});

describe('a game that closes soon after a launch reported as started', () => {
  const hint = 'Si tu ne l’as pas fermé toi-même, relance le jeu ; si ça recommence, Debug (dans les réglages) permet d’envoyer un rapport à ROTK.';
  // Fake timers from the start, so the stability window and the measured delay
  // advance together and no test waits three real seconds.
  async function started() {
    vi.useFakeTimers();
    const f = await fixture();
    f.request.onEarlyExit = vi.fn();
    const launched = f.launcher.launch(f.request);
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalledWith(4242));
    await vi.advanceTimersByTimeAsync(3_100);
    await expect(launched).resolves.toBe(4242);
    return f;
  }

  it('names the delay at the exit and the code, before the exit callback, even when the early-exit hook throws', async () => {
    const f = await started(), collection = deferred();
    vi.mocked(f.diagnostics.onExit).mockReturnValue(collection.promise);
    vi.mocked(f.request.onEarlyExit!).mockImplementation(() => { throw new Error('Window already closed'); });
    await vi.advanceTimersByTimeAsync(8_900);
    f.child().exit(-1073741819);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(f.request.onEarlyExit).not.toHaveBeenCalled();
    collection.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(f.request.onEarlyExit).toHaveBeenCalledExactlyOnceWith(`H1Z1 s’est fermé 12 s après son lancement (code Windows 0xC0000005). ${hint}`);
    expect(f.request.onExit).toHaveBeenCalledExactlyOnceWith(-1073741819);
    expect(vi.mocked(f.request.onEarlyExit!).mock.invocationCallOrder[0])
      .toBeLessThan(vi.mocked(f.request.onExit).mock.invocationCallOrder[0]);
  });

  it('stays silent once the game has run for a minute', async () => {
    const f = await started();
    await vi.advanceTimersByTimeAsync(57_000);
    f.child().exit(-1073741819);
    await vi.advanceTimersByTimeAsync(0);
    expect(f.request.onExit).toHaveBeenCalledExactlyOnceWith(-1073741819);
    expect(f.request.onEarlyExit).not.toHaveBeenCalled();
  });

  it('stays silent when the game closes with exit code 0', async () => {
    const f = await started();
    await vi.advanceTimersByTimeAsync(8_900);
    f.child().exit(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(f.request.onExit).toHaveBeenCalledExactlyOnceWith(0);
    expect(f.request.onEarlyExit).not.toHaveBeenCalled();
  });

  it('leaves a startup failure to the rejected launch', async () => {
    const f = await fixture();
    f.request.onEarlyExit = vi.fn();
    const launched = f.launcher.launch(f.request).catch(error => error);
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalled());
    f.child().exit(-1073741819);
    expect((await launched).message).toContain('pendant son initialisation');
    await vi.waitFor(() => expect(f.request.onExit).toHaveBeenCalledOnce());
    expect(f.request.onEarlyExit).not.toHaveBeenCalled();
  });

  it('keeps the message bounded by the first minute and in step with its translations', () => {
    const { earlyExitMessage } = gameLauncherInternals;
    expect(earlyExitMessage(1, 59_999)).toBe(`H1Z1 s’est fermé 59 s après son lancement (code Windows 0x00000001). ${hint}`);
    expect(earlyExitMessage(1, 60_000)).toBeNull();
    expect(earlyExitMessage(0, 12_000)).toBeNull();
    const raw = earlyExitMessage(-1073741819, 12_400)!;
    expect(localizeServiceError(raw, 'fr')).toBe(raw);
    expect(localizeServiceError(raw, 'en')).toMatch(/^H1Z1 closed 12 s after it started \(Windows code 0xC0000005\)\./);
    expect(localizeServiceError(raw, 'zh')).toMatch(/^H1Z1 在启动 12 秒后关闭（Windows 代码 0xC0000005）。/);
    const unknown = earlyExitMessage(null, 5_000)!;
    expect(localizeServiceError(unknown, 'en')).toContain('(Windows code unknown)');
    expect(localizeServiceError(unknown, 'zh')).toContain('（Windows 代码 未知）');
  });

  it('names an App Control block in both close messages, and only for 0xC0E90002', async () => {
    const appControl = 'Windows a bloqué un fichier du jeu avec une stratégie App Control : '
      + 'vérifie le Contrôle intelligent des applications dans Sécurité Windows > Contrôle des applications et du navigateur.';
    async function startupFailure(code: number): Promise<string> {
      const f = await fixture();
      const launched = f.launcher.launch(f.request).catch(error => error);
      await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalled());
      f.child().exit(code);
      return (await launched).message;
    }
    const startup = await startupFailure(0xC0E90002);
    expect(startup).toBe(`H1Z1 s’est fermé pendant son initialisation (code Windows 0xC0E90002). ${appControl}`);
    expect(await startupFailure(0xC0E90001)).toBe('H1Z1 s’est fermé pendant son initialisation (code Windows 0xC0E90001).');
    const early = gameLauncherInternals.earlyExitMessage(0xC0E90002 - 2 ** 32, 2_000)!;
    expect(early).toBe(`H1Z1 s’est fermé 2 s après son lancement (code Windows 0xC0E90002). ${appControl} ${hint}`);
    expect(gameLauncherInternals.earlyExitMessage(0xC0E90001, 2_000)).not.toContain('App Control');
    for (const raw of [startup, early]) {
      expect(localizeServiceError(raw, 'en')).toContain('(Windows code 0xC0E90002). Windows blocked a game file with an App Control policy:');
      expect(localizeServiceError(raw, 'zh')).toContain('（Windows 代码 0xC0E90002）。Windows 的应用控制策略阻止了一个游戏文件：');
    }
    expect(localizeServiceError(early, 'en')).toContain('App & browser control. If you did not close it yourself, start the game again;');
    expect(localizeServiceError(early, 'zh')).toContain('“智能应用控制”。如果不是你自己关闭的，');
  });
});

describe('a game that freezes before it starts', () => {
  async function running(before?: (root: string) => Promise<void>) {
    vi.useFakeTimers();
    const f = await fixture();
    await before?.(f.request.config.installation!.root);
    f.request.onStartupStalled = vi.fn();
    const launched = f.launcher.launch(f.request);
    await vi.waitFor(() => expect(f.diagnostics.onSpawned).toHaveBeenCalledWith(4242));
    await vi.advanceTimersByTimeAsync(3_100);
    await expect(launched).resolves.toBe(4242);
    return f;
  }

  it('reports the stall once when the startup line never comes', async () => {
    const f = await running();
    f.child().stdout.write('H1Z1 PlayClient (Live)Startup.log: [Logging]\n');
    await vi.advanceTimersByTimeAsync(GAME_STARTUP_STALL_MS);
    expect(f.request.onStartupStalled).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(GAME_STARTUP_STALL_MS);
    expect(f.request.onStartupStalled).toHaveBeenCalledOnce();
    // The diagnostics still receive everything the game printed.
    expect(f.diagnostics.onOutput).toHaveBeenCalledWith('stdout', 'H1Z1 PlayClient (Live)Startup.log: [Logging]\n');
  });

  it('stays quiet once the startup line arrives, even split across two chunks', async () => {
    const f = await running();
    const cut = 9;
    f.child().stdout.write(`H1Z1.log: ${GAME_STARTUP_MARKER.slice(0, cut)}`);
    await vi.advanceTimersByTimeAsync(10);
    f.child().stdout.write(`${GAME_STARTUP_MARKER.slice(cut)}.\n`);
    await vi.advanceTimersByTimeAsync(GAME_STARTUP_STALL_MS * 2);
    expect(f.request.onStartupStalled).not.toHaveBeenCalled();
  });

  it('never reports a stall when the game has no stdout to read', async () => {
    mocks.spawn.mockImplementationOnce(() => {
      const child = new GameChild();
      (child as { stdout: PassThrough | null }).stdout = null;
      children.push(child);
      return child;
    });
    const f = await running();
    await vi.advanceTimersByTimeAsync(GAME_STARTUP_STALL_MS * 2);
    expect(f.request.onStartupStalled).not.toHaveBeenCalled();
  });

  it('stays quiet when the gameplay patch log shows this game got past the freeze', async () => {
    const f = await running();
    const log = join(f.request.config.installation!.root, GAMEPLAY_PATCH_LOG_NAME);
    // An older run of another process must not count.
    await writeFile(log, '2026-11-17T21:23:34.994Z pid=17068 ROTK ADS sprint rule: sprint readers keep InstantADS.\r\n');
    await appendFile(log, '2026-11-17T21:24:13.588Z pid=4242 ROTK shotgun sprint: v3 patch installed.\r\n');
    // Each poll reads the file on the real event loop: give it real time.
    for (let elapsed = 0; elapsed < GAME_STARTUP_STALL_MS * 2; elapsed += 2_000) {
      await vi.advanceTimersByTimeAsync(2_000);
      await new Promise(done => realSetTimeout(done, 25));
    }
    expect(f.request.onStartupStalled).not.toHaveBeenCalled();
  });

  it('still reports the stall when the patch log only holds other processes', async () => {
    const f = await running();
    const log = join(f.request.config.installation!.root, GAMEPLAY_PATCH_LOG_NAME);
    await writeFile(log, '2026-11-17T21:23:34.994Z pid=42420 ROTK ADS sprint rule: sprint readers keep InstantADS.\r\n');
    await vi.advanceTimersByTimeAsync(GAME_STARTUP_STALL_MS);
    expect(f.request.onStartupStalled).toHaveBeenCalledOnce();
  });

  it('ignores a line an earlier game left with the same pid', async () => {
    // Windows reuses process ids: this line predates the launch.
    const f = await running(root => writeFile(join(root, GAMEPLAY_PATCH_LOG_NAME),
      '2026-11-17T21:24:13.588Z pid=4242 ROTK shotgun sprint: v3 patch installed.\r\n'));
    for (let elapsed = 0; elapsed < GAME_STARTUP_STALL_MS; elapsed += 2_000) {
      await vi.advanceTimersByTimeAsync(2_000);
      await new Promise(done => realSetTimeout(done, 25));
    }
    expect(f.request.onStartupStalled).toHaveBeenCalledOnce();
  });

  it('says nothing once the game has exited', async () => {
    const f = await running();
    f.child().stderr.write(`${GAME_STARTUP_MARKER}\n`);
    await vi.advanceTimersByTimeAsync(1_000);
    f.child().exit(0);
    await vi.advanceTimersByTimeAsync(GAME_STARTUP_STALL_MS);
    expect(f.request.onStartupStalled).not.toHaveBeenCalled();
    expect(f.request.onExit).toHaveBeenCalledExactlyOnceWith(0);
  });
});
