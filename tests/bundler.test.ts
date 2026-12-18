import { afterEach, describe, expect, it } from "bun:test";
import { CommanderError } from "commander";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildCliBundle, bundleSkills, writeSkillOutputsAtomic } from "../src/bundler/build";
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

  it("rejects missing source files or directories passed as entry/helper with MISSING_SOURCE", async () => {
    const outDir = makeTempDir("bundle-miss-");
    const dirAsFile = makeTempDir("bundle-dir-as-file-");
    const skillsDir = resolve("tests/fixtures/skills");
    await expect(
      bundleSkills({
        skillsDir: join(outDir, "does-not-exist"),
        outDir,
      })
    ).rejects.toMatchObject({ code: "MISSING_SOURCE", exitCode: 1 });
    await expect(
      bundleSkills({
        skillsDir,
        entryPath: dirAsFile,
        outDir,
      })
    ).rejects.toMatchObject({ code: "MISSING_SOURCE", exitCode: 1 });
    await expect(
      bundleSkills({
        skillsDir,
        helperPath: dirAsFile,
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

  it("rejects empty or whitespace --skill filter with INVALID_ARGS", async () => {
    const outDir = makeTempDir("bundle-emptyskill-");
    await expect(
      bundleSkills({
        skillsDir: resolve("tests/fixtures/skills"),
        skill: "",
        outDir,
      })
    ).rejects.toMatchObject({ code: "INVALID_ARGS", exitCode: 2 });
    await expect(
      bundleSkills({
        skillsDir: resolve("tests/fixtures/skills"),
        skill: "   ",
        outDir,
      })
    ).rejects.toMatchObject({ code: "INVALID_ARGS", exitCode: 2 });
  });

  it("replaces existing unpacked dir cleanly and rolls back backup if rename fails", () => {
    const outDir = makeTempDir("bundle-atomic-");
    const initialData = new TextEncoder().encode("old-body");
    const newData = new TextEncoder().encode("new-body");

    writeSkillOutputsAtomic(
      outDir,
      "my-skill",
      [{ path: "SKILL.md", data: initialData }],
      new Uint8Array([1, 2, 3])
    );
    expect(readFileSync(join(outDir, "my-skill", "SKILL.md"), "utf8")).toBe("old-body");

    // Simulate rename failure when swapping tmpDir -> targetDir
    let calls = 0;
    expect(() =>
      writeSkillOutputsAtomic(
        outDir,
        "my-skill",
        [{ path: "SKILL.md", data: newData }],
        new Uint8Array([4, 5, 6]),
        {
          renameSync: (from, to) => {
            calls += 1;
            if (calls === 2) {
              throw new Error("simulated rename failure");
            }
            renameSync(from, to);
          },
        }
      )
    ).toThrow("simulated rename failure");

    // Original targetDir must be rolled back and intact
    expect(readFileSync(join(outDir, "my-skill", "SKILL.md"), "utf8")).toBe("old-body");
    expect(readdirSync(outDir).some((n) => n.startsWith(".tmp-") || n.startsWith(".bak-"))).toBe(
      false
    );

    // Clean overwrite leaves no temp/backup artifacts
    writeSkillOutputsAtomic(
      outDir,
      "my-skill",
      [{ path: "SKILL.md", data: newData }],
      new Uint8Array([4, 5, 6])
    );
    expect(readFileSync(join(outDir, "my-skill", "SKILL.md"), "utf8")).toBe("new-body");
    expect(readdirSync(outDir).some((n) => n.startsWith(".tmp-") || n.startsWith(".bak-"))).toBe(
      false
    );
  });

  it("rolls back targetDir and preserves prior zip if zip rename fails", () => {
    const outDir = makeTempDir("bundle-zip-rollback-");
    const initialData = new TextEncoder().encode("old-body");
    const initialZip = new Uint8Array([1, 2, 3]);
    const newData = new TextEncoder().encode("new-body");
    const newZip = new Uint8Array([4, 5, 6]);

    writeSkillOutputsAtomic(outDir, "my-skill", [{ path: "SKILL.md", data: initialData }], initialZip);
    const targetDir = join(outDir, "my-skill");
    const zipPath = join(outDir, "my-skill.zip");

    expect(() =>
      writeSkillOutputsAtomic(outDir, "my-skill", [{ path: "SKILL.md", data: newData }], newZip, {
        renameSync: (from, to) => {
          if (to === zipPath) {
            throw new Error("simulated zip rename failure");
          }
          renameSync(from, to);
        },
      })
    ).toThrow("simulated zip rename failure");

    expect(readFileSync(join(targetDir, "SKILL.md"), "utf8")).toBe("old-body");
    expect(readFileSync(zipPath).equals(Buffer.from(initialZip))).toBe(true);
    expect(readdirSync(outDir).some((n) => n.startsWith(".tmp-") || n.startsWith(".bak-"))).toBe(
      false
    );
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

  it("wraps thrown Bun.build errors as BundlerError BUILD_FAILED", async () => {
    const tmpDir = makeTempDir("bundle-syntaxerr-");
    const badEntry = join(tmpDir, "bad-entry.ts");
    writeFileSync(badEntry, "export const broken = ;\n");

    let caught: unknown;
    try {
      await buildCliBundle(badEntry);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(BundlerError);
    const be = caught as BundlerError;
    expect(be.code).toBe("BUILD_FAILED");
    expect(be.exitCode).toBe(1);
    expect(be.message).toContain(badEntry);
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

  it("exits 2 with INVALID_ARGS JSON on invalid CLI flags or missing option arguments", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const program = createBundlerProgram({
      stdout: (s) => out.push(s),
      stderr: (s) => err.push(s),
      throwOnError: true,
    });

    let caught: unknown;
    try {
      await program.parseAsync(["node", "bundle", "--unknown-flag", "--json"]);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(CommanderError);
    expect((caught as CommanderError).exitCode).toBe(2);
    expect((caught as CommanderError).code).toBe("INVALID_ARGS");
    expect(out).toEqual([]);
    const parsedErr = JSON.parse(err.join("")) as { ok: boolean; error: string; message: string };
    expect(parsedErr.ok).toBe(false);
    expect(parsedErr.error).toBe("INVALID_ARGS");
    expect(parsedErr.message).toContain("--unknown-flag");

    const err2: string[] = [];
    const prevExitCode = process.exitCode;
    try {
      process.exitCode = 0;
      const nonThrowing = createBundlerProgram({
        stdout: () => {},
        stderr: (s) => err2.push(s),
      });
      await nonThrowing.parseAsync(["node", "bundle", "--skill"]);
      expect(process.exitCode).toBe(2);
      expect(err2.join("")).toContain("Error [INVALID_ARGS]:");
    } finally {
      process.exitCode = prevExitCode ?? 0;
    }
  });

  it("exits 2 with INVALID_ARGS JSON when --skill is empty string", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const program = createBundlerProgram({
      stdout: (s) => out.push(s),
      stderr: (s) => err.push(s),
      throwOnError: true,
    });

    let caught: unknown;
    try {
      await program.parseAsync([
        "node",
        "bundle",
        "--skills-dir",
        resolve("tests/fixtures/skills"),
        "--skill",
        "",
        "--json",
      ]);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(CommanderError);
    expect((caught as CommanderError).exitCode).toBe(2);
    expect((caught as CommanderError).code).toBe("INVALID_ARGS");
    const parsed = JSON.parse(err.join("")) as { ok: boolean; error: string };
    expect(parsed.ok).toBe(false);
    expect(parsed.error).toBe("INVALID_ARGS");
  });

  it("preserves exit 0 behavior for --help and --version", async () => {
    const prevExitCode = process.exitCode;
    try {
      process.exitCode = 0;
      const helpOut: string[] = [];
      const helpErr: string[] = [];
      await createBundlerProgram({
        stdout: (s) => helpOut.push(s),
        stderr: (s) => helpErr.push(s),
        throwOnError: true,
      }).parseAsync(["node", "bundle", "--help"]);
      expect(helpErr).toEqual([]);
      expect(helpOut.join("\n")).toContain("bundle-skills");
      expect(process.exitCode).toBe(0);

      const verOut: string[] = [];
      const verErr: string[] = [];
      await createBundlerProgram({
        stdout: (s) => verOut.push(s),
        stderr: (s) => verErr.push(s),
        throwOnError: true,
      }).parseAsync(["node", "bundle", "--version"]);
      expect(verErr).toEqual([]);
      expect(verOut.join("\n")).toContain("0.1.0");
      expect(process.exitCode).toBe(0);
    } finally {
      process.exitCode = prevExitCode ?? 0;
    }
  });
});
