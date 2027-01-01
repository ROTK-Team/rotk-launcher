import { execFile, spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { access, copyFile, mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { constants as fsConstants, existsSync } from "node:fs";
import { basename, isAbsolute, join } from "node:path";
import { retryFs } from "./fs-safe.js";
import { promisify } from "node:util";
import type { InstalledClientConfig, LauncherConfig } from "./config-store.js";
import type { RuntimeConfig } from "./runtime-config.js";
import { serverList } from "./runtime-config.js";
import { GAME_LOCALE, synchronizeClientConfig, synchronizeUserOptions, synchronizeGraphicsOptions, validateLocalCreateSessionUrl } from "./client-config.js";
import type { AppLocale } from "../../shared/locale.js";
import { validateInstallDestination } from "./path-policy.js";
import type { PlayerIdentity } from "./player-identity.js";
import { startLocalSessionGateway } from "./session-gateway.js";
import { readInstallationMarker } from "./installer.js";
import { assertVisualCppRuntime } from "./visual-cpp-runtime.js";
import { findCodeChangedSinceMeasurement, type MeasuredCodeFile } from "./integrity-attestation.js";
import {
  assertLaunchTicketFresh,
  createLaunchTicket,
  type LaunchTicketIdentity,
} from "./launch-ticket.js";
import {
  assertGameplayPatchState,
  type GameplayPatchMode,
} from "./gameplay-patch.js";
import { assertVivoxCompatibility, deployVivoxCompatibility } from "./vivox-client.js";
import { assertSteamShim, deploySteamShim } from "./steam-shim.js";
import { deployPlayerFonts } from "./player-fonts.js";
import { prepareInterfaceInputProfile } from "./interface-input-profile.js";
import { windowsSystemToolPath } from "./windows-tools.js";
import { recoverInputProfile, type InputProfileRecovery } from "./input-profile-recovery.js";
import { prepareWeaponStanceProfile, WEAPON_STANCE_ENABLED } from "./weapon-stance-profile.js";

const GAME_STARTUP_STABILITY_MS = 3_000;
// Past the stability window the launch is reported as started. When the game
// then closes this soon after its spawn with anything but exit code 0, that
// code is the only clue the player can pass on.
const GAME_EARLY_EXIT_MS = 60_000;
// H1Z1 prints this line about 4 s after its spawn, right after its startup
// settings. Some launches freeze before it, with no window and no further
// output, and only a relaunch helps. Past this delay without the line, the
// launch is reported as stalled; it is far above the slowest healthy start.
export const GAME_STARTUP_MARKER = "Starting the game client";
export const GAME_STARTUP_STALL_MS = 30_000;
// The gameplay patch (dinput8 proxy) starts its work from the game's first
// DirectInput8Create call and writes each step to this file, next to
// H1Z1.exe, as "<time> pid=<game pid> ROTK ...". A frozen launch never gets
// there (#247: the patch "wrote nothing for the frozen ones"), so a line with
// this game's pid proves it is past the freeze, even when its stdout block
// holding the startup line has not reached the launcher yet.
export const GAMEPLAY_PATCH_LOG_NAME = "rotk-shotgun-sprint.log";
const GAMEPLAY_PATCH_LOG_POLL_MS = 2_000;
// Only the end of the file can hold this launch's lines; the log is appended to.
const GAMEPLAY_PATCH_LOG_TAIL_BYTES = 64 * 1024;

/** Size of the gameplay patch log before the game starts: older lines are not this launch's. */
async function gameplayPatchLogSize(logPath: string): Promise<number> {
  return (await stat(logPath).catch(() => null))?.size ?? 0;
}

/**
 * Whether the gameplay patch log holds a line written by `pid` after `from`.
 * Windows reuses process ids, so a line an earlier game left with the same pid
 * must not count: only what was appended since this launch is read.
 */
async function gameplayPatchLogMentions(logPath: string, pid: number, from: number): Promise<boolean> {
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    handle = await open(logPath, "r");
    const { size } = await handle.stat();
    // A log that shrank was replaced since the launch: all of it is new.
    const start = Math.max(size >= from ? from : 0, size - GAMEPLAY_PATCH_LOG_TAIL_BYTES);
    const length = size - start;
    if (length <= 0) return false;
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, start);
    return buffer.toString("latin1").includes(` pid=${pid} `);
  } catch {
    // No log (vanilla mode, patch not loaded yet) or unreadable: no proof.
    return false;
  } finally {
    await handle?.close().catch(() => undefined);
  }
}

