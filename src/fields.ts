import type { FieldConstraints, FieldDefinition, FieldKind, FieldLike, JsonValue } from "./types.js";

const TRUE_VALUES = new Set(["true", "1", "yes", "on"]);
const FALSE_VALUES = new Set(["false", "0", "no", "off"]);

export class EnvFieldError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvFieldError";
  }
}

type FieldState<T> = {
  kind: FieldKind;
  optional: boolean;
  hasDefault: boolean;
  defaultValue?: T;
  description?: string;
  secret: boolean;
  constraints: FieldConstraints;
  parse: (raw: string) => T;
  formatValue: (value: T) => string;
};

export class Field<T, Optional extends boolean = false, HasDefault extends boolean = false>
  implements FieldLike<T, Optional, HasDefault>
{
  readonly definition: FieldDefinition<T>;
  declare readonly _types?: {
    value: T;
    optional: Optional;
    hasDefault: HasDefault;
  };

  constructor(state: FieldState<T>) {
    this.definition = {
      kind: state.kind,
      optional: state.optional,
      hasDefault: state.hasDefault,
      ...(state.hasDefault ? { defaultValue: state.defaultValue as T } : {}),
      ...(state.description !== undefined ? { description: state.description } : {}),
      secret: state.secret,
      constraints: state.constraints,
      parse: state.parse,
      formatValue: state.formatValue,
    };
  }

  optional(): Field<T, true, HasDefault> {
    return new Field<T, true, HasDefault>({
      ...this.toState(),
      optional: true,
    });
  }

  default(value: T): Field<T, Optional, true> {
    return new Field<T, Optional, true>({
      ...this.toState(),
      hasDefault: true,
      defaultValue: value,
    });
  }

  description(text: string): Field<T, Optional, HasDefault> {
    return new Field<T, Optional, HasDefault>({
      ...this.toState(),
      description: text,
    });
  }

  secret(): Field<T, Optional, HasDefault> {
    return new Field<T, Optional, HasDefault>({
      ...this.toState(),
      secret: true,
    });
  }

  protected toState(): FieldState<T> {
    return {
      kind: this.definition.kind,
      optional: this.definition.optional,
      hasDefault: this.definition.hasDefault,
      ...(this.definition.hasDefault ? { defaultValue: this.definition.defaultValue as T } : {}),
      ...(this.definition.description !== undefined ? { description: this.definition.description } : {}),
      secret: this.definition.secret,
      constraints: { ...this.definition.constraints },
      parse: this.definition.parse,
      formatValue: this.definition.formatValue,
    };
  }

  protected cloneWith(
    patch: Partial<FieldState<T>>,
  ): Field<T, Optional, HasDefault> {
    return new Field<T, Optional, HasDefault>({
      ...this.toState(),
      ...patch,
      constraints: {
        ...this.definition.constraints,
        ...(patch.constraints ?? {}),
      },
    });
  }
}

export class StringField<Optional extends boolean = false, HasDefault extends boolean = false> extends Field<
  string,
  Optional,
  HasDefault
> {
  min(length: number): StringField<Optional, HasDefault> {
    assertNonNegativeInteger(length, "min");
    return this.cloneString({ constraints: { min: length } });
  }

  max(length: number): StringField<Optional, HasDefault> {
    assertNonNegativeInteger(length, "max");
    return this.cloneString({ constraints: { max: length } });
  }

  pattern(regex: RegExp): StringField<Optional, HasDefault> {
    return this.cloneString({ constraints: { pattern: regex } });
  }

  override optional(): StringField<true, HasDefault> {
    return new StringField<true, HasDefault>({ ...this.toState(), optional: true });
  }

  override default(value: string): StringField<Optional, true> {
    return new StringField<Optional, true>({
      ...this.toState(),
      hasDefault: true,
      defaultValue: value,
    });
  }

  override description(text: string): StringField<Optional, HasDefault> {
    return new StringField<Optional, HasDefault>({ ...this.toState(), description: text });
  }

  override secret(): StringField<Optional, HasDefault> {
    return new StringField<Optional, HasDefault>({ ...this.toState(), secret: true });
  }

  private cloneString(patch: Partial<FieldState<string>>): StringField<Optional, HasDefault> {
    return new StringField<Optional, HasDefault>({
      ...this.toState(),
      ...patch,
      constraints: { ...this.definition.constraints, ...(patch.constraints ?? {}) },
    });
  }
}

