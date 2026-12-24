import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  EnvValidationError,
  boolean,
  defineSchema,
  enumOf,
  json,
  number,
  port,
  string,
  url,
  validateEnv,
} from "../src/index.js";

const schema = defineSchema({
  NODE_ENV: enumOf(["development", "production", "test"]).default("development"),
  PORT: port().default(3000),
  HOST: string().default("127.0.0.1"),
  DATABASE_URL: url().secret().description("Primary database connection string"),
  API_KEY: string().min(8).secret(),
  DEBUG: boolean().optional(),
  MAX_CONNECTIONS: number().integer().min(1).max(100).default(10),
  FEATURES: json<{ search: boolean }>().optional(),
  PUBLIC_URL: url().protocols("https").optional(),
  LOG_LEVEL: enumOf(["debug", "info", "warn", "error"]).optional(),
});

describe("validateEnv", () => {
  it("returns a typed config object for valid values", () => {
    const config = validateEnv(schema, {
      env: {
        NODE_ENV: "production",
        PORT: "8080",
        HOST: "0.0.0.0",
        DATABASE_URL: "postgres://localhost:5432/app",
        API_KEY: "supersecret",
        DEBUG: "yes",
        MAX_CONNECTIONS: "25",
        FEATURES: '{"search":true}',
        PUBLIC_URL: "https://example.com",
        LOG_LEVEL: "info",
      },
    });

    assert.equal(config.NODE_ENV, "production");
    assert.equal(config.PORT, 8080);
    assert.equal(config.HOST, "0.0.0.0");
    assert.equal(config.DATABASE_URL, "postgres://localhost:5432/app");
    assert.equal(config.API_KEY, "supersecret");
    assert.equal(config.DEBUG, true);
    assert.equal(config.MAX_CONNECTIONS, 25);
    assert.deepEqual(config.FEATURES, { search: true });
    assert.equal(config.PUBLIC_URL, "https://example.com");
    assert.equal(config.LOG_LEVEL, "info");
  });

  it("applies defaults and leaves optional fields undefined", () => {
    const config = validateEnv(schema, {
      env: {
        DATABASE_URL: "postgres://localhost:5432/app",
        API_KEY: "supersecret",
      },
    });

    assert.equal(config.NODE_ENV, "development");
    assert.equal(config.PORT, 3000);
    assert.equal(config.HOST, "127.0.0.1");
    assert.equal(config.MAX_CONNECTIONS, 10);
    assert.equal(config.DEBUG, undefined);
    assert.equal(config.FEATURES, undefined);
  });

  it("reports every missing and invalid variable together", () => {
    assert.throws(
      () =>
        validateEnv(schema, {
          env: {
            PORT: "abc",
            DATABASE_URL: "not-a-url",
            API_KEY: "short",
            DEBUG: "maybe",
            MAX_CONNECTIONS: "0",
            PUBLIC_URL: "http://example.com",
            LOG_LEVEL: "verbose",
          },
        }),
      (error: unknown) => {
        assert.ok(error instanceof EnvValidationError);
        const keys = error.issues.map((issue) => issue.key).sort();
        assert.deepEqual(keys, [
          "API_KEY",
          "DATABASE_URL",
          "DEBUG",
          "LOG_LEVEL",
          "MAX_CONNECTIONS",
          "PORT",
          "PUBLIC_URL",
        ]);
        assert.match(error.message, /Environment validation failed \(7 issues\)/);
        assert.match(error.message, /API_KEY/);
        assert.match(error.message, /\*\*\*\*\*\*\*\*/);
        assert.doesNotMatch(error.message, /short/);
        assert.doesNotMatch(error.message, /not-a-url/);
        const databaseIssue = error.issues.find((issue) => issue.key === "DATABASE_URL");
        assert.equal(databaseIssue?.received, "********");
        assert.doesNotMatch(databaseIssue?.message ?? "", /not-a-url/);
        return true;
      },
    );
  });

  it("masks secret values in error messages", () => {
    assert.throws(
      () =>
        validateEnv(schema, {
          env: {
            DATABASE_URL: "postgres://localhost:5432/app",
            API_KEY: "tiny",
          },
        }),
      (error: unknown) => {
        assert.ok(error instanceof EnvValidationError);
        const issue = error.issues.find((item) => item.key === "API_KEY");
        assert.equal(issue?.received, "********");
        assert.equal(issue?.secret, true);
        return true;
      },
    );
  });

  it("accepts common boolean spellings", () => {
    const boolSchema = defineSchema({ FLAG: boolean() });
    for (const [raw, expected] of [
      ["true", true],
      ["TRUE", true],
      ["1", true],
      ["yes", true],
      ["on", true],
      ["false", false],
      ["0", false],
      ["no", false],
      ["off", false],
    ] as const) {
      assert.equal(validateEnv(boolSchema, { env: { FLAG: raw } }).FLAG, expected);
    }
  });

  it("rejects ports outside 1-65535 and non-integers", () => {
    const portSchema = defineSchema({ PORT: port() });
    for (const raw of ["0", "65536", "3.5", "http"]) {
      assert.throws(() => validateEnv(portSchema, { env: { PORT: raw } }), EnvValidationError);
    }
  });

  it("enforces string patterns", () => {
    const patternSchema = defineSchema({
      SLUG: string().pattern(/^[a-z0-9-]+$/),
    });
    assert.equal(validateEnv(patternSchema, { env: { SLUG: "hello-world" } }).SLUG, "hello-world");
    assert.throws(() => validateEnv(patternSchema, { env: { SLUG: "Hello World" } }), EnvValidationError);
  });

  it("loads a .env file and lets runtime env override it by default", () => {
    const dir = mkdtempSync(join(tmpdir(), "env-schema-guard-"));
    const file = join(dir, ".env");
    writeFileSync(file, "PORT=1111\nHOST=from-file\nDATABASE_URL=postgres://localhost/db\nAPI_KEY=file-secret\n");

    const config = validateEnv(schema, {
      path: file,
      env: {
        PORT: "2222",
      },
    });

    assert.equal(config.PORT, 2222);
    assert.equal(config.HOST, "from-file");
    assert.equal(config.API_KEY, "file-secret");
  });

  it("lets file values override runtime env when override is true", () => {
    const dir = mkdtempSync(join(tmpdir(), "env-schema-guard-"));
    const file = join(dir, ".env");
    writeFileSync(file, "PORT=1111\nDATABASE_URL=postgres://localhost/db\nAPI_KEY=file-secret\n");

    const config = validateEnv(schema, {
      path: file,
      env: {
        PORT: "2222",
        DATABASE_URL: "postgres://localhost/db",
        API_KEY: "runtime-secret",
      },
      override: true,
    });

    assert.equal(config.PORT, 1111);
    assert.equal(config.API_KEY, "file-secret");
  });
});
