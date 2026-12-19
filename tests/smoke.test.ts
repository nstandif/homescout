import { describe, expect, it } from "bun:test";

describe("smoke", () => {
  it("runs CLI --help cleanly", async () => {
    const proc = Bun.spawn(["bun", "run", "src/cli.ts", "--help"], {
      cwd: new URL("..", import.meta.url).pathname,
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      proc.exited,
    ]);
    expect(exitCode).toBe(0);
    expect(stdout).toContain("home-scout");
    expect(stdout).toContain("scout");
    expect(stdout).toContain("inspect");
  });
});
