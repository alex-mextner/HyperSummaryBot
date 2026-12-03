// Structured logger — creates module-specific child loggers via createLogger()
import { hostname } from "node:os";
import pino from "pino";
import { createLogSanitizer } from "./log-sanitizer.ts";

const service = "hyper-summary-bot";
const environment = process.env.NODE_ENV ?? "production";
const sanitizer = createLogSanitizer((line) => JSON.parse(line), service);

function getLogLevel(): string {
  if (process.env["LOG_LEVEL"]) return process.env["LOG_LEVEL"];
  if (environment === "test") return "silent";
  return environment === "production" ? "info" : "debug";
}

export const logger = pino({
  level: getLogLevel(),
  base: {
    service,
    environment,
    pid: process.pid,
    hostname: hostname(),
    ...(process.env["BUILD_SHA"] && { version: process.env["BUILD_SHA"] }),
  },
  serializers: { err: pino.stdSerializers.errWithCause, error: pino.stdSerializers.errWithCause },
  hooks: { streamWrite: sanitizer.line },
});

export function createLogger(module: string): pino.Logger {
  return logger.child({ module });
}
