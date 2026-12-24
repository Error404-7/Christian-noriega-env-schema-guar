import {
  boolean,
  enumOf,
  json,
  number,
  port,
  string,
  url,
  type BooleanField,
  type EnumField,
  type JsonField,
  type NumberField,
  type PortField,
  type StringField,
  type UrlField,
} from "./fields.js";
import type { FieldLike, JsonSchema, JsonSchemaField, JsonValue, Schema } from "./types.js";

type AnyField = FieldLike<unknown, boolean, boolean>;

export function schemaFromJson(schema: JsonSchema): Schema {
  const result: Record<string, AnyField> = {};

  for (const [key, field] of Object.entries(schema)) {
    result[key] = jsonFieldToBuilder(key, field);
  }

  return result;
}

function jsonFieldToBuilder(key: string, field: JsonSchemaField): AnyField {
  if (!field || typeof field !== "object" || typeof field.type !== "string") {
    throw new Error(`JSON schema field "${key}" must include a "type"`);
  }

  let builder: AnyField = createBaseField(key, field);

  if (field.min !== undefined) {
    builder = applyMin(key, builder, field);
  }
  if (field.max !== undefined) {
    builder = applyMax(key, builder, field);
  }
  if (field.pattern !== undefined) {
    builder = applyPattern(key, builder, field);
  }
  if (field.integer) {
    builder = applyInteger(key, builder);
  }
  if (field.protocols && field.protocols.length > 0) {
    builder = applyProtocols(key, builder, field.protocols);
  }
  if (field.description !== undefined) {
    builder = (builder as StringField).description(field.description) as AnyField;
  }
  if (field.secret) {
    builder = (builder as StringField).secret() as AnyField;
  }
  if (field.optional) {
    builder = (builder as StringField).optional() as AnyField;
  }
  if ("default" in field && field.default !== undefined) {
    builder = applyDefault(key, builder, field);
  }

  return builder;
}

function createBaseField(key: string, field: JsonSchemaField): AnyField {
  switch (field.type) {
    case "string":
      return string();
    case "number":
      return number();
    case "boolean":
      return boolean();
    case "port":
      return port();
    case "url":
      return url();
    case "json":
      return json();
    case "enum": {
      const values = field.values;
      if (!values || values.length === 0) {
        throw new Error(`JSON schema field "${key}" of type enum requires a non-empty "values" array`);
      }
      return enumOf(values as [string, ...string[]]);
    }
    default:
      throw new Error(`JSON schema field "${key}" has unknown type "${String((field as JsonSchemaField).type)}"`);
  }
}

function applyMin(key: string, builder: AnyField, field: JsonSchemaField): AnyField {
  if (field.type === "string") {
    return (builder as StringField).min(field.min as number) as AnyField;
  }
  if (field.type === "number") {
    return (builder as NumberField).min(field.min as number) as AnyField;
  }
  throw new Error(`JSON schema field "${key}" does not support "min" for type ${field.type}`);
}

function applyMax(key: string, builder: AnyField, field: JsonSchemaField): AnyField {
  if (field.type === "string") {
    return (builder as StringField).max(field.max as number) as AnyField;
  }
  if (field.type === "number") {
    return (builder as NumberField).max(field.max as number) as AnyField;
  }
  throw new Error(`JSON schema field "${key}" does not support "max" for type ${field.type}`);
}

function applyPattern(key: string, builder: AnyField, field: JsonSchemaField): AnyField {
  if (field.type !== "string") {
    throw new Error(`JSON schema field "${key}" does not support "pattern" for type ${field.type}`);
  }
  return (builder as StringField).pattern(new RegExp(field.pattern as string)) as AnyField;
}

function applyInteger(key: string, builder: AnyField): AnyField {
  if ((builder as NumberField).definition.kind !== "number") {
    throw new Error(`JSON schema field "${key}" does not support "integer" for this type`);
  }
  return (builder as NumberField).integer() as AnyField;
}

function applyProtocols(key: string, builder: AnyField, protocols: string[]): AnyField {
  if ((builder as UrlField).definition.kind !== "url") {
    throw new Error(`JSON schema field "${key}" does not support "protocols" for this type`);
  }
  return (builder as UrlField).protocols(...protocols) as AnyField;
}

function applyDefault(key: string, builder: AnyField, field: JsonSchemaField): AnyField {
  const value = coerceJsonDefault(key, field);
  switch (field.type) {
    case "string":
    case "url":
      return (builder as StringField).default(value as string) as AnyField;
    case "enum":
      return (builder as EnumField<readonly [string, ...string[]]>).default(value as string) as AnyField;
    case "number":
    case "port":
      return (builder as NumberField).default(value as number) as AnyField;
    case "boolean":
      return (builder as BooleanField).default(value as boolean) as AnyField;
    case "json":
      return (builder as JsonField<JsonValue>).default(value as JsonValue) as AnyField;
    default:
      throw new Error(`JSON schema field "${key}" has unknown type`);
  }
}

function coerceJsonDefault(key: string, field: JsonSchemaField): unknown {
  const value = field.default;
  switch (field.type) {
    case "string":
    case "url":
    case "enum":
      if (typeof value !== "string") {
        throw new Error(`JSON schema field "${key}" default must be a string`);
      }
      return value;
    case "number":
    case "port":
      if (typeof value !== "number") {
        throw new Error(`JSON schema field "${key}" default must be a number`);
      }
      return value;
    case "boolean":
      if (typeof value !== "boolean") {
        throw new Error(`JSON schema field "${key}" default must be a boolean`);
      }
      return value;
    case "json":
      return value as JsonValue;
    default:
      throw new Error(`JSON schema field "${key}" has unknown type`);
  }
}
