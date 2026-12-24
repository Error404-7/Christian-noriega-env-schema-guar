import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it } from "node:test";

const root = process.cwd();
const cliPath = join(root, "dist", "cli.js");

function runCli(args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    encoding: "utf8",
    cwd: options.cwd ?? root,
    env: { ...process.env, ...options.env },
  });
}

describe("CLI", () => {
  it("prints help and version", () => {
    const help = runCli(["--help"]);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Validate \.env files/);

    const version = runCli(["--version"]);
    assert.equal(version.status, 0);
    assert.equal(version.stdout.trim(), "0.1.0");
  });

  it("checks a valid .env file against a JSON schema", () => {
    const dir = mkdtempSync(join(tmpdir(), "env-schema-guard-cli-"));
    const schemaPath = join(dir, "env.schema.json");
    const envPath = join(dir, ".env");
    writeFileSync(
      schemaPath,
      JSON.stringify({
        PORT: { type: "port", default: 3000 },
        DATABASE_URL: { type: "url", secret: true },
        API_KEY: { type: "string", min: 8, secret: true },
      }),
    );
    writeFileSync(envPath, "PORT=4000\nDATABASE_URL=postgres://localhost/app\nAPI_KEY=supersecret\n");

    const result = runCli(["check", "--schema", schemaPath, "--env", envPath]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Validated 3 variables/);
    assert.match(result.stdout, /PORT=4000/);
    assert.match(result.stdout, /DATABASE_URL=\*\*\*\*\*\*\*\*/);
    assert.doesNotMatch(result.stdout, /supersecret/);
  });

  it("exits 1 and prints every issue for an invalid .env file", () => {
    const dir = mkdtempSync(join(tmpdir(), "env-schema-guard-cli-"));
    const schemaPath = join(dir, "env.schema.json");
    const envPath = join(dir, ".env");
    writeFileSync(
      schemaPath,
      JSON.stringify({
        PORT: { type: "port" },
        DATABASE_URL: { type: "url", secret: true },
        API_KEY: { type: "string", min: 8, secret: true },
      }),
    );
    writeFileSync(envPath, "PORT=abc\nAPI_KEY=short\n");

    const result = runCli(["check", "--schema", schemaPath, "--env", envPath]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Environment validation failed \(3 issues\)/);
    assert.match(result.stderr, /DATABASE_URL/);
    assert.match(result.stderr, /PORT/);
    assert.match(result.stderr, /API_KEY/);
    assert.match(result.stderr, /\*\*\*\*\*\*\*\*/);
    assert.doesNotMatch(result.stderr, /short/);
  });

  it("validates process.env when --process is set", () => {
    const dir = mkdtempSync(join(tmpdir(), "env-schema-guard-cli-"));
    const schemaPath = join(dir, "env.schema.json");
    writeFileSync(
      schemaPath,
      JSON.stringify({
        ESG_TEST_PORT: { type: "port" },
        ESG_TEST_NAME: { type: "string" },
      }),
    );

    const result = runCli(["check", "--schema", schemaPath, "--process"], {
      env: {
        ESG_TEST_PORT: "5050",
        ESG_TEST_NAME: "cli-process",
      },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /ESG_TEST_PORT=5050/);
    assert.match(result.stdout, /ESG_TEST_NAME=cli-process/);
  });

  it("loads a JavaScript schema module", () => {
    const dir = mkdtempSync(join(tmpdir(), "env-schema-guard-cli-"));
    const schemaPath = join(dir, "schema.mjs");
    const envPath = join(dir, ".env");
    writeFileSync(
      schemaPath,
      `import { defineSchema, port, string } from ${JSON.stringify(pathToFileURL(join(root, "dist", "index.js")).href)};
export default defineSchema({
  PORT: port().default(3000),
  NAME: string(),
});
`,
    );
    writeFileSync(envPath, "NAME=from-module\n");

    const result = runCli(["check", "--schema", schemaPath, "--env", envPath]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /NAME=from-module/);
    assert.match(result.stdout, /PORT=3000/);
  });

  it("loads a .js schema module from an ESM package", () => {
    const dir = mkdtempSync(join(tmpdir(), "env-schema-guard-cli-"));
    const schemaPath = join(dir, "schema.js");
    const envPath = join(dir, ".env");
    writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
    writeFileSync(
      schemaPath,
      `import { defineSchema, port, string } from ${JSON.stringify(pathToFileURL(join(root, "dist", "index.js")).href)};
export const schema = defineSchema({
  PORT: port().default(3000),
  NAME: string(),
});
`,
    );
    writeFileSync(envPath, "NAME=from-js\n");

    const result = runCli(["check", "--schema", schemaPath, "--env", envPath]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /NAME=from-js/);
  });

  it("generates a .env.example file", () => {
    const dir = mkdtempSync(join(tmpdir(), "env-schema-guard-cli-"));
    const schemaPath = join(dir, "env.schema.json");
    const outPath = join(dir, ".env.example");
    writeFileSync(
      schemaPath,
      JSON.stringify({
        PORT: { type: "port", default: 3000, description: "HTTP port" },
        API_KEY: { type: "string", secret: true, description: "API key" },
      }),
    );

    const result = runCli(["example", "--schema", schemaPath, "--out", outPath]);
    assert.equal(result.status, 0, result.stderr);
    const output = readFileSync(outPath, "utf8");
    assert.match(output, /# HTTP port/);
    assert.match(output, /PORT=3000/);
    assert.match(output, /API_KEY=/);
    assert.match(output, /secret/);
  });

  it("exits 2 for unknown commands and missing options", () => {
    const unknown = runCli(["nope"]);
    assert.equal(unknown.status, 2);

    const missing = runCli(["check", "--schema"]);
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /requires a value/);
  });

  it("exits 1 for malformed .env files", () => {
    const dir = mkdtempSync(join(tmpdir(), "env-schema-guard-cli-"));
    const schemaPath = join(dir, "env.schema.json");
    const envPath = join(dir, ".env");
    writeFileSync(schemaPath, JSON.stringify({ PORT: { type: "port" } }));
    writeFileSync(envPath, 'PORT="unterminated\n');

    const result = runCli(["check", "--schema", schemaPath, "--env", envPath]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Failed to parse \.env file/);
  });
});