/**
 * What one attestation attempt produced.
 * - `attested`: a block to carry with the ticket request.
 * - `not-applicable`: the server has no attestation to run (no policy yet, or
 *   unconfigured). Launch as usual — the ticket route stays the authority.
 * - `unavailable`: attestation should have run but could not (service
 *   unreachable, files unreadable, malformed response). No block is sent, and
 *   if enforcement then blocks the launch, the reason explains why instead of
 *   the ticket route's opaque "update the launcher".
 */
export type AttestationOutcome =
  | {
      readonly status: "attested";
      readonly block: unknown;
      /**
       * The fingerprint read for the slots the challenge asked (#320 §B). It
       * is what the TPM proof inside the block was signed over, so the ticket
       * request must carry exactly this object and not a fingerprint read at
       * another time.
       */
      readonly hwid?: Record<string, string>;
      /** Server-directed shotgun sprint client-patch mode for this launch. */
      readonly clientPatchMode: GameplayPatchMode;
      /**
       * The executable files (.dll, .exe, .asi) the measurement saw in the
       * attested tree, through links too, with their digests. Read again right
       * before H1Z1 starts: none may have changed, gone or been added.
       */
      readonly measuredCode?: readonly MeasuredCodeFile[];
    }
  | { readonly status: "not-applicable"; readonly clientPatchMode: GameplayPatchMode }
  | {
      readonly status: "unavailable";
      readonly reason: string;
      readonly clientPatchMode: GameplayPatchMode;
    };

export interface LaunchRequest {
  config: LauncherConfig;
  identity: PlayerIdentity;
  runtime: RuntimeConfig;
  /** Launcher UI language, also used to select the game's launch locale. */
  locale: AppLocale;
  logsRoot: string;
  bundledShimPath: string;
  bundledVivoxProxyPath: string;
  bundledVivoxRuntimePath: string;
  bundledGameplayPatchPath: string;
  /** Anticheat module the Vivox proxy loads by name from the game root. */
  bundledRotkcPath: string;
  /** resources/fonts: the fonts a player may pick in game (player-fonts.ts). */
  bundledFontsPath: string;
  /**
   * Mode reapplied when the server does not run attestation (development or
   * unconfigured backend). The production path always uses the signed
   * challenge directive instead.
   */
  clientPatchModeFallback: GameplayPatchMode;
  /**
   * Integrity attestation hook. The launcher never self-exempts: it reports
   * what it observed and lets the backend decide what an absent attestation
   * means.
   */
  attest?: () => Promise<AttestationOutcome>;
  /** This launcher's version, sent so the server's update gate can act. */
  launcherVersion?: string;
  /**
   * Raw hardware fingerprint for a launch that could not attest (an attested
   * launch already carries one). Only called when needed: it runs PowerShell.
   */
  fallbackHwid?: () => Promise<Record<string, string>>;
  /** Best-effort telemetry only. Diagnostic failures never control the game lifecycle. */
  diagnostics?: GameLaunchDiagnostics;
  /** Optional local presence; failures never control the game lifecycle. */
  presence?: { start(pid: number): void; stop(): void };
  /** A damaged InputProfile_User.xml was set aside so the launch could go on. */
  onInputProfileRecovered?(recovery: InputProfileRecovery): void;
  /**
   * H1Z1 is still running but never printed GAME_STARTUP_MARKER within
   * GAME_STARTUP_STALL_MS of its spawn. Called at most once per launch.
   */
  onStartupStalled?(): void;
  onExit(exitCode: number | null): void;
  /**
   * Called just before `onExit` when a launch that was reported as started
   * ends within GAME_EARLY_EXIT_MS with anything but exit code 0. The play
   * request has already returned success by then, so this message is the only
   * way to tell the player.
   */
  onEarlyExit?(message: string): void;
}

export interface GameLaunchDiagnostics {
  onPreparing?(): Promise<void>;
  onIdentity(identity: { displayName: string; steamId: string }): void;
  onSpawned(pid: number): void;
  onOutput(stream: "stdout" | "stderr", text: string): void;
  onExit(code: number | null, signal: NodeJS.Signals | null): Promise<void>;
}

