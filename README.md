# env-schema-guard

Zero-dependency TypeScript library and CLI for validating `.env` files and `process.env` against typed schemas at build time and runtime.

Define a schema once, infer the config type from it, and fail with a single error that lists every missing or invalid variable. Secret fields are masked in diagnostics.

## Features

- Typed schema builders: `string`, `number`, `boolean`, `port`, `url`, `enumOf`, `json`
- Field options: `optional`, `default`, `min` / `max`, `pattern`, `description`, `secret`
- Full TypeScript inference from `defineSchema` through `validateEnv`
- Built-in `.env` parser for comments, single/double quotes, escaped newlines, multiline values, and `export KEY=VALUE`
- `validateEnv` returns a typed config object or throws `EnvValidationError` with every issue
- `generateEnvExample` writes a commented `.env.example` from the same schema
- CLI commands `check` and `example` with human-readable diagnostics and distinct exit codes
- JSON schema files for CLI use without a compile step
- Runtime uses Node.js built-ins only

## Installation

```bash
npm install env-schema-guard
```

Node.js 18 or newer is required. The published package has no runtime dependencies. TypeScript and `@types/node` are development dependencies only.

This repository is the source for the library. Until a package is published to npm, install from a local checkout:

```bash
npm install
npm run build
```

## Library usage

```ts
import {
  boolean,
  defineSchema,
  enumOf,
  json,
  number,
  port,
  string,
  url,
  validateEnv,
} from "env-schema-guard";

const schema = defineSchema({
  NODE_ENV: enumOf(["development", "test", "production"]).default("development"),
  PORT: port().default(3000),
  DATABASE_URL: url().protocols("postgres", "postgresql").secret(),
  JWT_SECRET: string().min(32).secret(),
  LOG_LEVEL: enumOf(["debug", "info", "warn", "error"]).default("info"),
  ENABLE_METRICS: boolean().default(false),
  REQUEST_TIMEOUT_MS: number().integer().min(100).max(60_000).default(5000),
  CORS_ORIGINS: json<string[]>().default(["http://localhost:3000"]),
  REDIS_URL: url().optional(),
});

const config = validateEnv(schema, { path: ".env" });

config.PORT; // number
config.NODE_ENV; // "development" | "test" | "production"
config.REDIS_URL; // string | undefined
```

`validateEnv(schema)` reads `process.env` by default. Pass `{ path: ".env" }` to load a file first; existing `process.env` values override the file unless you set `{ override: true }`.

### Validation errors

Invalid or missing variables are collected and thrown together:

```ts
import { EnvValidationError, validateEnv } from "env-schema-guard";
import { schema } from "./env.schema.js";

try {
  validateEnv(schema, { path: ".env" });
} catch (error) {
  if (error instanceof EnvValidationError) {
    console.error(error.message);
    console.error(error.issues);
  }
  throw error;
}
```

Example output (secret values are masked):

```
Environment validation failed (3 issues)

Missing (1)
  • DATABASE_URL
      Missing required variable
      Expected: url, protocol postgres | postgresql
      PostgreSQL connection string

Invalid (2)
  • PORT
      "abc" is not a valid number
      Received: "abc"
      Expected: port (integer 1-65535), default 3000
      HTTP listen port
  • JWT_SECRET
      Must be at least 32 characters
      Received: ********
      Expected: string, min length 32
      Secret used to sign session tokens

Fix the variables above and try again.
```

### Generate a `.env.example`

```ts
import { writeFileSync } from "node:fs";
import { generateEnvExample } from "env-schema-guard";
import { schema } from "./env.schema.js";

writeFileSync(".env.example", generateEnvExample(schema));
```

Optional keys are commented out. Secret values are left blank.

## CLI usage

After installing the package, the `env-schema-guard` binary is available. From a local checkout, run `node dist/cli.js`.