export class NumberField<Optional extends boolean = false, HasDefault extends boolean = false> extends Field<
  number,
  Optional,
  HasDefault
> {
  min(value: number): NumberField<Optional, HasDefault> {
    return this.cloneNumber({ constraints: { min: value } });
  }

  max(value: number): NumberField<Optional, HasDefault> {
    return this.cloneNumber({ constraints: { max: value } });
  }

  integer(): NumberField<Optional, HasDefault> {
    return this.cloneNumber({ constraints: { integer: true } });
  }

  override optional(): NumberField<true, HasDefault> {
    return new NumberField<true, HasDefault>({ ...this.toState(), optional: true });
  }

  override default(value: number): NumberField<Optional, true> {
    return new NumberField<Optional, true>({
      ...this.toState(),
      hasDefault: true,
      defaultValue: value,
    });
  }

  override description(text: string): NumberField<Optional, HasDefault> {
    return new NumberField<Optional, HasDefault>({ ...this.toState(), description: text });
  }

  override secret(): NumberField<Optional, HasDefault> {
    return new NumberField<Optional, HasDefault>({ ...this.toState(), secret: true });
  }

  private cloneNumber(patch: Partial<FieldState<number>>): NumberField<Optional, HasDefault> {
    return new NumberField<Optional, HasDefault>({
      ...this.toState(),
      ...patch,
      constraints: { ...this.definition.constraints, ...(patch.constraints ?? {}) },
    });
  }
}

export class BooleanField<Optional extends boolean = false, HasDefault extends boolean = false> extends Field<
  boolean,
  Optional,
  HasDefault
> {
  override optional(): BooleanField<true, HasDefault> {
    return new BooleanField<true, HasDefault>({ ...this.toState(), optional: true });
  }

  override default(value: boolean): BooleanField<Optional, true> {
    return new BooleanField<Optional, true>({
      ...this.toState(),
      hasDefault: true,
      defaultValue: value,
    });
  }

  override description(text: string): BooleanField<Optional, HasDefault> {
    return new BooleanField<Optional, HasDefault>({ ...this.toState(), description: text });
  }

  override secret(): BooleanField<Optional, HasDefault> {
    return new BooleanField<Optional, HasDefault>({ ...this.toState(), secret: true });
  }
}

export class PortField<Optional extends boolean = false, HasDefault extends boolean = false> extends Field<
  number,
  Optional,
  HasDefault
> {
  override optional(): PortField<true, HasDefault> {
    return new PortField<true, HasDefault>({ ...this.toState(), optional: true });
  }

  override default(value: number): PortField<Optional, true> {
    return new PortField<Optional, true>({
      ...this.toState(),
      hasDefault: true,
      defaultValue: value,
    });
  }

  override description(text: string): PortField<Optional, HasDefault> {
    return new PortField<Optional, HasDefault>({ ...this.toState(), description: text });
  }

  override secret(): PortField<Optional, HasDefault> {
    return new PortField<Optional, HasDefault>({ ...this.toState(), secret: true });
  }
}

export class UrlField<Optional extends boolean = false, HasDefault extends boolean = false> extends Field<
  string,
  Optional,
  HasDefault
> {
  protocols(...protocols: string[]): UrlField<Optional, HasDefault> {
    const normalized = protocols.map((protocol) => protocol.replace(/:$/, "").toLowerCase());
    return new UrlField<Optional, HasDefault>({
      ...this.toState(),
      constraints: { ...this.definition.constraints, protocols: normalized },
    });
  }

  override optional(): UrlField<true, HasDefault> {
    return new UrlField<true, HasDefault>({ ...this.toState(), optional: true });
  }

  override default(value: string): UrlField<Optional, true> {
    return new UrlField<Optional, true>({
      ...this.toState(),
      hasDefault: true,
      defaultValue: value,
    });
  }

  override description(text: string): UrlField<Optional, HasDefault> {
    return new UrlField<Optional, HasDefault>({ ...this.toState(), description: text });
  }

  override secret(): UrlField<Optional, HasDefault> {
    return new UrlField<Optional, HasDefault>({ ...this.toState(), secret: true });
  }
}