function diagnosticCallback(callback: (() => void) | undefined): void {
  try { callback?.(); } catch { /* Diagnostic collection must remain fail-open. */ }
}

/**
 * Turn an attestation outcome plus the launcher's version and fingerprint into
 * the ticket request options. A clean measurement carries its block; a
 * not-applicable one carries nothing; an unavailable one records why so an
 * enforced refusal can name the real cause. The version and HWID ride along
 * regardless, so the update gate and HWID capture work even with no attestation.
 */
async function ticketRequestOptions(
  request: LaunchRequest,
  outcome: AttestationOutcome,
): Promise<{ attestation?: unknown; attestationUnavailableReason?: string; launcherVersion?: string; hwid?: Record<string, string> }> {
  const base: { launcherVersion?: string; hwid?: Record<string, string> } = {};
  if (request.launcherVersion) base.launcherVersion = request.launcherVersion;
  // An attested launch answers the slots its challenge named, and its TPM proof
  // is bound to that exact vector; the fingerprint read before the launch is
  // the fallback for a launch that could not attest.
  const hwid = outcome.status === "attested" && outcome.hwid !== undefined
    ? outcome.hwid
    : await request.fallbackHwid?.().catch(() => ({}));
  if (hwid && Object.keys(hwid).length > 0) base.hwid = hwid;
  if (outcome.status === "attested") return { ...base, attestation: outcome.block };
  if (outcome.status === "unavailable") {
    return { ...base, attestationUnavailableReason: outcome.reason };
  }
  return base;
}

async function validateMarker(installation: InstalledClientConfig): Promise<void> {
  const marker = await readInstallationMarker(installation.root);
  if (!marker) {
    throw new Error("L’installation ROTK est incomplète : son marqueur est introuvable.");
  }
  if (marker.schemaVersion !== 1 || marker.installId !== installation.installId) {
    throw new Error("L’installation ROTK ne correspond plus à celle enregistrée par le launcher.");
  }
}

export async function validateInstalledClient(installation: InstalledClientConfig): Promise<string> {
  const root = await validateInstallDestination(installation.root);
  await validateMarker({ ...installation, root });

  const executable = await stat(join(root, "H1Z1.exe")).catch(() => null);
  if (!executable?.isFile()) throw new Error("H1Z1.exe est introuvable dans l’installation ROTK.");
  // steam_api64.original.dll is not required: the install keeps it as a
  // courtesy copy of the vanilla file, nothing reads it back, and the active
  // shim is redeployed at every launch. Its absence used to refuse the launch.
  return root;
}

// CSV rows start with the quoted image name whatever the Windows language;
// "no task" is a localized INFO line instead.
async function isImageRunning(imageName: string): Promise<boolean> {
  try {
    const { stdout } = await promisify(execFile)(
      "tasklist",
      ["/FI", `IMAGENAME eq ${imageName}`, "/NH", "/FO", "CSV"],
      { windowsHide: true, timeout: 5_000 },
    );
    const expected = `"${imageName.toLowerCase()}"`;
    return stdout.split("\n").some((line) => line.trim().toLowerCase().startsWith(`${expected},`));
  } catch {
    return false;
  }
}

// A launcher that restarted has no handle on the H1Z1 it started before.
// `executablePath` is set only when that very file is held open: main offers to
// close the game then. A process list match by name could be another copy.
function gameAlreadyRunning(executablePath?: string): Error {
  return Object.assign(new Error("H1Z1 est déjà lancé depuis cette installation."), { code: "game_already_running", executablePath });
}

/** Ends every H1Z1 started from this exact executable (none from another copy). Returns how many it ended. */
export async function stopGameFromInstallation(executablePath: string): Promise<number> {
  // An empty path would match every process whose path Windows hides.
  if (!isAbsolute(executablePath)) return 0;
  // The path travels in the environment, never inside the script text. A
  // process Windows refuses to end (started elevated) is not counted. The
  // wait lets Windows release the executable before the caller checks it.
  const script = "$n = 0; Get-CimInstance Win32_Process -Filter \"Name='H1Z1.exe'\""
    + " | Where-Object { $env:ROTK_GAME_EXE -and $_.ExecutablePath -eq $env:ROTK_GAME_EXE }"
    + " | ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop; $n++;"
    + " Wait-Process -Id $_.ProcessId -Timeout 5 -ErrorAction SilentlyContinue } catch {} }; $n";
  const { stdout } = await promisify(execFile)(windowsSystemToolPath("powershell"),
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true, timeout: 20_000, env: { ...process.env, ROTK_GAME_EXE: executablePath } });
  return Number.parseInt(stdout.trim(), 10) || 0;
}

