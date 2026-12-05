import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { loadConfig, parseChatIdList, parseOwnerUserId, requireEnv } from "../../src/config/env";

describe("requireEnv", () => {
  test("returns value when set", () => {
    process.env.TEST_VAR_REQ = "hello";
    expect(requireEnv("TEST_VAR_REQ")).toBe("hello");
  });

  test("throws when missing", () => {
    delete process.env.MISSING_VAR_XYZ;
    expect(() => requireEnv("MISSING_VAR_XYZ")).toThrow(
      "MISSING_VAR_XYZ environment variable is required",
    );
  });
});

describe("loadConfig", () => {
  const snapshot: Record<string, string | undefined> = {};

  const keys = [
    "BOT_TOKEN",
    "BOT_USERNAME",
    "NODE_ENV",
    "DATABASE_PATH",
    "CLAUDE_API_TOKEN",
    "CLAUDE_API_TOKEN2",
    "CLAUDE_API_TOKEN3",
    "CLAUDE_BASE_URL",
    "CLAUDE_MODEL",
    "CLAUDE_FAST_MODEL",
    "ZAI_API_KEY",
    "ZAI_BASE_URL",
    "ZAI_MODEL",
    "ZAI_FAST_MODEL",
    "HF_TOKEN",
    "HF_BASE_URL",
    "HF_MODEL",
    "HF_FAST_MODEL",
    "GROQ_API_KEY",
    "GROQ_MODEL",
    "GROQ_FAST_MODEL",
    "MTPROTO_API_ID",
    "MTPROTO_API_HASH",
    "NOTION_TOKEN",
    "BOT_ADMIN_ID",
    "ALLOWED_CHAT_IDS",
    "AI_DEBUG_LOGS",
  ];

  beforeEach(() => {
    for (const k of keys) {
      snapshot[k] = process.env[k];
    }
    // Ensure required vars are present
    process.env.BOT_TOKEN = "bot-token";
    process.env.BOT_USERNAME = "testbot";
    process.env.NODE_ENV = "development";
    for (const k of keys.filter((key) => key.startsWith("CLAUDE_"))) delete process.env[k];
    process.env.ZAI_API_KEY = "zai-key";
    process.env.ZAI_BASE_URL = "https://z.ai";
    process.env.ZAI_MODEL = "zai-model";
    process.env.ZAI_FAST_MODEL = "zai-fast";
    process.env.HF_TOKEN = "hf-token";
    process.env.HF_BASE_URL = "https://hf.co";
    process.env.HF_MODEL = "hf-model";
    process.env.HF_FAST_MODEL = "hf-fast";
    process.env.ALLOWED_CHAT_IDS = "-1001,-2";
  });

  afterEach(() => {
    for (const k of keys) {
      if (snapshot[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = snapshot[k];
      }
    }
  });

  test("returns full config with required fields", () => {
    const config = loadConfig();
    expect(config.BOT_TOKEN).toBe("bot-token");
    expect(config.BOT_USERNAME).toBe("testbot");
    expect(config.NODE_ENV).toBe("development");
    expect(config.DATABASE_PATH).toBe("./data/hyper-summary.db");
    expect(config.ZAI_API_KEY).toBe("zai-key");
    expect(config.ZAI_BASE_URL).toBe("https://z.ai");
    expect(config.ZAI_MODEL).toBe("zai-model");
    expect(config.ALLOWED_CHAT_IDS).toEqual([-1001, -2]);
  });

  test("defaults to current Claude models and keeps its credential optional", () => {
    const config = loadConfig();
    expect(config.CLAUDE_API_TOKEN).toBeUndefined();
    expect(config.CLAUDE_BASE_URL).toBe("https://api.anthropic.com/v1/");
    expect(config.CLAUDE_MODEL).toBe("claude-sonnet-5-5");
    expect(config.CLAUDE_FAST_MODEL).toBe("claude-haiku-5-5");
    process.env.CLAUDE_API_TOKEN = "  test-claude-key  ";
    expect(loadConfig().CLAUDE_API_TOKEN).toBe("test-claude-key");
  });

  test("reads the optional third Claude credential without requiring earlier credentials", () => {
    expect(loadConfig().CLAUDE_API_TOKEN3).toBeUndefined();
    process.env.CLAUDE_API_TOKEN3 = "  synthetic-third  ";
    const config = loadConfig();
    expect(config.CLAUDE_API_TOKEN3).toBe("synthetic-third");
    expect(config.CLAUDE_API_TOKEN).toBeUndefined();
    expect(config.CLAUDE_API_TOKEN2).toBeUndefined();
  });

  test("reads NODE_ENV and DATABASE_PATH from env", () => {
    process.env.NODE_ENV = "production";
    process.env.DATABASE_PATH = "/tmp/test.db";
    const config = loadConfig();
    expect(config.NODE_ENV).toBe("production");
    expect(config.DATABASE_PATH).toBe("/tmp/test.db");
  });

  test("parses optional numeric fields", () => {
    process.env.MTPROTO_API_ID = "12345";
    process.env.BOT_ADMIN_ID = "98765";
    const config = loadConfig();
    expect(config.MTPROTO_API_ID).toBe(12345);
    expect(config.BOT_ADMIN_ID).toBe(98765);
  });

  test("parses AI_DEBUG_LOGS boolean", () => {
    process.env.AI_DEBUG_LOGS = "true";
    const config = loadConfig();
    expect(config.AI_DEBUG_LOGS).toBe(true);
  });

  test("sets AI_DEBUG_LOGS to false by default", () => {
    delete process.env.AI_DEBUG_LOGS;
    const config = loadConfig();
    expect(config.AI_DEBUG_LOGS).toBe(false);
  });

  test("sets optional Groq fields", () => {
    process.env.GROQ_API_KEY = "groq-key";
    process.env.GROQ_MODEL = "groq-model";
    process.env.GROQ_FAST_MODEL = "groq-fast";
    const config = loadConfig();
    expect(config.GROQ_API_KEY).toBe("groq-key");
    expect(config.GROQ_MODEL).toBe("groq-model");
    expect(config.GROQ_FAST_MODEL).toBe("groq-fast");
  });

  test("sets optional Notion fields", () => {
    process.env.NOTION_TOKEN = "ntoken";
    const config = loadConfig();
    expect(config.NOTION_TOKEN).toBe("ntoken");
  });

  test("sets optional MTProto fields", () => {
    process.env.MTPROTO_API_ID = "999";
    process.env.MTPROTO_API_HASH = "hash";
    const config = loadConfig();
    expect(config.MTPROTO_API_ID).toBe(999);
    expect(config.MTPROTO_API_HASH).toBe("hash");
  });
});

describe("parseChatIdList", () => {
  test("parses comma-separated Bot API chat IDs", () => {
    expect(parseChatIdList("-1001, -2")).toEqual([-1001, -2]);
  });

  test("returns an empty list when not configured", () => {
    expect(parseChatIdList(undefined)).toEqual([]);
  });

  test("rejects unsafe or malformed IDs", () => {
    expect(() => parseChatIdList("-1001,nope")).toThrow("Invalid chat ID");
    expect(() => parseChatIdList("0")).toThrow("Invalid chat ID");
  });
});

describe("parseOwnerUserId", () => {
  test("parses a positive Telegram user ID", () => {
    expect(parseOwnerUserId("42")).toBe(42);
  });

  test("is optional but rejects malformed values", () => {
    expect(parseOwnerUserId(undefined)).toBeUndefined();
    expect(() => parseOwnerUserId("nope")).toThrow("positive safe integer");
    expect(() => parseOwnerUserId("0")).toThrow("positive safe integer");
  });
});