export class EnumField<
  Values extends readonly [string, ...string[]],
  Optional extends boolean = false,
  HasDefault extends boolean = false,
> extends Field<Values[number], Optional, HasDefault> {
  override optional(): EnumField<Values, true, HasDefault> {
    return new EnumField<Values, true, HasDefault>({ ...this.toState(), optional: true });
  }

  override default(value: Values[number]): EnumField<Values, Optional, true> {
    return new EnumField<Values, Optional, true>({
      ...this.toState(),
      hasDefault: true,
      defaultValue: value,
    });
  }

  override description(text: string): EnumField<Values, Optional, HasDefault> {
    return new EnumField<Values, Optional, HasDefault>({ ...this.toState(), description: text });
  }

  override secret(): EnumField<Values, Optional, HasDefault> {
    return new EnumField<Values, Optional, HasDefault>({ ...this.toState(), secret: true });
  }
}

export class JsonField<
  T extends JsonValue = JsonValue,
  Optional extends boolean = false,
  HasDefault extends boolean = false,
> extends Field<T, Optional, HasDefault> {
  override optional(): JsonField<T, true, HasDefault> {
    return new JsonField<T, true, HasDefault>({ ...this.toState(), optional: true });
  }

  override default(value: T): JsonField<T, Optional, true> {
    return new JsonField<T, Optional, true>({
      ...this.toState(),
      hasDefault: true,
      defaultValue: value,
    });
  }

  override description(text: string): JsonField<T, Optional, HasDefault> {
    return new JsonField<T, Optional, HasDefault>({ ...this.toState(), description: text });
  }

  override secret(): JsonField<T, Optional, HasDefault> {
    return new JsonField<T, Optional, HasDefault>({ ...this.toState(), secret: true });
  }
}

export function string(): StringField {
  return new StringField({
    kind: "string",
    optional: false,
    hasDefault: false,
    secret: false,
    constraints: {},
    parse: parseString,
    formatValue: (value) => value,
  });
}

export function number(): NumberField {
  return new NumberField({
    kind: "number",
    optional: false,
    hasDefault: false,
    secret: false,
    constraints: {},
    parse: parseNumber,
    formatValue: (value) => String(value),
  });
}

export function boolean(): BooleanField {
  return new BooleanField({
    kind: "boolean",
    optional: false,
    hasDefault: false,
    secret: false,
    constraints: {},
    parse: parseBoolean,
    formatValue: (value) => (value ? "true" : "false"),
  });
}

export function port(): PortField {
  return new PortField({
    kind: "port",
    optional: false,
    hasDefault: false,
    secret: false,
    constraints: { min: 1, max: 65535, integer: true },
    parse: parsePort,
    formatValue: (value) => String(value),
  });
}

export function url(): UrlField {
  return new UrlField({
    kind: "url",
    optional: false,
    hasDefault: false,
    secret: false,
    constraints: {},
    parse: parseUrl,
    formatValue: (value) => value,
  });
}

export function enumOf<const Values extends readonly [string, ...string[]]>(
  values: Values,
): EnumField<Values> {
  if (values.length === 0) {
    throw new Error("enumOf() requires at least one value");
  }
  const allowed = [...values];
  return new EnumField<Values>({
    kind: "enum",
    optional: false,
    hasDefault: false,
    secret: false,
    constraints: { values: allowed },
    parse: (raw) => parseEnum(raw, allowed) as Values[number],
    formatValue: (value) => value,
  });
}

/** Alias for {@link enumOf}. `enum` is a reserved word, so the callable export is `enumOf`. */
export { enumOf as enumeration };

export function json<T extends JsonValue = JsonValue>(): JsonField<T> {
  return new JsonField<T>({
    kind: "json",
    optional: false,
    hasDefault: false,
    secret: false,
    constraints: {},
    parse: (raw) => parseJson(raw) as T,
    formatValue: (value) => JSON.stringify(value),
  });
}

