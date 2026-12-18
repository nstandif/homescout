import { describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BundleEntry } from "../src/bundler/types";
import { crc32, createDeterministicZip } from "../src/bundler/zip";

const enc = new TextEncoder();

describe("createDeterministicZip", () => {
  it("computes standard CRC-32 for '123456789'", () => {
    expect(crc32(enc.encode("123456789"))).toBe(0xcbf43926);
  });

  it("produces byte-identical output regardless of input ordering", () => {
    const a: BundleEntry[] = [
      { path: "scripts/home-scout.mjs", data: enc.encode("console.log('hi');\n") },
      { path: "SKILL.md", data: enc.encode("---\nname: demo\ndescription: Demo.\n---\n") },
      { path: "references/notes.md", data: enc.encode("hello notes\n") },
    ];
    const b: BundleEntry[] = [a[2]!, a[0]!, a[1]!];

    const zip1 = createDeterministicZip(a);
    const zip2 = createDeterministicZip(b);
    expect(Buffer.from(zip1).equals(Buffer.from(zip2))).toBe(true);
  });

  it("passes Python zipfile integrity, timestamp, mode, and order checks", async () => {
    const entries: BundleEntry[] = [
      { path: "scripts/home-scout.mjs", data: enc.encode("export const x = 1;\n") },
      { path: "scripts/homeharvest.py", data: enc.encode("print('ok')\n") },
      { path: "SKILL.md", data: enc.encode("---\nname: demo\ndescription: Demo.\n---\n") },
    ];
    const zipBytes = createDeterministicZip(entries);
    const dir = mkdtempSync(join(tmpdir(), "bundler-zip-test-"));
    try {
      const zipPath = join(dir, "bundle.zip");
      writeFileSync(zipPath, zipBytes);

      const py = `
import json, stat, zipfile
with zipfile.ZipFile(${JSON.stringify(zipPath)}, "r") as zf:
    assert zf.testzip() is None
    infos = zf.infolist()
    out = [
        {
            "name": i.filename,
            "date": list(i.date_time),
            "mode": oct(stat.S_IMODE(i.external_attr >> 16)),
            "text": zf.read(i.filename).decode("utf-8"),
        }
        for i in infos
    ]
    print(json.dumps(out))
`;
      const proc = Bun.spawn(["python3", "-c", py], { stdout: "pipe", stderr: "pipe" });
      const [out, err, code] = await Promise.all([
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
        proc.exited,
      ]);
      expect(code).toBe(0);
      expect(err).toBe("");
      const parsed = JSON.parse(out) as Array<{
        name: string;
        date: number[];
        mode: string;
        text: string;
      }>;
      expect(parsed.map((p) => p.name)).toEqual([
        "SKILL.md",
        "scripts/home-scout.mjs",
        "scripts/homeharvest.py",
      ]);
      expect(parsed[0]?.mode).toBe("0o644");
      expect(parsed[1]?.mode).toBe("0o755");
      expect(parsed[2]?.mode).toBe("0o755");
      for (const item of parsed) {
        expect(item.date).toEqual([1980, 1, 1, 0, 0, 0]);
      }
      expect(parsed[1]?.text).toBe("export const x = 1;\n");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
