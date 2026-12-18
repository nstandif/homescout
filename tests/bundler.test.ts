import { afterEach, describe, expect, it } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { bundleSkills } from "../src/bundler/build";
import { createBundlerProgram } from "../src/bundler/cli";
import { BundlerError } from "../src/bundler/types";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("bundleSkills", () => {
  it("builds all discovered fixture skills into deterministic zips and unpacked dirs", async () => {
    const out1 = makeTempDir("bundle-out1-");
    const out2 = makeTempDir("bundle-out2-");
    const skillsDir = resolve("tests/fixtures/skills");

    const res1 = await bundleSkills({ skillsDir, outDir: out1 });
    const res2 = await bundleSkills({ skillsDir, outDir: out2 });

    expect(res1.map((r) => r.name)).toEqual(["home-scout-cli", "scouting-homes"]);
    for (const skill of res1) {
      expect(existsSync(join(out1, skill.name, "SKILL.md"))).toBe(true);
      expect(existsSync(join(out1, skill.name, "scripts", "home-scout.mjs"))).toBe(true);
      expect(existsSync(join(out1, skill.name, "scripts", "homeharvest.py"))).toBe(true);
      expect(existsSync(join(out1, skill.name, "scripts", "requirements.txt"))).toBe(true);
      const z1 = readFileSync(join(out1, `${skill.name}.zip`));
      const z2 = readFileSync(join(out2, `${skill.name}.zip`));
      expect(z1.equals(z2)).toBe(true);
    }
    expect(res2.length).toBe(2);
  });

  it("supports --skill filtering and --validate-only without writing files", async () => {
    const outDir = makeTempDir("bundle-valonly-");
    const res = await bundleSkills({
      skillsDir: resolve("tests/fixtures/skills"),
      skill: "home-scout-cli",
      outDir,
      validateOnly: true,
    });
    expect(res.map((r) => r.name)).toEqual(["home-scout-cli"]);
    expect(existsSync(join(outDir, "home-scout-cli"))).toBe(false);
    expect(existsSync(join(outDir, "home-scout-cli.zip"))).toBe(false);
  });

  it("rejects missing source files with MISSING_SOURCE", async () => {
    const outDir = makeTempDir("bundle-miss-");
    await expect(
      bundleSkills({
        skillsDir: join(outDir, "does-not-exist"),
        outDir,
      })
    ).rejects.toMatchObject({ code: "MISSING_SOURCE", exitCode: 1 });
  });

  it("rejects empty skills directory or unknown --skill filter with NO_SKILLS_FOUND", async () => {
    const empty = makeTempDir("bundle-empty-");
    const outDir = makeTempDir("bundle-out-");
    await expect(bundleSkills({ skillsDir: empty, outDir })).rejects.toMatchObject({
      code: "NO_SKILLS_FOUND",
      exitCode: 1,
    });
    await expect(
      bundleSkills({
        skillsDir: resolve("tests/fixtures/skills"),
        skill: "missing-skill",
        outDir,
      })
    ).rejects.toMatchObject({
      code: "NO_SKILLS_FOUND",
      exitCode: 1,
    });
  });

  it("rejects duplicate injected path and hidden file, preserving prior valid zip", async () => {
    const skillsDir = makeTempDir("bundle-bad-");
    const outDir = makeTempDir("bundle-preserve-");
    const skillDir = join(skillsDir, "my-skill");
    mkdirSync(join(skillDir, "scripts"), { recursive: true });
    writeFileSync(
      join(skillDir, "SKILL.md"),
      "---\nname: my-skill\ndescription: Valid description.\n---\n# Body\n"
    );

    await bundleSkills({ skillsDir, outDir });
    const zipPath = join(outDir, "my-skill.zip");
    const previousZip = readFileSync(zipPath);

    writeFileSync(join(skillDir, ".DS_Store"), "junk");
    writeFileSync(join(skillDir, "scripts", "requirements.txt"), "collision\n");

    let caught: unknown;
    try {
      await bundleSkills({ skillsDir, outDir });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(BundlerError);
    const be = caught as BundlerError;
    expect(be.code).toBe("BUNDLE_INVALID");
    expect(be.exitCode).toBe(2);
    expect(be.violations?.some((v) => v.code === "HIDDEN_PATH")).toBe(true);
    expect(be.violations?.some((v) => v.code === "DUPLICATE_PATH")).toBe(true);
    expect(readFileSync(zipPath).equals(previousZip)).toBe(true);
  });

  it("reports BUILD_FAILED when buildCli fails", async () => {
    const outDir = makeTempDir("bundle-buildfail-");
    await expect(
      bundleSkills({
        skillsDir: resolve("tests/fixtures/skills"),
        outDir,
        buildCli: async () => {
          throw new BundlerError("BUILD_FAILED", "synthetic failure", 1);
        },
      })
    ).rejects.toMatchObject({ code: "BUILD_FAILED", exitCode: 1 });
  });

  it("runs emitted scripts/home-scout.mjs under node with mocked HOME_SCOUT_PYTHON", async () => {
    const outDir = makeTempDir("bundle-node-");
    await bundleSkills({
      skillsDir: resolve("tests/fixtures/skills"),
      skill: "home-scout-cli",
      outDir,
    });

    const fakePy = join(outDir, "fake-python.sh");
    writeFileSync(
      fakePy,
      `#!/usr/bin/env bash
echo '{"records":[{"property_id":"42","formatted_address":"42 Oak St, Austin, TX 78701","status":"off_market","estimated_value":600000,"sqft":2200,"text":"Sunny pool","tags":["pool"]}]}'
`
    );
    chmodSync(fakePy, 0o755);

    const script = join(outDir, "home-scout-cli", "scripts", "home-scout.mjs");
    const env = { ...process.env, HOME_SCOUT_PYTHON: fakePy };

    const helpProc = Bun.spawn(["node", script, "--help"], { stdout: "pipe", stderr: "pipe", env });
    const [helpOut, helpCode] = await Promise.all([new Response(helpProc.stdout).text(), helpProc.exited]);
    expect(helpCode).toBe(0);
    expect(helpOut).toContain("scout");

    const scoutProc = Bun.spawn(["node", script, "scout", "--location", "Austin, TX", "--json"], {
      stdout: "pipe",
      stderr: "pipe",
      env,
    });
    const [scoutOut, scoutCode] = await Promise.all([
      new Response(scoutProc.stdout).text(),
      scoutProc.exited,
    ]);
    expect(scoutCode).toBe(0);
    expect((JSON.parse(scoutOut) as { count: number }).count).toBe(1);

    const inspectProc = Bun.spawn(["node", script, "inspect", "homeharvest:42", "--json"], {
      stdout: "pipe",
      stderr: "pipe",
      env,
    });
    const [inspectOut, inspectCode] = await Promise.all([
      new Response(inspectProc.stdout).text(),
      inspectProc.exited,
    ]);
    expect(inspectCode).toBe(0);
    expect((JSON.parse(inspectOut) as { features: { hasPool: boolean } }).features.hasPool).toBe(true);
  });
});

describe("bundler CLI", () => {
  it("emits JSON summary when --validate-only --json is passed", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const program = createBundlerProgram({
      stdout: (s) => out.push(s),
      stderr: (s) => err.push(s),
      throwOnError: true,
    });
    await program.parseAsync([
      "node",
      "bundle",
      "--skills-dir",
      resolve("tests/fixtures/skills"),
      "--validate-only",
      "--json",
    ]);
    expect(err).toEqual([]);
    const parsed = JSON.parse(out.join("\n")) as {
      ok: boolean;
      skills: Array<{ name: string; valid: boolean }>;
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.skills.map((s) => s.name)).toEqual(["home-scout-cli", "scouting-homes"]);
  });
});
