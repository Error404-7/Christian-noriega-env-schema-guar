export type FieldKind =
  | "string"
  | "number"
  | "boolean"
  | "port"
  | "url"
  | "enum"
  | "json";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface FieldConstraints {
  min?: number;
  max?: number;
  pattern?: RegExp;
  integer?: boolean;
  protocols?: readonly string[];
  values?: readonly string[];
}

export interface FieldDefinition<T = unknown> {
  readonly kind: FieldKind;
  readonly optional: boolean;
  readonly hasDefault: boolean;
  readonly defaultValue?: T;
  readonly description?: string;
  readonly secret: boolean;
  readonly constraints: FieldConstraints;
  parse(raw: string): T;
  formatValue(value: T): string;
}

export interface ParseIssue {
  line: number;
  message: string;
}

export interface EnvIssue {
  key: string;
  code: "missing" | "invalid" | "empty";
  message: string;
  expected: string;
  received?: string;
  secret: boolean;
  description?: string;
}

export interface ValidateEnvOptions {
  /**
   * Values to validate. Defaults to `process.env`.
   * When `path` is also set, these values override the file unless `override` is false
   * and a key is already present here.
   */
  env?: Record<string, string | undefined>;
  /**
   * Path to a `.env` file. File values are loaded first; `env` (or `process.env`)
   * then overrides them unless `override` is `true`, in which case file values win.
   */
  path?: string;
  /**
   * When loading a file together with `env`/`process.env`:
   * - `false` (default): runtime env wins over file values (12-factor).
   * - `true`: file values override runtime env.
   */
  override?: boolean;
}

export type InferField<F> = F extends FieldLike<infer T, infer Optional, infer HasDefault>
  ? [HasDefault] extends [true]
    ? T
    : [Optional] extends [true]
      ? T | undefined
      : T
  : never;

export type InferSchema<S extends Record<string, FieldLike<unknown, boolean, boolean>>> = {
  [K in keyof S]: InferField<S[K]>;
};

export interface FieldLike<T, Optional extends boolean, HasDefault extends boolean> {
  readonly definition: FieldDefinition<T>;
  readonly _types?: {
    value: T;
    optional: Optional;
    hasDefault: HasDefault;
  };
}

export type Schema = Record<string, FieldLike<unknown, boolean, boolean>>;

export type JsonSchemaField = {
  type: FieldKind;
  optional?: boolean;
  default?: unknown;
  min?: number;
  max?: number;
  pattern?: string;
  description?: string;
  secret?: boolean;
  integer?: boolean;
  protocols?: string[];
  values?: string[];
};

export type JsonSchema = Record<string, JsonSchemaField>;
