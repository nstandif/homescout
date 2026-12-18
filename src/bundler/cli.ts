#!/usr/bin/env bun
import { Command, CommanderError } from "commander";
import { bundleSkills } from "./build";
import { BundlerError } from "./types";

export interface BundlerCliDeps {
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
  throwOnError?: boolean;
}

/**
 * Builds the Commander CLI program for packaging and validating Agent Skills.
 */
export function createBundlerProgram(deps: BundlerCliDeps = {}): Command {
  const stdout = deps.stdout ?? ((s: string) => process.stdout.write(s + "\n"));
  const stderr = deps.stderr ?? ((s: string) => process.stderr.write(s));

  const program = new Command();
  program
    .name("bundle-skills")
    .description("Package Agent Skills with Node-compatible home-scout runtime")
    .option("--skills-dir <dir>", "Root directory containing skill folders", "skills")
    .option("--skill <name>", "Package only the named skill directory")
    .option("--out-dir <dir>", "Output directory for unpacked skills and zips", "dist/skills")
    .option("--validate-only", "Validate without writing output files", false)
    .option("--json", "Output JSON", false)
    .action(
      async (opts: {
        skillsDir: string;
        skill?: string;
        outDir: string;
        validateOnly: boolean;
        json: boolean;
      }) => {
        try {
          const skills = await bundleSkills({
            skillsDir: opts.skillsDir,
            skill: opts.skill,
            outDir: opts.outDir,
            validateOnly: opts.validateOnly,
          });
          if (opts.json) {
            stdout(JSON.stringify({ ok: true, validateOnly: opts.validateOnly, skills }, null, 2));
          } else {
            for (const s of skills) {
              const target = opts.validateOnly ? "(validated only)" : `-> ${s.zipPath}`;
              stdout(`${s.name}: ${s.fileCount} files, ${s.zipBytes} bytes ${target}`);
            }
          }
        } catch (err) {
          if (err instanceof BundlerError) {
            stderr(
              opts.json
                ? JSON.stringify({
                    ok: false,
                    error: err.code,
                    message: err.message,
                    ...(err.violations ? { violations: err.violations } : {}),
                  }) + "\n"
                : `Error [${err.code}]: ${err.message}\n`
            );
            if (deps.throwOnError) {
              throw new CommanderError(err.exitCode, err.code, err.message);
            }
            process.exitCode = err.exitCode;
            return;
          }
          const message = err instanceof Error ? err.message : String(err);
          stderr(
            opts.json
              ? JSON.stringify({ ok: false, error: "UNKNOWN_ERROR", message }) + "\n"
              : `Error: ${message}\n`
          );
          if (deps.throwOnError) {
            throw new CommanderError(1, "UNKNOWN_ERROR", message);
          }
          process.exitCode = 1;
        }
      }
    );

  return program;
}

if (import.meta.main) {
  await createBundlerProgram().parseAsync(process.argv);
}
