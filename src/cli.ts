#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { generateEnvExample } from "./example.js";
import { EnvParseError, EnvValidationError } from "./error.js";
import { loadEnvFile } from "./load.js";
import { isJsonSchema, isSchema, resolveSchema } from "./schema.js";
import { validateEnv } from "./validate.js";
import type { Schema } from "./types.js";

const VERSION = "0.1.0";

interface CliArgs {
  command?: string;
  schema?: string;
  envPath?: string;
  out?: string;
  processEnv: boolean;
  help: boolean;
  version: boolean;
}

async function main(argv: string[]): Promise<number> {
  let args: CliArgs;
  try {
    args = parseArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n\n${helpText()}`);
    return 2;
  }

  if (args.version) {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }

  if (args.help || !args.command) {
    process.stdout.write(helpText());
    return args.help || !args.command ? 0 : 2;
  }

  try {
    if (args.command === "check") {
      return await runCheck(args);
    }
    if (args.command === "example") {
      return await runExample(args);
    }
    process.stderr.write(`Unknown command "${args.command}".\n\n${helpText()}`);
    return 2;
  } catch (error) {
    if (error instanceof EnvValidationError) {
      process.stderr.write(`${error.message}\n`);
      return 1;
    }
    if (error instanceof EnvParseError) {
      process.stderr.write(`${error.message}\n`);
      return 1;
    }
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    return 2;
  }
}

async function runCheck(args: CliArgs): Promise<number> {
  const schemaPath = args.schema ?? findDefaultSchema();
  if (!schemaPath) {
    throw new Error("No schema found. Pass --schema <file> or add env.schema.json / env.schema.js.");
  }

  const schema = await loadSchema(schemaPath);
  const envPath = args.envPath ?? (!args.processEnv && existsSync(".env") ? ".env" : undefined);

  if (!args.processEnv && !envPath) {
    throw new Error("No .env file found. Pass --env <file> or --process to validate process.env.");
  }

  const config = args.processEnv
    ? validateEnv(schema, {
        ...(envPath ? { path: resolve(envPath) } : {}),
        env: process.env,
        override: false,
      })
    : validateEnv(schema, {
        env: loadEnvFile(resolve(envPath as string)),
      });

  const keys = Object.keys(schema);
  process.stdout.write(`Validated ${keys.length} variable${keys.length === 1 ? "" : "s"} against ${schemaPath}\n`);
  for (const key of keys) {
    const field = schema[key];
    const value = config[key];
    const rendered =
      value === undefined
        ? "(unset)"
        : field?.definition.secret
          ? "********"
          : formatCliValue(value);
    process.stdout.write(`  ✓ ${key}=${rendered}\n`);
  }
  return 0;
}

async function runExample(args: CliArgs): Promise<number> {
  const schemaPath = args.schema ?? findDefaultSchema();
  if (!schemaPath) {
    throw new Error("No schema found. Pass --schema <file> or add env.schema.json / env.schema.js.");
  }

  const schema = await loadSchema(schemaPath);
  const output = generateEnvExample(schema);

  if (args.out) {
    writeFileSync(args.out, output, "utf8");
    process.stdout.write(`Wrote ${args.out}\n`);
  } else {
    process.stdout.write(output);
  }
  return 0;
}

async function loadSchema(schemaPath: string): Promise<Schema> {
  const absolute = resolve(schemaPath);
  if (!existsSync(absolute)) {
    throw new Error(`Schema file not found: ${schemaPath}`);
  }

  if (absolute.endsWith(".json")) {
    const parsed: unknown = JSON.parse(readFileSync(absolute, "utf8"));
    if (!isJsonSchema(parsed) && !isSchema(parsed)) {
      throw new Error(`JSON schema file ${schemaPath} must be an object of field definitions`);
    }
    return resolveSchema(parsed);
  }

  let loaded: Record<string, unknown>;
  try {
    loaded = (await import(pathToFileURL(absolute).href)) as Record<string, unknown>;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Failed to load schema module ${schemaPath}: ${message}. Use a JSON schema, an .mjs file, or a .js file in a package with "type": "module".`,
    );
  }

  const candidate = loaded.default ?? loaded.schema ?? loaded.envSchema;
  if (candidate === undefined) {
    throw new Error(
      `Schema module ${schemaPath} must export a schema as default, "schema", or "envSchema"`,
    );
  }
  return resolveSchema(candidate);
}

function findDefaultSchema(): string | undefined {
  const candidates = [
    "env.schema.ts",
    "env.schema.js",
    "env.schema.mjs",
    "env.schema.json",
    "schema/env.ts",
    "schema/env.js",
    "schema/env.json",
  ];
  return candidates.find((candidate) => existsSync(candidate));
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    processEnv: false,
    help: false,
    version: false,
  };

  const tokens = [...argv];
  while (tokens.length > 0) {
    const token = tokens.shift();
    if (token === undefined) {
      break;
    }

    if (token === "-h" || token === "--help") {
      args.help = true;
      continue;
    }
    if (token === "-v" || token === "--version") {
      args.version = true;
      continue;
    }
    if (token === "--schema" || token === "-s") {
      args.schema = requireValue(tokens, token);
      continue;
    }
    if (token === "--env" || token === "-e") {
      args.envPath = requireValue(tokens, token);
      continue;
    }
    if (token === "--out" || token === "-o") {
      args.out = requireValue(tokens, token);
      continue;
    }
    if (token === "--process" || token === "-p") {
      args.processEnv = true;
      continue;
    }
    if (token.startsWith("-")) {
      throw new Error(`Unknown option "${token}"`);
    }
    if (!args.command) {
      args.command = token;
      continue;
    }
    throw new Error(`Unexpected argument "${token}"`);
  }

  return args;
}

function requireValue(tokens: string[], flag: string): string {
  const value = tokens.shift();
  if (!value || value.startsWith("-")) {
    throw new Error(`Option ${flag} requires a value`);
  }
  return value;
}

function formatCliValue(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

function helpText(): string {
  return `env-schema-guard ${VERSION}

Validate .env files and process.env against a typed schema.

Usage:
  env-schema-guard check [--schema <file>] [--env <file>] [--process]
  env-schema-guard example [--schema <file>] [--out <file>]
  env-schema-guard --help
  env-schema-guard --version

Commands:
  check      Validate a .env file or process.env against a schema
  example    Print or write a .env.example generated from a schema

Options:
  -s, --schema <file>  Schema module (.js, .mjs, .ts) or JSON schema
  -e, --env <file>     Path to a .env file (check). Defaults to .env if present
  -p, --process        Validate process.env. Combine with --env to merge file + process.env
  -o, --out <file>     Write example output to a file instead of stdout
  -h, --help           Show this help
  -v, --version        Show version

Schema modules must export the schema as default, "schema", or "envSchema".
JSON schemas are objects mapping variable names to field definitions.

Exit codes:
  0  success
  1  validation or parse failure
  2  usage or configuration error
`;
}

const exitCode = await main(process.argv.slice(2));
process.exitCode = exitCode;

export { main, parseArgs, loadSchema };
