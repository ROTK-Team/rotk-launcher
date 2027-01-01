import { constants } from "node:fs";
import { copyFile, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { retryFs } from "./fs-safe.js";
import { join } from "node:path";
import { elements, attribute, replaceBody } from "./interface-input-profile.js";

export interface StanceProfileState { added: string[]; removedNetworkN: boolean; }
const defaults = { ToggleWeaponStance: "V" };
/** Retired custom console action; no replacement shortcut is installed. */
const LEGACY_CONSOLE = "ROTKConsole";
/** Pinned per release; the prepared rollback build sets this to false. */
export const WEAPON_STANCE_ENABLED = true;

/**
 * Write and flush to disk before anything renames the file: NTFS can commit a
 * rename and the new size before the data, and a power cut then leaves a file
 * of the right size full of NUL bytes (#161).
 */
async function writeDurably(path: string, text: string, flag: "w" | "wx"): Promise<void> {
  const handle = await open(path, flag);
  try {
    await handle.writeFile(text, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/** Retire the custom console without resetting any other player bindings. */
export function migrateStanceProfile(source: string, enabled: boolean,
  previous: StanceProfileState = { added: [], removedNetworkN: false },
): { text: string; state: StanceProfileState } {
  const generic = elements(source, "ActionSet").find(e => attribute(e.opening, "name") === "Generic");
  if (!generic && !/<\/Profile\s*>/.test(source)) throw new Error("Profil de touches invalide : Profile absent.");
  let body = generic?.body ?? "";
  const state = { added: previous.added.filter(name => name !== LEGACY_CONSOLE), removedNetworkN: false };
  const find = (name: string) => elements(body, "Action").find(e => attribute(e.opening, "name") === name);
  for (const action of elements(body, "Action").reverse()) {
    if (attribute(action.opening, "name") === LEGACY_CONSOLE)
      body = body.slice(0, action.start) + body.slice(action.end);
  }
  const network = find("ToggleNetworkStats");
  // Give back only the N we removed; a later rebind of the action stays.
  if (previous.removedNetworkN && network && elements(network.body, "Trigger").length === 0) {
    const replacement = network.opening.replace(/\/\s*>$/, ">") + "<Trigger>N</Trigger></Action>";
    body = body.slice(0, network.start) + replacement + body.slice(network.end);
  }
  if (enabled) {
    for (const [name, key] of Object.entries(defaults)) {
      if (find(name)) continue;
      body += `\n    <Action name="${name}" version="1"><Trigger>${key}</Trigger></Action>\n`;
      if (!state.added.includes(name)) state.added.push(name);
    }
  } else {
    for (const action of elements(body, "Action").reverse()) {
      if (state.added.includes(attribute(action.opening, "name") ?? ""))
        body = body.slice(0, action.start) + body.slice(action.end);
    }
    state.added = [];
  }
  const text = generic
    ? source.slice(0, generic.start) + replaceBody(generic, body) + source.slice(generic.end)
    : source.replace(/<\/Profile\s*>/, `<ActionSet name="Generic">${body}</ActionSet>\n$&`);
  return { text, state };
}

export async function prepareWeaponStanceProfile(root: string, stateRoot: string, enabled = true): Promise<void> {
  const profile = join(root, "InputProfile_User.xml"), stateFile = join(stateRoot, "weapon-stance.v1.json");
  const source = await readFile(profile, "utf8").catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return null;
    throw e;
  });
  // A first launch inherits both actions from the attested Default profile.
  // Record ownership before the game serializes User, so rollback can remove
  // those actions on installations that had no user profile before this update.
  if (source === null) {
    if (enabled) {
      await mkdir(stateRoot, { recursive: true });
      await writeDurably(stateFile, JSON.stringify({ added: Object.keys(defaults), removedNetworkN: false }), "wx")
        .catch((e: NodeJS.ErrnoException) => { if (e.code !== "EEXIST") throw e; });
    }
    return;
  }
  let previous: StanceProfileState | undefined;
  const saved = await readFile(stateFile, "utf8").catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return null;
    throw e;
  });
  if (saved !== null) {
    const value = (() => { try { return JSON.parse(saved) as StanceProfileState | null; } catch { return null; } })();
    if (Array.isArray(value?.added) && value.added.every(v => Object.hasOwn(defaults, v) || v === LEGACY_CONSOLE) && typeof value.removedNetworkN === "boolean") {
      previous = value;
    } else {
      // An empty or damaged ownership file (e.g. a crash mid-write) used to
      // fail every launch. Treat it as absent: we only lose the right to undo
      // our own changes on rollback (remove our V binding, give back an N an
      // older build removed), never touch a player binding. The file is kept
      // aside for bug reports; the state write below replaces it anyway.
      await rename(stateFile, `${stateFile}.corrupt`).catch(() => undefined);
    }
  }
  const result = migrateStanceProfile(source, enabled, previous);
  await mkdir(stateRoot, { recursive: true });
  await copyFile(profile, join(stateRoot, "InputProfile_User.before-stance.xml"), constants.COPYFILE_EXCL)
    .catch((e: NodeJS.ErrnoException) => { if (e.code !== "EEXIST") throw e; });
  // Acquisition records ownership first; rollback releases it only after the
  // profile is restored. A crash between either pair remains retryable.
  const writes = [[stateFile, JSON.stringify(result.state), saved], [profile, result.text, source]];
  for (const [path, text, current] of enabled ? writes : writes.reverse()) {
    // Nothing to change, nothing to write: a profile the player made read-only
    // to keep their bindings used to fail every launch on this rename.
    if (text === current) continue;
    const temporary = `${path}.stance-${process.pid}.tmp`;
    try { await writeDurably(temporary, text!, "w"); await retryFs(() => rename(temporary, path!)); }
    finally { await rm(temporary, { force: true }); }
  }
}
