#!/usr/bin/env bun
import { Command, CommanderError, type ParseOptions } from "commander";
import { bundleSkills } from "./build";
import { BundlerError } from "./types";

export interface BundlerCliDeps {
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
  throwOnError?: boolean;
}

function formatErrorLine(
  code: string,
  message: string,
  useJson: boolean,
  violations?: unknown[]
): string {
  if (useJson) {
    return (
      JSON.stringify({
        ok: false,
        error: code,
        message,
        ...(violations ? { violations } : {}),
      }) + "\n"
    );
  }
  return `Error [${code}]: ${message}\n`;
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
    .version("0.2.1")
    .option("--skills-dir <dir>", "Root directory containing skill folders", "skills")
    .option("--skill <name>", "Package only the named skill directory")
    .option("--out-dir <dir>", "Output directory for unpacked skills and zips", "dist/skills")
    .option("--validate-only", "Validate without writing output files", false)
    .option("--json", "Output JSON", false)
    .exitOverride()
    .configureOutput({
      writeOut: (str) => stdout(str.endsWith("\n") ? str.slice(0, -1) : str),
      writeErr: () => {},
    })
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
            stderr(formatErrorLine(err.code, err.message, opts.json, err.violations));
            if (deps.throwOnError) {
              throw new CommanderError(err.exitCode, err.code, err.message);
            }
            process.exitCode = err.exitCode;
            return;
          }
          const message = err instanceof Error ? err.message : String(err);
          stderr(formatErrorLine("UNKNOWN_ERROR", message, opts.json));
          if (deps.throwOnError) {
            throw new CommanderError(1, "UNKNOWN_ERROR", message);
          }
          process.exitCode = 1;
        }
      }
    );

  const origParseAsync = program.parseAsync.bind(program);
  program.parseAsync = async (argv?: readonly string[], parseOptions?: ParseOptions) => {
    try {
      return await origParseAsync(argv, parseOptions);
    } catch (err) {
      if (err instanceof CommanderError) {
        if (err.code === "commander.helpDisplayed" || err.code === "commander.version") {
          return program;
        }
        if (err.code.startsWith("commander.")) {
          const rawArgs = argv ?? process.argv;
          const useJson = rawArgs.includes("--json");
          const message = err.message.replace(/^error:\s*/i, "");
          stderr(formatErrorLine("INVALID_ARGS", message, useJson));
          if (deps.throwOnError) {
            throw new CommanderError(2, "INVALID_ARGS", message);
          }
          process.exitCode = 2;
          return program;
        }
      }
      throw err;
    }
  };

  return program;
}

if (import.meta.main) {
  await createBundlerProgram().parseAsync(process.argv);
}
