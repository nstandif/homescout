import { afterEach, describe, expect, it } from "bun:test";
import { chmodSync, copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("Node.js bundle compatibility", () => {
  it("runs compiled home-scout.mjs under node for --help, scout, and inspect", async () => {
    const dir = mkdtempSync(join(tmpdir(), "home-scout-node-compat-"));
    tempDirs.push(dir);

    const buildResult = await Bun.build({
      entrypoints: [resolve("src/bundle-entry.ts")],
      target: "node",
      format: "esm",
      outdir: dir,
      naming: "home-scout.mjs",
    });
    expect(buildResult.success).toBe(true);

    copyFileSync(resolve("src/providers/homeharvest.py"), join(dir, "homeharvest.py"));

    const fakePythonPath = join(dir, "fake-python.sh");
    writeFileSync(
      fakePythonPath,
      `#!/usr/bin/env bash
set -euo pipefail
cat <<'EOF'
{"records":[{"property_id":"1","property_url":"https://example.com/1","formatted_address":"100 Main St, Austin, TX 78701","status":"for_sale","list_price":500000,"estimated_value":495000,"sqft":2000,"beds":3,"full_baths":2,"half_baths":1,"year_built":2010,"lot_sqft":6000,"latitude":30.2672,"longitude":-97.7431,"text":"Pool in backyard","tags":["pool"],"neighborhoods":"Downtown","county":"Travis","zip_code":"78701"}]}
EOF
`,
      "utf8"
    );
    chmodSync(fakePythonPath, 0o755);

    const bundlePath = join(dir, "home-scout.mjs");
    const env = { ...process.env, HOME_SCOUT_PYTHON: fakePythonPath };

    const helpProc = Bun.spawn(["node", bundlePath, "--help"], { stdout: "pipe", stderr: "pipe", env });
    const [helpOut, helpErr, helpCode] = await Promise.all([
      new Response(helpProc.stdout).text(),
      new Response(helpProc.stderr).text(),
      helpProc.exited,
    ]);
    expect(helpCode).toBe(0);
    expect(helpErr).toBe("");
    expect(helpOut).toContain("scout");
    expect(helpOut).toContain("inspect");

    const scoutProc = Bun.spawn(
      ["node", bundlePath, "scout", "--location", "Austin, TX", "--json"],
      { stdout: "pipe", stderr: "pipe", env }
    );
    const [scoutOut, scoutErr, scoutCode] = await Promise.all([
      new Response(scoutProc.stdout).text(),
      new Response(scoutProc.stderr).text(),
      scoutProc.exited,
    ]);
    expect(scoutCode).toBe(0);
    expect(scoutErr).toBe("");
    const scoutJson = JSON.parse(scoutOut) as { count: number; homes: Array<{ id: string }> };
    expect(scoutJson.count).toBe(1);
    expect(scoutJson.homes[0]?.id).toBe("homeharvest:1");

    const inspectProc = Bun.spawn(
      ["node", bundlePath, "inspect", "homeharvest:1", "--json"],
      { stdout: "pipe", stderr: "pipe", env }
    );
    const [inspectOut, inspectErr, inspectCode] = await Promise.all([
      new Response(inspectProc.stdout).text(),
      new Response(inspectProc.stderr).text(),
      inspectProc.exited,
    ]);
    expect(inspectCode).toBe(0);
    expect(inspectErr).toBe("");
    const inspectJson = JSON.parse(inspectOut) as {
      id: string;
      features: { hasPool: boolean | null };
    };
    expect(inspectJson.id).toBe("homeharvest:1");
    expect(inspectJson.features.hasPool).toBe(true);
  });
});