// A running exe can't be opened for writing (EBUSY). Catches a game left open
// by a previous launcher session, which GameLauncher.isRunning() can't see.
export async function assertExecutableNotRunning(executablePath: string, attempts = 5): Promise<void> {
  // An antivirus scan can hold the exe for a moment too; a running game stays busy.
  for (let attempt = 1; ; attempt += 1) {
    try {
      await (await open(executablePath, "r+")).close();
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      // A denied open says nothing about the game: ask the process list instead.
      if ((code === "EPERM" || code === "EACCES") && await isImageRunning(basename(executablePath))) {
        throw gameAlreadyRunning();
      }
      // Missing or read-only executables are reported by the regular checks.
      if (code !== "EBUSY") return;
      if (attempt >= attempts) throw gameAlreadyRunning(executablePath);
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 100 * 2 ** (attempt - 1)));
    }
  }
}

// The ticket request, the client preparation and a possible ticket refresh all
// happen after the measurement. Nothing executable may change in that window.
async function assertCodeUnchangedSinceMeasurement(root: string, outcome: AttestationOutcome): Promise<void> {
  if (outcome.status !== "attested" || outcome.measuredCode === undefined) return;
  const changed = await findCodeChangedSinceMeasurement(root, outcome.measuredCode);
  if (changed !== null) {
    throw new Error(
      `Le fichier ${changed} a changé après la vérification des fichiers du jeu. `
      + "Relance le jeu ; si ça recommence, un autre programme modifie peut-être le dossier du jeu.",
    );
  }
}

function sanitizedEnvironment(
  identity: Pick<LaunchTicketIdentity, "displayName" | "steamId">,
): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(environment)) {
    const normalized = key.toLocaleUpperCase("en-US");
    if (
      normalized.startsWith("H1Z1_") ||
      normalized === "STEAMID" ||
      normalized === "STEAMAPPID" ||
      normalized === "STEAMGAMEID"
    ) {
      delete environment[key];
    }
  }
  environment.H1Z1_OVERRIDE_PERSONA = identity.displayName;
  environment.H1Z1_OVERRIDE_STEAMID = identity.steamId;
  environment.STEAMID = identity.steamId;
  return environment;
}

async function prepareClient(
  request: LaunchRequest,
  root: string,
  localCreateSessionUrl: string,
  launchIdentity: LaunchTicketIdentity,
  clientPatchMode: GameplayPatchMode,
): Promise<string> {
  // All subsequent I/O and the spawned process use the same physical root that
  // passed policy validation. This prevents a logical junction alias from
  // steering configuration and execution to a different tree.
  await assertExecutableNotRunning(join(root, "H1Z1.exe"));
  await assertSteamShim(root, request.bundledShimPath);
  await retryFs(() => copyFile(request.bundledRotkcPath, join(root, "rotkc.dll")));
  await assertVivoxCompatibility(root);
  // The attestation pass has already installed or removed the shotgun sprint
  // proxy for the mode the server directed; preparation only rechecks it so a
  // concurrent drift cannot ride into the process.
  await assertGameplayPatchState(root, clientPatchMode);

  const inputProfileState = join(request.logsRoot, request.config.installation!.installId, "input-profile");
  // Both steps below refuse a profile the game left truncated: recover it first.
  const recovery = await recoverInputProfile(root, inputProfileState);
  if (recovery) request.onInputProfileRecovered?.(recovery);
  await keepLockedInputProfile(root, async () => {
    await prepareWeaponStanceProfile(root, inputProfileState, WEAPON_STANCE_ENABLED);
    await prepareInterfaceInputProfile(root, inputProfileState);
  });

  const configPath = join(root, "ClientConfig.ini");
  const configBackupPath = join(root, "ClientConfig.original.ini");
  if (!existsSync(configBackupPath)) await copyFile(configPath, configBackupPath);
  const currentConfig = await readFile(configPath, "utf8");
  const synchronized = synchronizeClientConfig(currentConfig, request.runtime, localCreateSessionUrl);
  // utf8, not ascii: an ascii write turned a BOM into a stray 0xFF byte.
  if (synchronized !== currentConfig) await writeFile(configPath, synchronized, "utf8");
  await writeFile(join(root, "steam_persona_name.txt"), `${launchIdentity.displayName}\n`, "utf8");

  await updateUserOptions(root, synchronizeUserOptions);

  const battleyePath = join(root, "BattlEye", "BEClient_x64.cfg");
  if (existsSync(battleyePath)) {
    const current = await readFile(battleyePath, "utf8");
    const patched = current.replace(/MasterPort\s+\d+/i, "MasterPort 20099");
    if (patched !== current) await writeFile(battleyePath, patched, "utf8");
  }

  await updateUserOptions(root, synchronizeGraphicsOptions);
  return root;
}

