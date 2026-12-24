import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  defineSchema,
  enumOf,
  isJsonSchema,
  isSchema,
  port,
  schemaFromJson,
  string,
  url,
  validateEnv,
} from "../src/index.js";

describe("schema helpers", () => {
  it("defineSchema returns the same field map", () => {
    const schema = defineSchema({
      PORT: port().default(3000),
      NAME: string(),
    });
    assert.equal(isSchema(schema), true);
    assert.equal(schema.PORT.definition.kind, "port");
  });

  it("converts a JSON schema into field builders", () => {
    const jsonSchema = {
      NODE_ENV: {
        type: "enum" as const,
        values: ["development", "production"],
        default: "development",
      },
      PORT: { type: "port" as const, default: 3000 },
      DATABASE_URL: { type: "url" as const, secret: true },
      API_KEY: { type: "string" as const, min: 8, secret: true },
    };

    assert.equal(isJsonSchema(jsonSchema), true);
    const schema = schemaFromJson(jsonSchema);
    const config = validateEnv(schema, {
      env: {
        DATABASE_URL: "https://db.example.com",
        API_KEY: "abcdefgh",
      },
    });

    assert.equal(config.NODE_ENV, "development");
    assert.equal(config.PORT, 3000);
    assert.equal(config.DATABASE_URL, "https://db.example.com");
  });

  it("rejects invalid JSON schema fields", () => {
    assert.throws(() => schemaFromJson({ MODE: { type: "enum" } }), /non-empty "values"/);
    assert.throws(() => schemaFromJson({ N: { type: "boolean", min: 1 } }), /does not support "min"/);
  });

  it("rejects empty enum lists", () => {
    assert.throws(() => enumOf([] as unknown as [string, ...string[]]), /at least one value/);
  });

  it("rejects invalid builder arguments", () => {
    assert.throws(() => string().min(-1), /non-negative integer/);
    assert.throws(() => defineSchema({ URL: url() , BAD: {} as never }), /not a valid field builder/);
  });
});
