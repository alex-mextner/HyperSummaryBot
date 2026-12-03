import { describe, expect, test } from "bun:test";

const credential = "synthetic/configured-credential+only";
const telegramToken = "123456789" + ":" + "synthetic_token_for_tests_only_123456";
const nestedSecret = "synthetic-nested-password";
const privateText = "synthetic private conversation body";

function emit(script: string, environment: string | null = "production"): string {
  const env = {
    ...process.env,
    NODE_ENV: environment ?? undefined,
    LOG_LEVEL: "debug",
    OPENAI_API_KEY: credential,
  };
  if (environment === null) delete env.NODE_ENV;
  const result = Bun.spawnSync({
    cmd: [
      process.execPath,
      "--no-env-file",
      "-e",
      "const { logger } = await import('./src/utils/logger.ts');\n" + script,
    ],
    cwd: new URL("../..", import.meta.url).pathname,
    env,
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(result.exitCode).toBe(0);
  return result.stdout.toString();
}

function probeScript(): string {
  return [
    "const credential = " + JSON.stringify(credential) + ";",
    "const telegramToken = " + JSON.stringify(telegramToken) + ";",
    "const nestedSecret = " + JSON.stringify(nestedSecret) + ";",
    'const inner = new Error("provider " + credential);',
    'const error = new Error("https://api.telegram.org/bot" + telegramToken + "/getUpdates", { cause: inner });',
    'logger.child({ requestId: "synthetic-request", authorization: "Bearer " + credential, nested: { password: nestedSecret } }).error({',
    ' event: "dependency.failed", err: error, durationMs: 42, tokenCount: 7,',
    ' headers: { Cookie: "synthetic-session-cookie", "X-Api-Key": nestedSecret },',
    ' url: "https://example.invalid/path?api%5Fkey=" + encodeURIComponent(credential) + "&requestId=synthetic-request",',
    " request: { body: { messages: [" + JSON.stringify(privateText) + "] } },",
    '}, "failure %s %o", "Bearer " + credential, { password: nestedSecret });',
  ].join("\n");
}

describe("production logger security boundary", () => {
  test("scrubs configured and nested secrets from bindings, arguments, URLs and exception causes", () => {
    const output = emit(probeScript());
    for (const secret of [
      credential,
      encodeURIComponent(credential),
      telegramToken,
      nestedSecret,
      "synthetic-session-cookie",
    ]) {
      expect(output.includes(secret)).toBe(false);
    }
    expect(output).toContain("[REDACTED]");
  });

  test("preserves structured failures, numeric level, correlation and timings", () => {
    const output = emit(probeScript());
    const record = JSON.parse(output.trim());
    expect(record.level).toBe(50);
    expect(record.time).toBeDefined();
    expect(record.event).toBe("dependency.failed");
    expect(record.requestId).toBe("synthetic-request");
    expect(record.durationMs).toBe(42);
    expect(record.tokenCount).toBe(7);
    expect(record.err.type).toBe("Error");
    expect(record.err.stack).toContain("Error:");
    expect(record.err.cause).toMatchObject({ type: "Error" });
    expect(record.service).toBeDefined();
    expect(record.environment).toBe("production");
  });

  test("excludes provider request bodies without losing the failure event", () => {
    const output = emit(probeScript());
    expect(output.includes(privateText)).toBe(false);
    expect(output).toContain("dependency.failed");
  });

  test("honors explicit debug level in production", () => {
    const output = emit('logger.debug({ event: "diagnostic.enabled" }, "diagnostic detail");');
    expect(output).toContain("diagnostic.enabled");
    expect(JSON.parse(output.trim()).level).toBe(20);
  });

  test("defaults to JSON when NODE_ENV is absent", () => {
    const output = emit('logger.info({ event: "service.probe" }, "ready");', null);
    const record = JSON.parse(output.trim());
    expect(record.level).toBe(30);
    expect(record.environment).toBe("production");
  });

  test("preserves ordinary nested diagnostics and circular object handling", () => {
    const output = emit(
      'const details = { count: 3 }; details.self = details; logger.info({ event: "job.completed", details }, "completed");',
    );
    const record = JSON.parse(output.trim());
    expect(record.details.count).toBe(3);
    expect(record.details.self).toBeDefined();
    expect(record.event).toBe("job.completed");
  });
  test("preserves sanitized Error details under the existing error alias", () => {
    const output = emit(
      'const error = new Error("outer " + process.env.OPENAI_API_KEY, { cause: new TypeError("connection reset") }); logger.error({ error, event: "dependency.failed", requestId: "alias-request" }, "failed");',
    );
    const record = JSON.parse(output.trim());
    expect(record.error.type).toBe("Error");
    expect(record.error.message).toBe("outer [REDACTED]");
    expect(record.error.stack).toContain("Error: outer");
    expect(record.error.cause).toMatchObject({ type: "TypeError", message: "connection reset" });
    expect(record.requestId).toBe("alias-request");
    expect(output).not.toContain(credential);
  });
});