// Best effort and atomic: a locked or read-only UserOptions.ini must never
// block Play, and an interrupted write must not truncate the player's settings.
async function updateUserOptions(root: string, update: (options: string) => string): Promise<void> {
  const path = join(root, "UserOptions.ini");
  if (!existsSync(path)) return;
  const temporaryPath = `${path}.${randomUUID()}.tmp`;
  try {
    const current = await readFile(path, "utf8");
    const next = update(current);
    if (next === current) return;
    await writeFile(temporaryPath, next, "utf8");
    await rename(temporaryPath, path);
  } catch (error) {
    console.warn("UserOptions.ini was not updated; launching anyway.", error);
  } finally {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
  }
}

/**
 * The launcher only adds its own shortcuts to InputProfile_User.xml. When the
 * file is read-only or held by another program, the game starts with the
 * profile as it is, like UserOptions.ini above: the player keeps every binding
 * and only misses those shortcuts. A damaged profile still stops the launch.
 */
async function keepLockedInputProfile(root: string, update: () => Promise<void>): Promise<void> {
  const locked = (error: unknown): boolean => ["EPERM", "EACCES", "EBUSY"].includes((error as NodeJS.ErrnoException).code ?? "");
  try {
    // A read-only file is known at once; do not spend the rename retries on it.
    await access(join(root, "InputProfile_User.xml"), fsConstants.W_OK)
      .catch((error: unknown) => { if (locked(error)) throw error; });
    await update();
  } catch (error) {
    if (!locked(error)) throw error;
    console.warn("InputProfile_User.xml was not updated; launching anyway.", error);
  }
}

function buildLaunchArguments(
  launchTicket: string,
  runtime: RuntimeConfig,
  logsRoot: string,
  installId: string,
  localCreateSessionUrl: string,
  locale: AppLocale,
): string[] {
  const gatewayCreateSession = validateLocalCreateSessionUrl(localCreateSessionUrl);
  const voiceGrantOrigin = validateVoiceGrantOrigin(runtime.voiceGrantOrigin);
  const localLogs = join(logsRoot, installId, "local");
  const failureLogs = join(logsRoot, installId, "failure");
  return [
    `sessionid=${launchTicket}`,
    `server=${serverList(runtime)}`,
    `SteamGatewayUrl=${gatewayCreateSession}`,
    `VivoxGrantUrl=${voiceGrantOrigin}`,
    // The native stage enumerates this observer-local shim lobby. Steam IDs and
    // actor IDs are supplied later by the authenticated server/UI bridge.
    "thirdPartyCommandLine=+connect_lobby109775241000000001",
    `CommandQueue:motd_uri=${runtime.gatewayOrigin}/`,
    `CommandQueue:cb_uri=${runtime.gatewayOrigin}/`,
    `CommandQueue:eula_uri=${runtime.gatewayOrigin}/`,
    `LaunchTelemetry:Url=${runtime.gatewayOrigin}/h1z1xx/live/`,
    // Override only this process, preserving any saved ClientConfig language.
    `Internationalization:Locale=${GAME_LOCALE[locale]}`,
    "Logging:ConsoleLogLevel=999",
    "Logging:FileLogLevel=999",
    "Logging:LocalLogLevel=999",
    `Logging:Directory=${join(logsRoot, installId)}`,
    `Logging:LocalDirectory=${localLogs}`,
    `Logging:FailureDirectory=${failureLogs}`,
  ];
}

