import { describe, expect, it } from "bun:test";

describe("smoke", () => {
  it("runs python homeharvest helper --help", async () => {
    const proc = Bun.spawn(["python3", "src/providers/homeharvest.py", "--help"], {
      cwd: new URL("..", import.meta.url).pathname,
      stdout: "pipe",
      stderr: "pipe",
    });
    const exitCode = await proc.exited;
    expect(exitCode).toBe(0);
  });
});