export function expectedDescription(definition: FieldDefinition<unknown>): string {
  const parts: string[] = [];

  switch (definition.kind) {
    case "string":
      parts.push("string");
      if (definition.constraints.min !== undefined) {
        parts.push(`min length ${definition.constraints.min}`);
      }
      if (definition.constraints.max !== undefined) {
        parts.push(`max length ${definition.constraints.max}`);
      }
      if (definition.constraints.pattern) {
        parts.push(`pattern ${definition.constraints.pattern}`);
      }
      break;
    case "number":
      parts.push(definition.constraints.integer ? "integer" : "number");
      if (definition.constraints.min !== undefined) {
        parts.push(`min ${definition.constraints.min}`);
      }
      if (definition.constraints.max !== undefined) {
        parts.push(`max ${definition.constraints.max}`);
      }
      break;
    case "boolean":
      parts.push("boolean (true/false, 1/0, yes/no, on/off)");
      break;
    case "port":
      parts.push("port (integer 1-65535)");
      break;
    case "url":
      parts.push("url");
      if (definition.constraints.protocols && definition.constraints.protocols.length > 0) {
        parts.push(`protocol ${definition.constraints.protocols.join(" | ")}`);
      }
      break;
    case "enum":
      parts.push(`one of: ${(definition.constraints.values ?? []).join(" | ")}`);
      break;
    case "json":
      parts.push("JSON value");
      break;
  }

  if (definition.optional && !definition.hasDefault) {
    parts.push("optional");
  }
  if (definition.hasDefault) {
    parts.push(`default ${definition.formatValue(definition.defaultValue as never)}`);
  }

  return parts.join(", ");
}

function parseString(raw: string): string {
  return raw;
}

function parseNumber(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new EnvFieldError("Value is empty");
  }
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed)) {
    throw new EnvFieldError(`"${raw}" is not a valid number`);
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    throw new EnvFieldError(`"${raw}" is not a finite number`);
  }
  return value;
}

function parseBoolean(raw: string): boolean {
  const normalized = raw.trim().toLowerCase();
  if (TRUE_VALUES.has(normalized)) {
    return true;
  }
  if (FALSE_VALUES.has(normalized)) {
    return false;
  }
  throw new EnvFieldError(`"${raw}" is not a valid boolean`);
}

function parsePort(raw: string): number {
  const value = parseNumber(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new EnvFieldError(`"${raw}" is not a valid port (integer 1-65535)`);
  }
  return value;
}

function parseUrl(raw: string): string {
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (!parsed.protocol || parsed.protocol === ":") {
      throw new Error("missing protocol");
    }
    return trimmed;
  } catch {
    throw new EnvFieldError(`"${raw}" is not a valid URL`);
  }
}

function parseEnum(raw: string, values: readonly string[]): string {
  if (!values.includes(raw)) {
    throw new EnvFieldError(`"${raw}" is not one of: ${values.join(" | ")}`);
  }
  return raw;
}

function parseJson(raw: string): JsonValue {
  try {
    return JSON.parse(raw) as JsonValue;
  } catch {
    throw new EnvFieldError("Value is not valid JSON");
  }
}

export function applyConstraints(definition: FieldDefinition<unknown>, value: unknown, raw: string): void {
  const { constraints, kind } = definition;

  if (kind === "string" && typeof value === "string") {
    if (constraints.min !== undefined && value.length < constraints.min) {
      throw new EnvFieldError(`Must be at least ${constraints.min} character${constraints.min === 1 ? "" : "s"}`);
    }
    if (constraints.max !== undefined && value.length > constraints.max) {
      throw new EnvFieldError(`Must be at most ${constraints.max} character${constraints.max === 1 ? "" : "s"}`);
    }
    if (constraints.pattern && !constraints.pattern.test(value)) {
      throw new EnvFieldError(`Must match pattern ${constraints.pattern}`);
    }
  }

  if ((kind === "number" || kind === "port") && typeof value === "number") {
    if (constraints.integer && !Number.isInteger(value)) {
      throw new EnvFieldError("Must be an integer");
    }
    if (constraints.min !== undefined && value < constraints.min) {
      throw new EnvFieldError(`Must be >= ${constraints.min}`);
    }
    if (constraints.max !== undefined && value > constraints.max) {
      throw new EnvFieldError(`Must be <= ${constraints.max}`);
    }
  }

  if (kind === "url" && typeof value === "string" && constraints.protocols && constraints.protocols.length > 0) {
    const protocol = new URL(value).protocol.replace(/:$/, "").toLowerCase();
    if (!constraints.protocols.includes(protocol)) {
      throw new EnvFieldError(`URL protocol must be ${constraints.protocols.join(" | ")}`);
    }
  }

  void raw;
}

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer`);
  }
}
