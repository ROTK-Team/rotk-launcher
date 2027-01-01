import { afterEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

const io = vi.hoisted(() => ({ events: [] as string[] }));

vi.mock("node:fs/promises", async (original) => {
  const actual = await original<typeof fs>();
  return {
    ...actual,
    open: async (...args: Parameters<typeof fs.open>) => {
      const handle = await actual.open(...args);
      const sync = handle.sync.bind(handle);
      handle.sync = async () => {
        io.events.push(`sync ${basename(String(args[0]))}`);
        return sync();
      };
      return handle;
    },
    rename: async (from: Parameters<typeof fs.rename>[0], to: Parameters<typeof fs.rename>[1]) => {
      io.events.push(`rename ${basename(String(from))} ${basename(String(to))}`);
      return actual.rename(from, to);
    },
  };
});

const { prepareWeaponStanceProfile } = await import("../electron/services/weapon-stance-profile.js");

const source = '<Profile name="User"><ActionSet name="Generic"><Action name="OpenMap"><Trigger>M</Trigger></Action></ActionSet></Profile>';
const roots: string[] = [];

afterEach(async () => {
  io.events.length = 0;
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("weapon stance profile writes", () => {
  it("flushes the profile and the ownership file before renaming them into place", async () => {
    const root = await mkdtemp(join(tmpdir(), "rotk-stance-durable-"));
    roots.push(root);
    await writeFile(join(root, "InputProfile_User.xml"), source);
    await prepareWeaponStanceProfile(root, join(root, "state"), true);

    for (const target of ["weapon-stance.v1.json", "InputProfile_User.xml"]) {
      const renamed = io.events.findIndex((event) => event.startsWith("rename ") && event.endsWith(` ${target}`));
      expect(renamed, target).toBeGreaterThan(-1);
      const temporary = io.events[renamed].split(" ")[1];
      expect(io.events.slice(0, renamed), target).toContain(`sync ${temporary}`);
    }
    expect(await readFile(join(root, "InputProfile_User.xml"), "utf8")).toContain('name="ToggleWeaponStance"');
  });

  it("flushes the ownership file written on a first launch", async () => {
    const root = await mkdtemp(join(tmpdir(), "rotk-stance-durable-first-"));
    roots.push(root);
    await prepareWeaponStanceProfile(root, join(root, "state"), true);
    expect(io.events).toContain("sync weapon-stance.v1.json");
    expect(JSON.parse(await readFile(join(root, "state", "weapon-stance.v1.json"), "utf8")))
      .toEqual({ added: ["ToggleWeaponStance"], removedNetworkN: false });
  });
});
