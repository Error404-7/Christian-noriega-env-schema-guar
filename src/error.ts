import type { EnvIssue, ParseIssue } from "./types.js";

export class EnvParseError extends Error {
  readonly issues: readonly ParseIssue[];

  constructor(issues: readonly ParseIssue[]) {
    const summary = issues
      .map((issue) => `  line ${issue.line}: ${issue.message}`)
      .join("\n");
    super(`Failed to parse .env file (${issues.length} issue${issues.length === 1 ? "" : "s"})\n${summary}`);
    this.name = "EnvParseError";
    this.issues = issues;
  }
}

export class EnvValidationError extends Error {
  readonly issues: readonly EnvIssue[];

  constructor(issues: readonly EnvIssue[]) {
    super(formatValidationError(issues));
    this.name = "EnvValidationError";
    this.issues = issues;
  }
}

export function maskSecret(value: string): string {
  if (value.length === 0) {
    return "(empty secret)";
  }
  return "********";
}

export function formatValidationError(issues: readonly EnvIssue[]): string {
  const missing = issues.filter((issue) => issue.code === "missing");
  const invalid = issues.filter((issue) => issue.code !== "missing");
  const lines: string[] = [
    `Environment validation failed (${issues.length} issue${issues.length === 1 ? "" : "s"})`,
    "",
  ];

  if (missing.length > 0) {
    lines.push(`Missing (${missing.length})`);
    for (const issue of missing) {
      lines.push(`  • ${issue.key}`);
      lines.push(`      ${issue.message}`);
      lines.push(`      Expected: ${issue.expected}`);
      if (issue.description) {
        lines.push(`      ${issue.description}`);
      }
    }
    lines.push("");
  }

  if (invalid.length > 0) {
    lines.push(`Invalid (${invalid.length})`);
    for (const issue of invalid) {
      lines.push(`  • ${issue.key}`);
      lines.push(`      ${issue.message}`);
      if (issue.received !== undefined) {
        lines.push(`      Received: ${issue.received}`);
      }
      lines.push(`      Expected: ${issue.expected}`);
      if (issue.description) {
        lines.push(`      ${issue.description}`);
      }
    }
    lines.push("");
  }

  lines.push("Fix the variables above and try again.");
  return lines.join("\n");
}
