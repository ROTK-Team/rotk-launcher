import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  GAMEPLAY_MARKER_CONTENTS,
  GAMEPLAY_MARKER_FILE_NAME,
  GAMEPLAY_MARKER_SHA256,
  GAMEPLAY_PATCH_BYTES,
  GAMEPLAY_PATCH_FILE_NAME,
  GAMEPLAY_PATCH_SHA256,
  RETIRED_GAMEPLAY_PATCHES,
  gameplayPatchInternals,
  readCachedGameplayPatchMode,
  recordGameplayPatchState,
  type GameplayPatchPolicy,
} from "../electron/services/gameplay-patch.js";

const workspaces: string[] = [];
const digest = (value: string): string =>
  createHash("sha256").update(value).digest("hex");

const MARKER_CONTENTS =
  "mode=anti-slow-v3\npatch=1046F98:8f>82,1046FE5:74>eb\n";

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), "rotk-gameplay-patch-"));
  workspaces.push(directory);
  const root = join(directory, "game");
  const userData = join(directory, "user-data");
  const bundledPath = join(directory, "bundled-dinput8.dll");
  const activePath = join(root, GAMEPLAY_PATCH_FILE_NAME);
  const active = "active v3 gameplay patch fixture";
  const retiredOld = "retired 1.4.3 gameplay patch fixture";
  const retiredStable = "retired stable gameplay fixture";
  const h1z1 = "supported H1Z1 fixture";
  const policy: GameplayPatchPolicy = {
    active: { sha256: digest(active), bytes: Buffer.byteLength(active) },
    retired: [
      { sha256: digest(retiredOld), bytes: Buffer.byteLength(retiredOld) },
      { sha256: digest(retiredStable), bytes: Buffer.byteLength(retiredStable) },
    ],
    marker: {
      fileName: GAMEPLAY_MARKER_FILE_NAME,
      contents: MARKER_CONTENTS,
      sha256: digest(MARKER_CONTENTS),
    },
    h1z1: { sha256: digest(h1z1), bytes: Buffer.byteLength(h1z1) },
  };
  await mkdir(root);
  await mkdir(userData);
  await writeFile(join(root, "H1Z1.exe"), h1z1);
  await writeFile(bundledPath, active);
  return {
    directory,
    root,
    userData,
    bundledPath,
    activePath,
    markerPath: join(root, GAMEPLAY_MARKER_FILE_NAME),
    active,
    retiredOld,
    retiredStable,
    h1z1,
    policy,
  };
}

afterEach(async () => {
  await Promise.all(workspaces.splice(0).map((path) =>
    rm(path, { recursive: true, force: true })));
});

