import { EnvParseError } from "./error.js";
import type { ParseIssue } from "./types.js";

const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export interface ParseEnvResult {
  values: Record<string, string>;
}

/**
 * Parse `.env` file contents into a key/value map.
 *
 * Supports:
 * - `#` comments and blank lines
 * - `export KEY=VALUE`
 * - single-quoted values (literal, may span lines)
 * - double-quoted values with escapes (`\n`, `\r`, `\t`, `\"`, `\\`) and multiline strings
 * - unquoted values with optional inline comments
 * - escaped newlines (`\` at end of line) in unquoted and double-quoted values
 */
export function parseEnv(content: string): Record<string, string> {
  const source = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  const values: Record<string, string> = {};
  const issues: ParseIssue[] = [];
  let index = 0;
  let line = 1;

  const peek = (): string => source[index] ?? "";
  const advance = (): string => {
    const char = source[index] ?? "";
    index += 1;
    if (char === "\n") {
      line += 1;
    }
    return char;
  };

  const skipHorizontalSpace = (): void => {
    while (peek() === " " || peek() === "\t" || peek() === "\r") {
      advance();
    }
  };

  while (index < source.length) {
    skipHorizontalSpace();

    if (index >= source.length) {
      break;
    }

    if (peek() === "\n") {
      advance();
      continue;
    }

    if (peek() === "#") {
      while (index < source.length && peek() !== "\n") {
        advance();
      }
      continue;
    }

    const startLine = line;

    if (source.startsWith("export", index)) {
      const after = source[index + 6];
      if (after === " " || after === "\t") {
        index += 6;
        skipHorizontalSpace();
      }
    }

    let key = "";
    while (index < source.length) {
      const char = peek();
      if (char === "=" || char === " " || char === "\t" || char === "\n" || char === "\r") {
        break;
      }
      key += advance();
    }

    skipHorizontalSpace();

    if (peek() !== "=") {
      issues.push({
        line: startLine,
        message: key.length === 0 ? "Expected KEY=VALUE assignment" : `Expected '=' after key "${key}"`,
      });
      while (index < source.length && peek() !== "\n") {
        advance();
      }
      continue;
    }

    advance();
    skipHorizontalSpace();

    if (!KEY_PATTERN.test(key)) {
      issues.push({
        line: startLine,
        message: `Invalid key "${key}"`,
      });
    }

    try {
      const value = readValue();
      if (KEY_PATTERN.test(key)) {
        values[key] = value;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid value";
      issues.push({ line: startLine, message });
      while (index < source.length && peek() !== "\n") {
        advance();
      }
    }

    skipHorizontalSpace();
    if (peek() === "#") {
      while (index < source.length && peek() !== "\n") {
        advance();
      }
    }

    if (peek() === "\r") {
      advance();
    }
    if (peek() === "\n") {
      advance();
    } else if (index < source.length) {
      issues.push({
        line,
        message: `Unexpected trailing content after value for "${key}"`,
      });
      while (index < source.length && peek() !== "\n") {
        advance();
      }
    }
  }

  if (issues.length > 0) {
    throw new EnvParseError(issues);
  }

  return values;

  function readValue(): string {
    const char = peek();
    if (char === '"') {
      return readQuoted('"', true);
    }
    if (char === "'") {
      return readQuoted("'", false);
    }
    return readUnquoted();
  }

  function readQuoted(quote: '"' | "'", escaped: boolean): string {
    advance();
    let value = "";

    while (index < source.length) {
      const char = peek();

      if (char === quote) {
        advance();
        return value;
      }

      if (escaped && char === "\\") {
        advance();
        if (index >= source.length) {
          throw new Error(`Unterminated escape in quoted value`);
        }
        const next = peek();
        if (next === "\n") {
          advance();
          continue;
        }
        if (next === "\r" && source[index + 1] === "\n") {
          advance();
          advance();
          continue;
        }
        value += decodeEscape(advance());
        continue;
      }

      value += advance();
    }

    throw new Error(`Unterminated ${quote === '"' ? "double" : "single"}-quoted value`);
  }

  function readUnquoted(): string {
    let value = "";

    while (index < source.length) {
      const char = peek();

      if (char === "\n" || char === "\r") {
        break;
      }

      if (char === "#") {
        const prev = value[value.length - 1];
        if (value.length === 0 || prev === " " || prev === "\t") {
          break;
        }
      }

      if (char === "\\") {
        const next = source[index + 1];
        if (next === "\n") {
          advance();
          advance();
          continue;
        }
        if (next === "\r" && source[index + 2] === "\n") {
          advance();
          advance();
          advance();
          continue;
        }
      }

      value += advance();
    }

    return value.replace(/[ \t]+$/u, "");
  }
}

function decodeEscape(char: string): string {
  switch (char) {
    case "n":
      return "\n";
    case "r":
      return "\r";
    case "t":
      return "\t";
    case '"':
      return '"';
    case "'":
      return "'";
    case "\\":
      return "\\";
    case "0":
      return "\0";
    default:
      return char;
  }
}

export function parseEnvFileContents(content: string): Record<string, string> {
  return parseEnv(content);
}
