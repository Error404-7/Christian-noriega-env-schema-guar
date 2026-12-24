import { boolean, defineSchema, enumOf, json, number, port, string, url } from "../src/index.js";

/**
 * Example schema for a small HTTP service.
 * Copy this pattern into your own `env.schema.ts`.
 */
export const schema = defineSchema({
  NODE_ENV: enumOf(["development", "test", "production"])
    .default("development")
    .description("Runtime environment"),
  PORT: port().default(3000).description("HTTP listen port"),
  HOST: string().default("127.0.0.1").description("HTTP bind address"),
  DATABASE_URL: url()
    .protocols("postgres", "postgresql")
    .secret()
    .description("PostgreSQL connection string"),
  REDIS_URL: url().protocols("redis", "rediss").optional().description("Optional Redis URL"),
  JWT_SECRET: string().min(32).secret().description("Secret used to sign session tokens"),
  LOG_LEVEL: enumOf(["debug", "info", "warn", "error"]).default("info").description("Minimum log level"),
  REQUEST_TIMEOUT_MS: number()
    .integer()
    .min(100)
    .max(60000)
    .default(5000)
    .description("Outbound request timeout in milliseconds"),
  ENABLE_METRICS: boolean().default(false).description("Expose a /metrics endpoint"),
  CORS_ORIGINS: json<string[]>().default(["http://localhost:3000"]).description("Allowed browser origins as JSON"),
});

export default schema;