```bash
# Validate .env against a schema module or JSON schema
npx env-schema-guard check --schema ./env.schema.json --env .env

# Validate process.env
npx env-schema-guard check --schema ./env.schema.json --process

# Merge a .env file with process.env (process.env wins)
npx env-schema-guard check --schema ./env.schema.json --env .env --process

# Print a generated .env.example
npx env-schema-guard example --schema ./env.schema.json

# Write the example file
npx env-schema-guard example --schema ./examples/schema.json --out .env.example
```

Schema modules must export the schema as `default`, `schema`, or `envSchema`. Use `.mjs`, or `.js` in a package with `"type": "module"`. `.ts` schemas work on Node versions that can import TypeScript. JSON schemas work on every supported Node version.

JSON schemas are objects keyed by variable name:

```json
{
  "PORT": { "type": "port", "default": 3000, "description": "HTTP listen port" },
  "DATABASE_URL": { "type": "url", "secret": true },
  "NODE_ENV": {
    "type": "enum",
    "values": ["development", "production"],
    "default": "development"
  }
}
```

Exit codes:

| Code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | Validation or `.env` parse failure |
| 2 | Usage or configuration error |

## API

| Export | Description |
| --- | --- |
| `defineSchema(fields)` | Create a schema from field builders. |
| `string()` | String field. Supports `min`, `max`, and `pattern`. |
| `number()` | Finite number. Supports `min`, `max`, and `integer()`. |
| `boolean()` | Boolean. Accepts `true/false`, `1/0`, `yes/no`, `on/off`. |
| `port()` | Integer TCP port from 1 to 65535. |
| `url()` | Absolute URL. Optional `protocols(...)` restriction. |
| `enumOf(values)` | One of the given string literals. `enumeration` is an alias. |
| `json<T>()` | `JSON.parse` of the raw value. |
| `.optional()` | Field may be absent; inferred type includes `undefined`. |
| `.default(value)` | Used when the variable is absent; inferred type stays required. |
| `.description(text)` | Shown in errors and `.env.example` comments. |
| `.secret()` | Mask the value as `********` in errors and CLI output. |
| `validateEnv(schema, options?)` | Validate and return a typed config object. |
| `generateEnvExample(schema)` | Return a commented `.env.example` string. |
| `parseEnv(content)` | Parse `.env` text into a string map. |
| `loadEnvFile(path)` | Read and parse a `.env` file. |
| `schemaFromJson(schema)` | Build a runtime schema from a JSON schema object. |
| `EnvValidationError` | Thrown when one or more variables fail validation. Includes `issues`. |
| `EnvParseError` | Thrown when a `.env` file cannot be parsed. Includes `issues`. |

### `validateEnv` options

| Option | Default | Description |
| --- | --- | --- |
| `env` | `process.env` | Values to validate. |
| `path` | — | `.env` file to load before validation. |
| `override` | `false` | When `true`, file values override `env` / `process.env`. |

## `.env` parser

The parser accepts:

- `#` comments and blank lines
- `export KEY=VALUE`
- Unquoted values, including inline comments after whitespace
- Single-quoted values (literal; may span lines)
- Double-quoted values with `\n`, `\r`, `\t`, `\"`, and `\\`
- Multiline quoted values
- Escaped newlines (`\` at end of line)

Invalid lines, invalid keys, and unterminated quotes throw `EnvParseError`.

## Examples

The [`examples/`](examples/) directory contains:

- [`examples/schema.ts`](examples/schema.ts) — typed schema for a small HTTP service
- [`examples/schema.json`](examples/schema.json) — the same schema as JSON for the CLI
- [`examples/.env.example`](examples/.env.example) — generated-style example file
- [`examples/validate.ts`](examples/validate.ts) — load `.env` and read typed config

```bash
npm run build
node dist/cli.js check --schema examples/schema.json --env examples/.env.example
```

The sample `.env.example` leaves secrets empty, so that check fails until you copy it to `.env` and fill in `DATABASE_URL` and `JWT_SECRET`. That is intentional.

## Development

```bash
npm install
npm run typecheck
npm run build
npm test
```

Tests use Node's built-in `node:test` runner and `node:assert/strict`.

## License

MIT © 2026 Christian Noriega