function validateVoiceGrantOrigin(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("Invalid ROTK voice grant origin");
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.pathname !== "/" ||
    parsed.search !== "" ||
    parsed.hash !== "" ||
    parsed.username !== "" ||
    parsed.password !== ""
  ) {
    throw new Error("Invalid ROTK voice grant origin");
  }
  return parsed.origin;
}

function windowsExitCode(code: number | null): string {
  if (code === null) return "inconnu";
  return `0x${(code >>> 0).toString(16).padStart(8, "0").toUpperCase()}`;
}

// STATUS_SYSTEM_INTEGRITY_POLICY_VIOLATION (ntstatus.h): "An Application
// Control policy has blocked this file." Smart App Control is one of them.
function exitCodeHint(code: number | null): string {
  if (windowsExitCode(code) !== "0xC0E90002") return "";
  return " Windows a bloqué un fichier du jeu avec une stratégie App Control : "
    + "vérifie le Contrôle intelligent des applications dans Sécurité Windows > Contrôle des applications et du navigateur.";
}

function earlyExitMessage(code: number | null, elapsedMs: number): string | null {
  // Zero is a normal close, as in the diagnostic reports (SUCCESS).
  if (code === 0 || elapsedMs >= GAME_EARLY_EXIT_MS) return null;
  const seconds = Math.max(1, Math.floor(elapsedMs / 1_000));
  return `H1Z1 s’est fermé ${seconds} s après son lancement (code Windows ${windowsExitCode(code)}).${exitCodeHint(code)} `
    + "Si tu ne l’as pas fermé toi-même, relance le jeu ; si ça recommence, Debug (dans les réglages) permet d’envoyer un rapport à ROTK.";
}

function waitForStableStartup(
  child: ChildProcess,
  durationMs = GAME_STARTUP_STABILITY_MS,
): Promise<void> {
  if (child.exitCode !== null) {
    return Promise.reject(new Error(
      `H1Z1 s’est fermé pendant son initialisation (code Windows ${windowsExitCode(child.exitCode)}).${exitCodeHint(child.exitCode)}`,
    ));
  }
  return new Promise((resolve, reject) => {
    const cleanup = (): void => {
      clearTimeout(timer);
      child.off("exit", onExit);
      child.off("error", onError);
    };
    const onExit = (code: number | null): void => {
      cleanup();
      reject(new Error(
        `H1Z1 s’est fermé pendant son initialisation (code Windows ${windowsExitCode(code)}).${exitCodeHint(code)}`,
      ));
    };
    const onError = (error: Error): void => {
      cleanup();
      reject(new Error(`Windows n’a pas pu initialiser H1Z1 : ${error.message}`));
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, durationMs);
    child.once("exit", onExit);
    child.once("error", onError);
    // Cover the narrow race where the process exits between the initial
    // exitCode check and listener registration.
    if (child.exitCode !== null) onExit(child.exitCode);
  });
}

export class GameLauncher {
  private child: ChildProcess | null = null;

  isRunning(): boolean {
    return this.child !== null && this.child.exitCode === null && !this.child.killed;
  }

  // H1Z1 can keep running after its window has gone (FAQ: Play stuck on IN
  // GAME until H1Z1.exe is ended in Task Manager). This is that same
  // termination; the usual exit event then hands Play back.
  stop(): boolean {
    return this.isRunning() && this.child!.kill();
  }

