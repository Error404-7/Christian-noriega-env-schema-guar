import type { FieldLike, InferSchema, JsonSchema, Schema } from "./types.js";
import { schemaFromJson } from "./json-schema.js";

/**
 * Declare a typed environment schema.
 *
 * ```ts
 * const schema = defineSchema({
 *   PORT: port().default(3000),
 *   DATABASE_URL: url().secret(),
 * });
 * ```
 */
export function defineSchema<S extends Schema>(fields: S): S {
  for (const [key, field] of Object.entries(fields)) {
    if (!field || typeof field !== "object" || !("definition" in field)) {
      throw new Error(`Schema field "${key}" is not a valid field builder`);
    }
  }
  return fields;
}

export function isSchema(value: unknown): value is Schema {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) {
    return true;
  }
  return entries.every(([, field]) => {
    return Boolean(
      field &&
        typeof field === "object" &&
        "definition" in field &&
        (field as FieldLike<unknown, boolean, boolean>).definition &&
        typeof (field as FieldLike<unknown, boolean, boolean>).definition.parse === "function",
    );
  });
}

export function resolveSchema(value: unknown): Schema {
  if (isSchema(value)) {
    return value;
  }
  if (isJsonSchema(value)) {
    return schemaFromJson(value);
  }
  throw new Error("Value is not an env-schema-guard schema or JSON schema object");
}

export function isJsonSchema(value: unknown): value is JsonSchema {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  return Object.values(value as Record<string, unknown>).every((field) => {
    return Boolean(field && typeof field === "object" && "type" in (field as object));
  });
}

export type { InferSchema };
