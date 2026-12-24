import { readFileSync } from "node:fs";
import { parseEnv } from "./parse.js";

export function loadEnvFile(path: string): Record<string, string> {
  const content = readFileSync(path, "utf8");
  return parseEnv(content);
}

export function mergeEnv(
  fileValues: Record<string, string>,
  runtimeValues: Record<string, string | undefined>,
  override: boolean,
): Record<string, string | undefined> {
  if (override) {
    return { ...runtimeValues, ...fileValues };
  }

  const merged: Record<string, string | undefined> = { ...fileValues };
  for (const [key, value] of Object.entries(runtimeValues)) {
    if (value !== undefined) {
      merged[key] = value;
    }
  }
  return merged;
}