  async launch(request: LaunchRequest): Promise<number> {
    if (this.isRunning()) throw new Error("H1Z1 est déjà lancé depuis cette installation.");
    const installation = request.config.installation;
    if (!installation) throw new Error("Installe d’abord le client ROTK.");
    const installationRoot = await validateInstalledClient(installation);
    // Before attestation and the ticket, which are single-use.
    await assertExecutableNotRunning(join(installationRoot, "H1Z1.exe"));
    // Checked before the voice repair, attestation and ticket: on a Visual C++
    // runtime too old for rotkc.dll, H1Z1 can crash as it starts.
    await assertVisualCppRuntime(installationRoot);
    const localLogs = join(request.logsRoot, installation.installId, "local");
    const failureLogs = join(request.logsRoot, installation.installId, "failure");
    await mkdir(localLogs, { recursive: true });
    await mkdir(failureLogs, { recursive: true });

    // Repair the mandatory Vivox/crouch compatibility proxy before
    // attestation. The shotgun sprint proxy is applied by the attestation pass
    // itself, once the signed challenge has named its mode; an unknown
    // dinput8.dll blocks the launch instead of being silently deleted.
    await deployVivoxCompatibility(
      installationRoot,
      request.bundledVivoxProxyPath,
      request.bundledVivoxRuntimePath,
    );
    // Attestation expects the bundled shim's hash, so a shim shipped by a
    // launcher update must land before it measures; otherwise the first
    // launch after that update reports a mismatch for every honest player.
    await deploySteamShim(installationRoot, request.bundledShimPath);
    // Fonts the player picked in game; the game reads them only as it starts.
    await deployPlayerFonts(installationRoot, request.bundledFontsPath, request.config.playerFont);

    // Integrity attestation runs before the ticket exists: the whole point is
    // that a tampered installation never obtains one.
    let outcome: AttestationOutcome = request.attest
      ? await request.attest()
      : { status: "not-applicable", clientPatchMode: request.clientPatchModeFallback };

    // The durable website key reaches only the HTTPS account service. H1Z1
    // receives a short ticket and the Steam identity authenticated by it.
    let launchIdentity = await createLaunchTicket(
      request.identity.playerKey,
      request.runtime.launchTicketUrl,
      await ticketRequestOptions(request, outcome),
    ).catch(async (error: unknown) => {
      // A refused challenge (expired during a slow hash, policy changed
      // meanwhile) is not a verdict on the files: attest once more.
      if ((error as { code?: string } | null)?.code !== "attestation_retryable" || !request.attest) throw error;
      outcome = await request.attest();
      return createLaunchTicket(
        request.identity.playerKey,
        request.runtime.launchTicketUrl,
        await ticketRequestOptions(request, outcome),
      );
    });
    let sessionGateway = await startLocalSessionGateway(launchIdentity.ticket);
    let measured: AttestationOutcome = outcome;

    try {
      await prepareClient(
        request,
        installationRoot,
        sessionGateway.createSessionUrl,
        launchIdentity,
        outcome.clientPatchMode,
      );

      // Capture the prepared asset/configuration state before the first frame.
      // The freshness check below also covers time spent collecting diagnostics.
      await Promise.resolve().then(() => request.diagnostics?.onPreparing?.()).catch(() => undefined);

      // Client preparation may outlive the short launch ticket on a first run
      // or a slow disk. Refresh only after that expensive work, then rewrite
      // the identity-bound local gateway/configuration before spawning H1Z1.
      try {
        assertLaunchTicketFresh(launchIdentity);
      } catch {
        await sessionGateway.close().catch(() => undefined);
        // A fresh ticket needs a fresh attestation: the first challenge was
        // consumed by the request above and is not replayable.
        const refreshed = request.attest
          ? await request.attest()
          : { status: "not-applicable", clientPatchMode: request.clientPatchModeFallback } as const;
        measured = refreshed;
        launchIdentity = await createLaunchTicket(
          request.identity.playerKey,
          request.runtime.launchTicketUrl,
          await ticketRequestOptions(request, refreshed),
        );
        sessionGateway = await startLocalSessionGateway(launchIdentity.ticket);
        await prepareClient(
          request,
          installationRoot,
          sessionGateway.createSessionUrl,
          launchIdentity,
          refreshed.clientPatchMode,
        );
        assertLaunchTicketFresh(launchIdentity);
      }

      await assertCodeUnchangedSinceMeasurement(installationRoot, measured);

      const args = buildLaunchArguments(
        launchIdentity.ticket,
        request.runtime,
        request.logsRoot,
        installation.installId,
        sessionGateway.createSessionUrl,
        request.locale,
      );

      const executable = join(installationRoot, "H1Z1.exe");
      diagnosticCallback(() => request.diagnostics?.onIdentity({ displayName: launchIdentity.displayName, steamId: launchIdentity.steamId }));
      const patchLogPath = join(installationRoot, GAMEPLAY_PATCH_LOG_NAME);
      const patchLogStart = await gameplayPatchLogSize(patchLogPath);
      const child = spawn(executable, args, {
        cwd: installationRoot,
        env: sanitizedEnvironment(launchIdentity),
        detached: true,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: false,
        shell: false,
      });
      if (!child.pid) {
        // A failed spawn emits 'error' on the next tick even though no process
        // exists. The launch caller records the failure; absorb the event here.
        child.once("error", () => undefined);
        throw new Error("Windows n’a pas retourné l’identifiant du processus H1Z1.");
      }
      this.child = child;
      const spawnedAt = performance.now();
      let started = false;
      // Without the game's stdout there is no line to wait for, and a healthy
      // game must never be taken for a frozen one: no pipe, no stall report.
      const stallTimer = child.stdout ? setTimeout(() => {
        if (child.exitCode !== null) return;
        try { request.onStartupStalled?.(); } catch { /* The hook must not break the launch. */ }
      }, GAME_STARTUP_STALL_MS) : undefined;
      stallTimer?.unref?.();
      // The marker may arrive split across two chunks: keep a short tail.
      let startupTail = "";
      let startupSeen = false;
      let patchLogPoll: ReturnType<typeof setInterval> | undefined;
      const markStarted = (): void => {
        startupSeen = true;
        startupTail = "";
        clearTimeout(stallTimer);
        clearInterval(patchLogPoll);
      };
      const watchStartup = (text: string): void => {
        if (startupSeen) return;
        const seen = startupTail + text;
        if (!seen.includes(GAME_STARTUP_MARKER)) {
          startupTail = seen.slice(-GAME_STARTUP_MARKER.length);
          return;
        }
        markStarted();
      };
      if (stallTimer) {
        const gamePid = child.pid;
        let checking = false;
        patchLogPoll = setInterval(() => {
          if (startupSeen || checking) return;
          checking = true;
          void gameplayPatchLogMentions(patchLogPath, gamePid, patchLogStart)
            .then((seen) => { if (seen && !startupSeen) markStarted(); })
            .finally(() => { checking = false; });
        }, GAMEPLAY_PATCH_LOG_POLL_MS);
        patchLogPoll.unref?.();
      }
      for (const stream of ["stdout", "stderr"] as const) {
        child[stream]?.setEncoding("utf8");
        child[stream]?.on("data", (text: string) => {
          if (stream === "stdout") watchStartup(text);
          diagnosticCallback(() => request.diagnostics?.onOutput(stream, text));
        });
        child[stream]?.on("error", () => undefined);
      }
      diagnosticCallback(() => request.diagnostics?.onSpawned(child.pid!));
      let finalized = false;
      const finalize = (code: number | null, signal: NodeJS.Signals | null = null): void => {
        if (finalized) return;
        finalized = true;
        clearTimeout(stallTimer);
        clearInterval(patchLogPoll);
        // A startup failure is already reported by the rejected launch below.
        const earlyExit = started ? earlyExitMessage(code, performance.now() - spawnedAt) : null;
        try { request.presence?.stop(); } catch { /* Presence is optional. */ }
        if (this.child === child) this.child = null;
        void sessionGateway.close().catch(() => undefined);
        // Preserve the local gateway/game lifecycle, but keep the launcher alive
        // until the final report has been persisted when its window was closed.
        const collected = Promise.resolve().then(() => request.diagnostics?.onExit(code, signal));
        void collected.catch(() => undefined).finally(() => {
          if (earlyExit) {
            try { request.onEarlyExit?.(earlyExit); } catch { /* The message must not block the exit callback. */ }
          }
          request.onExit(code);
        });
      };
      child.once("exit", (code, signal) => finalize(code, signal));
      child.once("error", () => finalize(null));
      // Do not report IN GAME for a native process that dies in its loader or
      // PreInitialize path. This was the visible failure mode of launcher
      // 1.4.0: H1Z1 exited with 0xc00000fd immediately after spawn, while the
      // renderer had already switched to the running state.
      await waitForStableStartup(child);
      started = true;
      if (!finalized) {
        try { request.presence?.start(child.pid); } catch { /* Presence is optional. */ }
      }
      child.unref();
      return child.pid;
    } catch (error) {
      await sessionGateway.close().catch(() => undefined);
      throw error;
    }
  }
}

export const gameLauncherInternals = {
  sanitizedEnvironment,
  validateMarker,
  validateInstalledClient,
  prepareClient,
  buildLaunchArguments,
  validateVoiceGrantOrigin,
  windowsExitCode,
  earlyExitMessage,
};