describe("shotgun sprint patch deployment", () => {
  it("pins the v3 and retired production artifacts exactly", () => {
    expect(GAMEPLAY_PATCH_SHA256).toBe(
      "a0b029e18813935a2f2e079e8d428623bdd11755b85fcdeee74afa16e56a3bf7",
    );
    expect(GAMEPLAY_PATCH_BYTES).toBe(100_864);
    expect(RETIRED_GAMEPLAY_PATCHES).toEqual([
      { sha256: "701a216cf896254fa3d26cfbecbf158c6fa7e7fe2c753ece1132b6c4c88bac31", bytes: 71_168 },
      { sha256: "f6611f3ab31aa28eca251b54402ca9927efea090b94706d3e41e5c458c9b8caa", bytes: 69_632 },
      { sha256: "48268b1080ef1caa7314c45513620d7af3e1db058ba6a43305eb1829095f1eec", bytes: 55_808 },
      { sha256: "f3a66a96f5ddcd7018098948e46b34ba64eecc68d7a12c6fc8d8654055126a74", bytes: 59_904 },
      { sha256: "3d2319e6ac4f598ffe90c9389129e56d4e892896276b639d2d1eeb9b16d6dc6a", bytes: 59_904 },
      { sha256: "ffe3456b095832bb2dd2c97893e074fe07b34af6dd8afb1b410bb9110ca387e0", bytes: 58_880 },
      { sha256: "7de5b115a302a44042b7361bf31112a66b473aa8e21f21ae29572ff254eafc30", bytes: 58_368 },
      { sha256: "b1f35314f2e183cdc1ccbbc2b24ee76b8e991179e1adb653f560128d500852d9", bytes: 48_128 },
      { sha256: "d8943e14657aa8289f0c1dca368e21dee4df2404101a4f03b3a6bf5b1fbf64b0", bytes: 50_688 },
      { sha256: "e969dedbb8f7a130449c5d38fd3e4f6fb34ba61abfdc3d413f63a069d4a7b36e", bytes: 47_616 },
      { sha256: "50fc571d149adac1a86470ba79954ea35f713e2d02c8d88ef2baf22f326f525a", bytes: 44_032 },
      { sha256: "314041801ea331358cb73fd2fce3dd1c71edbb19a5b2654f285014ab5260e41f", bytes: 41_472 },
      { sha256: "987fa5657408422d984a31f18739af4514221cf25be3d5de31e3a64edcb54649", bytes: 33_792 },
      { sha256: "73d6a0fca5ee4a0aac04be49b2440fd26545444bf912fc3e69a5287824c4f230", bytes: 34_816 },
      { sha256: "2c8c7d65f8410a2f05f58318978b44f08860c4f5647b5474a11bf70a0ebc0b3a", bytes: 34_304 },
      { sha256: "f27379c09f04db9abbeeaee56a0231fe7aeaa2e9570e670091c75a85871e67db", bytes: 33_792 },
      { sha256: "6ca1a0b1c28f8d11482a416e9f9d8b6330db253a78ed79b9301ec31198ce7845", bytes: 33_792 },
      { sha256: "36fba2037b0c9b1829e7c7e8bbedbcf5a962f495de4e8c63880b785745dcac3a", bytes: 25_088 },
      {
        sha256: "307603aaebdebf52fa55ad0a7337abd785e5190d1bf71e07520240fed51fbd7a",
        bytes: 24_064,
      },
      {
        sha256: "0d5603169fe86f874f9d6059a4f62a10b41d4dce31849561b59f0dc75e21a109",
        bytes: 21_504,
      },
    ]);
    expect(GAMEPLAY_MARKER_CONTENTS).toContain("mode=anti-slow-v3");
    expect(GAMEPLAY_MARKER_CONTENTS).toContain("patch=1046F98:8f>82,1046FE5:74>eb");
    expect(GAMEPLAY_MARKER_CONTENTS).toContain(
      "proxySha256=A0B029E18813935A2F2E079E8D428623BDD11755B85FCDEEE74AFA16E56A3BF7",
    );
    expect(GAMEPLAY_MARKER_CONTENTS).toContain(
      "h1z1Sha256=5F5A4922B0671E4ED8FD415E753BE096EF7A17E360AE80E025F11544C8DB9261",
    );
    expect(GAMEPLAY_MARKER_SHA256).toBe(digest(GAMEPLAY_MARKER_CONTENTS));
  });

  it("accepts the exact artifact packaged by the launcher", async () => {
    const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
    const bundledPath = join(repositoryRoot, "resources", "patches", "dinput8.dll");

    await expect(gameplayPatchInternals.assertBundledPatch(
      bundledPath,
      gameplayPatchInternals.DEFAULT_POLICY,
    )).resolves.toBeUndefined();
  });

  it("installs the DLL and its opt-in marker, then is idempotent", async () => {
    const value = await fixture();

    await expect(
      gameplayPatchInternals.deployGameplayPatchWithPolicy(
        value.root,
        value.bundledPath,
        value.policy,
      ),
    ).resolves.toBe("installed");
    await expect(readFile(value.activePath, "utf8")).resolves.toBe(value.active);
    await expect(readFile(value.markerPath, "utf8")).resolves.toBe(MARKER_CONTENTS);

    await expect(
      gameplayPatchInternals.deployGameplayPatchWithPolicy(
        value.root,
        value.bundledPath,
        value.policy,
      ),
    ).resolves.toBe("up-to-date");
  });

  it("repairs a missing marker without replacing the active DLL", async () => {
    const value = await fixture();
    await writeFile(value.activePath, value.active);

    await expect(
      gameplayPatchInternals.deployGameplayPatchWithPolicy(
        value.root,
        value.bundledPath,
        value.policy,
      ),
    ).resolves.toBe("up-to-date");
    await expect(readFile(value.markerPath, "utf8")).resolves.toBe(MARKER_CONTENTS);
  });

  it("atomically replaces both retired ROTK artifacts", async () => {
    for (const retired of ["retiredOld", "retiredStable"] as const) {
      const value = await fixture();
      await writeFile(value.activePath, value[retired]);

      await expect(
        gameplayPatchInternals.deployGameplayPatchWithPolicy(
          value.root,
          value.bundledPath,
          value.policy,
        ),
      ).resolves.toBe("replaced");
      await expect(readFile(value.activePath, "utf8")).resolves.toBe(value.active);
    }
  });

  it("validates the bundled artifact before changing the client", async () => {
    const value = await fixture();
    await writeFile(value.activePath, value.retiredOld);
    await writeFile(value.bundledPath, "corrupt bundled patch");

    await expect(
      gameplayPatchInternals.deployGameplayPatchWithPolicy(
        value.root,
        value.bundledPath,
        value.policy,
      ),
    ).rejects.toThrow(/embarqué est absent ou modifié/i);
    await expect(readFile(value.activePath, "utf8")).resolves.toBe(value.retiredOld);
  });

  it("rejects an unsupported H1Z1 build before changing the client", async () => {
    const value = await fixture();
    await writeFile(value.activePath, value.retiredOld);
    await writeFile(join(value.root, "H1Z1.exe"), "unsupported H1Z1");

    await expect(
      gameplayPatchInternals.deployGameplayPatchWithPolicy(
        value.root,
        value.bundledPath,
        value.policy,
      ),
    ).rejects.toThrow(/version de H1Z1.+pas compatible/i);
    await expect(readFile(value.activePath, "utf8")).resolves.toBe(value.retiredOld);
  });

  it("leaves an unknown same-size DLL untouched and blocks deployment", async () => {
    const value = await fixture();
    const unknown = "x".repeat(value.policy.active.bytes);
    await writeFile(value.activePath, unknown);

    await expect(
      gameplayPatchInternals.deployGameplayPatchWithPolicy(
        value.root,
        value.bundledPath,
        value.policy,
      ),
    ).rejects.toThrow(/dinput8[.]dll inconnu/i);
    await expect(readFile(value.activePath, "utf8")).resolves.toBe(unknown);
  });

  it("fails closed when the marker cannot be written", async () => {
    const value = await fixture();
    await mkdir(value.markerPath);

    await expect(
      gameplayPatchInternals.deployGameplayPatchWithPolicy(
        value.root,
        value.bundledPath,
        value.policy,
      ),
    ).rejects.toThrow(/marqueur/i);
    await expect(stat(value.activePath)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("leaves links and directories untouched and blocks deployment", async () => {
    const directoryValue = await fixture();
    await mkdir(directoryValue.activePath);
    await expect(
      gameplayPatchInternals.deployGameplayPatchWithPolicy(
        directoryValue.root,
        directoryValue.bundledPath,
        directoryValue.policy,
      ),
    ).rejects.toThrow(/dinput8[.]dll inconnu/i);
    await expect(stat(directoryValue.activePath).then((entry) => entry.isDirectory()))
      .resolves.toBe(true);

    const linkValue = await fixture();
    // A directory junction exercises the Windows reparse-point path without
    // requiring the elevated privilege needed to create a file symlink.
    const unrelated = join(linkValue.root, "unrelated-directory");
    const sentinel = join(unrelated, "sentinel.txt");
    await mkdir(unrelated);
    await writeFile(sentinel, linkValue.retiredOld);
    await symlink(unrelated, linkValue.activePath, "junction");
    await expect(
      gameplayPatchInternals.deployGameplayPatchWithPolicy(
        linkValue.root,
        linkValue.bundledPath,
        linkValue.policy,
      ),
    ).rejects.toThrow(/dinput8[.]dll inconnu/i);
    await expect(readFile(sentinel, "utf8")).resolves.toBe(linkValue.retiredOld);
  });
});

describe("shotgun sprint patch depatch", () => {
  it("removes the marker first and then the active DLL, idempotently", async () => {
    const value = await fixture();
    await writeFile(value.activePath, value.active);
    await writeFile(value.markerPath, MARKER_CONTENTS);

    await expect(
      gameplayPatchInternals.depatchGameplayPatchWithPolicy(value.root, value.policy),
    ).resolves.toBe("removed");
    await expect(stat(value.activePath)).rejects.toMatchObject({ code: "ENOENT" });
    await expect(stat(value.markerPath)).rejects.toMatchObject({ code: "ENOENT" });
    await expect(
      gameplayPatchInternals.depatchGameplayPatchWithPolicy(value.root, value.policy),
    ).resolves.toBe("absent");
  });

  it("also removes the exact retired artifacts", async () => {
    for (const key of ["retiredOld", "retiredStable"] as const) {
      const value = await fixture();
      await writeFile(value.activePath, value[key]);

      await expect(
        gameplayPatchInternals.depatchGameplayPatchWithPolicy(value.root, value.policy),
      ).resolves.toBe("removed");
      await expect(stat(value.activePath)).rejects.toMatchObject({ code: "ENOENT" });
    }
  });

  it("preserves an unknown DLL and blocks the rollback", async () => {
    const value = await fixture();
    const unknown = "x".repeat(value.policy.active.bytes);
    await writeFile(value.activePath, unknown);

    await expect(
      gameplayPatchInternals.depatchGameplayPatchWithPolicy(value.root, value.policy),
    ).rejects.toThrow(/dinput8[.]dll inconnu/i);
    await expect(readFile(value.activePath, "utf8")).resolves.toBe(unknown);
  });
});

describe("shotgun sprint patch state", () => {
  it("classifies and rechecks both modes", async () => {
    const value = await fixture();
    await expect(
      gameplayPatchInternals.gameplayPatchInstallStateWithPolicy(value.root, value.policy),
    ).resolves.toBe("clean");

    await gameplayPatchInternals.deployGameplayPatchWithPolicy(
      value.root,
      value.bundledPath,
      value.policy,
    );
    await expect(
      gameplayPatchInternals.gameplayPatchInstallStateWithPolicy(value.root, value.policy),
    ).resolves.toBe("patched");
    await expect(
      gameplayPatchInternals.assertGameplayPatchStateWithPolicy(
        value.root,
        "patched",
        value.policy,
      ),
    ).resolves.toBeUndefined();

    await rm(value.markerPath, { force: true });
    await expect(
      gameplayPatchInternals.assertGameplayPatchStateWithPolicy(
        value.root,
        "patched",
        value.policy,
      ),
    ).rejects.toThrow(/installé/i);

    await gameplayPatchInternals.depatchGameplayPatchWithPolicy(value.root, value.policy);
    await expect(
      gameplayPatchInternals.assertGameplayPatchStateWithPolicy(
        value.root,
        "clean",
        value.policy,
      ),
    ).resolves.toBeUndefined();
  });

  it("round-trips the last server-directed mode in AppData", async () => {
    const value = await fixture();
    await expect(readCachedGameplayPatchMode(value.userData)).resolves.toBeNull();

    await recordGameplayPatchState(value.userData, {
      mode: "patched",
      dllSha256: GAMEPLAY_PATCH_SHA256,
      markerSha256: GAMEPLAY_MARKER_SHA256,
      policyVersion: "2026.09.18-0001",
    });
    await expect(readCachedGameplayPatchMode(value.userData)).resolves.toBe("patched");

    await recordGameplayPatchState(value.userData, {
      mode: "clean",
      dllSha256: null,
      markerSha256: null,
      policyVersion: "2026.09.18-0002",
    });
    await expect(readCachedGameplayPatchMode(value.userData)).resolves.toBe("clean");

    await writeFile(
      join(value.userData, gameplayPatchInternals.STATE_FILE_NAME),
      "not json",
    );
    await expect(readCachedGameplayPatchMode(value.userData)).resolves.toBeNull();
  });
});
