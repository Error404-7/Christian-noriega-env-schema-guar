import { EnvFieldError, applyConstraints, expectedDescription } from "./fields.js";
import { EnvValidationError, maskSecret } from "./error.js";
import { loadEnvFile, mergeEnv } from "./load.js";
import type { EnvIssue, InferSchema, Schema, ValidateEnvOptions } from "./types.js";

/**
 * Validate environment variables against a schema.
 *
 * Returns a typed config object, or throws {@link EnvValidationError} listing
 * every missing or invalid variable.
 */
export function validateEnv<S extends Schema>(schema: S, options: ValidateEnvOptions = {}): InferSchema<S> {
  const source = resolveSource(options);
  const issues: EnvIssue[] = [];
  const config: Record<string, unknown> = {};

  for (const [key, field] of Object.entries(schema)) {
    const definition = field.definition;
    const raw = source[key];
    const expected = expectedDescription(definition);

    if (raw === undefined) {
      if (definition.hasDefault) {
        config[key] = definition.defaultValue;
        continue;
      }
      if (definition.optional) {
        config[key] = undefined;
        continue;
      }
      issues.push({
        key,
        code: "missing",
        message: "Missing required variable",
        expected,
        secret: definition.secret,
        ...(definition.description !== undefined ? { description: definition.description } : {}),
      });
      continue;
    }

    try {
      const parsed = definition.parse(raw);
      applyConstraints(definition, parsed, raw);
      config[key] = parsed;
    } catch (error) {
      const rawMessage = error instanceof EnvFieldError || error instanceof Error ? error.message : "Invalid value";
      const message = definition.secret ? redactSecret(rawMessage, raw) : rawMessage;
      issues.push({
        key,
        code: raw.length === 0 ? "empty" : "invalid",
        message,
        expected,
        received: definition.secret ? maskSecret(raw) : JSON.stringify(raw),
        secret: definition.secret,
        ...(definition.description !== undefined ? { description: definition.description } : {}),
      });
    }
  }

  if (issues.length > 0) {
    throw new EnvValidationError(issues);
  }

  return config as InferSchema<S>;
}

function redactSecret(message: string, raw: string): string {
  if (raw.length === 0) {
    return message;
  }
  return message.split(raw).join(maskSecret(raw));
}

export function resolveSource(options: ValidateEnvOptions): Record<string, string | undefined> {
  const runtime = options.env ?? process.env;

  if (!options.path) {
    return runtime;
  }

  const fileValues = loadEnvFile(options.path);
  return mergeEnv(fileValues, runtime, options.override === true);
}
