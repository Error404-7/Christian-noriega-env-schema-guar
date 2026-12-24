import { validateEnv } from "../src/index.js";
import { schema } from "./schema.js";

const config = validateEnv(schema, { path: ".env" });

console.log(`Listening on ${config.HOST}:${config.PORT} (${config.NODE_ENV})`);
