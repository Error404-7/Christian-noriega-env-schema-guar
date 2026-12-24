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
  type InferSchema,
} from "../src/index.js";

const schema = defineSchema({
  NODE_ENV: enumOf(["development", "production"]).default("development"),
  PORT: port(),
  DEBUG: boolean().optional(),
  NAME: string().default("app"),
  RATIO: number().optional(),
  DATABASE_URL: url().secret(),
  FEATURES: json<{ search: boolean }>().optional(),
});

type Config = InferSchema<typeof schema>;

const _assertConfig: Config = {
  NODE_ENV: "development",
  PORT: 3000,
  DEBUG: undefined,
  NAME: "app",
  RATIO: undefined,
  DATABASE_URL: "https://example.com",
  FEATURES: undefined,
};

const inferred = validateEnv(schema, {
  env: {
    PORT: "3000",
    DATABASE_URL: "https://example.com",
  },
});

const _nodeEnv: "development" | "production" = inferred.NODE_ENV;
const _port: number = inferred.PORT;
const _debug: boolean | undefined = inferred.DEBUG;
const _name: string = inferred.NAME;
const _ratio: number | undefined = inferred.RATIO;
const _url: string = inferred.DATABASE_URL;
const _features: { search: boolean } | undefined = inferred.FEATURES;

void _assertConfig;
void _nodeEnv;
void _port;
void _debug;
void _name;
void _ratio;
void _url;
void _features;
