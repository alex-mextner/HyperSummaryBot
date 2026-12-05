import { describe, test, expect } from "bun:test";
import "../../setup";

import {
  claudeClient,
  claudeClients,
  zaiClient,
  hfClient,
  groqClient,
  withClaudeCredentials,
} from "../../../src/services/ai/clients";

describe("AI Clients", () => {
  test("Claude tries the second fallback after two rejected credentials", async () => {
    const original = { ...process.env };
    try {
      process.env.CLAUDE_API_TOKEN = "synthetic-primary";
      process.env.CLAUDE_API_TOKEN2 = "synthetic-secondary";
      process.env.CLAUDE_API_TOKEN3 = "synthetic-third";
      const attempts: (string | null)[] = [];
      const result = await withClaudeCredentials(async (client) => {
        attempts.push(client.apiKey);
        if (attempts.length < 3) throw { status: 401 };
        return "ok";
      }, new AbortController().signal);
      expect(result).toBe("ok");
      expect(attempts).toEqual(["synthetic-primary", "synthetic-secondary", "synthetic-third"]);
    } finally {
      process.env = original;
    }
  });
  test("the second fallback can be the only configured Claude credential", () => {
    const original = { ...process.env };
    try {
      delete process.env.CLAUDE_API_TOKEN;
      delete process.env.CLAUDE_API_TOKEN2;
      process.env.CLAUDE_API_TOKEN3 = "synthetic-third";
      expect(claudeClient().apiKey).toBe("synthetic-third");
      expect(claudeClients()).toHaveLength(1);
      process.env.CLAUDE_API_TOKEN = "synthetic-third";
      expect(claudeClients()).toHaveLength(1);
    } finally {
      process.env = original;
    }
  });

  test("Claude uses the configured API endpoint and no hidden retries", () => {
    const original = process.env.CLAUDE_API_TOKEN;
    try {
      process.env.CLAUDE_API_TOKEN = "test-claude-key";
      const client = claudeClient();
      expect(client.apiKey).toBe("test-claude-key");
      expect(client.baseURL).toBe("https://api.anthropic.com/v1/");
      expect(client.maxRetries).toBe(0);
      expect(claudeClient()).toBe(client);
      delete process.env.CLAUDE_API_TOKEN;
      expect(() => claudeClient()).toThrow("Claude client not configured");
    } finally {
      if (original === undefined) delete process.env.CLAUDE_API_TOKEN;
      else process.env.CLAUDE_API_TOKEN = original;
    }
  });
  test("zaiClient returns instance with correct config", () => {
    const client = zaiClient();
    expect(client).toBeDefined();
    expect((client as any).apiKey).toBe("test-zai-key");
    expect((client as any).baseURL).toBe("https://test.z.ai");
    expect((client as any).timeout).toBe(60000);
    expect((client as any).maxRetries).toBe(0);
  });

  test("zaiClient returns same instance (singleton)", () => {
    const a = zaiClient();
    const b = zaiClient();
    expect(a).toBe(b);
  });

  test("hfClient returns instance with correct config", () => {
    const client = hfClient();
    expect(client).toBeDefined();
    expect((client as any).apiKey).toBe("test-hf-token");
    expect((client as any).baseURL).toBe("https://test.hf.co");
  });

  test("groqClient returns instance when configured", () => {
    const client = groqClient();
    expect(client).toBeDefined();
    expect((client as any).apiKey).toBe("test-groq-key");
  });
});
