/**
 * Usage statistics (src/usage-stats.ts): nothing leaves while the person has not chosen Share, and a report holds only
 * the counter's fields, with codes and short names, never a message, a title, a brief or a source.
 */
import { describe, expect, it } from "vitest";
import type { GenerationJob } from "../src/jobs/types";
import type { JsonValue } from "../src/studio/types";
import { MADE_ON_KEY, USAGE_INSTALL_KEY, USAGE_SHARE_KEY, UsageReporter, reportOf, setUsageSharing, shortName, usageSharing } from "../src/usage-stats";

function settingsStore() {
  const kept = new Map<string, JsonValue>();
  return {
    kept,
    ownerSettings: {
      get: async (_owner: string, key: string) => kept.get(key),
      set: async (_owner: string, key: string, value: JsonValue) => {
        if (value === null) kept.delete(key);
        else kept.set(key, value);
      },
    },
  };
}

function job(over: Partial<GenerationJob> = {}): GenerationJob {
  return {
    id: "job-1",
    ownerId: "owner",
    idempotencyKey: "k",
    kind: "output",
    type: "video",
    status: "done",
    stage: "done",
    progress: 1,
    attempt: 1,
    version: 3,
    retryable: false,
    errorMessage: "The agent said: my secret brief about cells failed",
    input: { title: "Private title", prompt: "Private brief", sources: [{ sourceId: "s1" }], settings: { style: "chalk", agent: "agent:codex:gpt-5" } },
    state: { [MADE_ON_KEY]: { agent: "claude-code", model: "opus" } },
    createdAt: "2026-12-07T10:00:00.000Z",
    updatedAt: "2026-12-07T10:02:00.000Z",
    startedAt: "2026-12-07T10:00:30.000Z",
    finishedAt: "2026-12-07T10:02:04.000Z",
    ...over,
  };
}

function reporter(store: ReturnType<typeof settingsStore>, platform = "darwin") {
  const sent: Array<{ url: string; init: RequestInit | undefined }> = [];
  const r = new UsageReporter({
    repos: store,
    fetch: async (url, init) => {
      sent.push({ url: String(url), init });
      return new Response(null, { status: 204 });
    },
    version: "0.3.1",
    platform,
  });
  return { r, sent };
}

const ALLOWED = ["agent", "errorCode", "event", "install", "model", "os", "seconds", "style", "version"];

describe("usage statistics", () => {
  it("sends nothing until the person answers, and nothing after No thanks", async () => {
    const store = settingsStore();
    const { r, sent } = reporter(store);
    expect(await usageSharing(store, "owner")).toBeNull();
    await r.onJobFinished(job());
    expect(sent).toHaveLength(0);
    await setUsageSharing(store, "owner", false);
    expect(await usageSharing(store, "owner")).toBe(false);
    expect(store.kept.has(USAGE_INSTALL_KEY)).toBe(false);
    await r.onJobFinished(job({ id: "job-2" }));
    await r.onJobFinished(job({ id: "job-3", status: "failed" }));
    expect(sent).toHaveLength(0);
  });

  it("with Share on, a made video sends only the allowed fields, once", async () => {
    const store = settingsStore();
    await setUsageSharing(store, "owner", true);
    const install = store.kept.get(USAGE_INSTALL_KEY);
    expect(install).toMatch(/^[0-9a-f]{32}$/);
    const { r, sent } = reporter(store);
    await r.onJobFinished(job());
    await r.onJobFinished(job());
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe("https://api.opensourcebook.app/v1/usage");
    expect(sent[0]!.init?.method).toBe("POST");
    const body = JSON.parse(String(sent[0]!.init?.body)) as Record<string, unknown>;
    expect(body).toEqual({ install, event: "video_made", agent: "claude-code", model: "opus", style: "chalk", seconds: 94, version: "0.3.1", os: "mac" });
    for (const key of Object.keys(body)) expect(ALLOWED).toContain(key);
    expect(String(sent[0]!.init?.body)).not.toMatch(/Private|secret|s1/);
  });

  it("a failed video sends its code, never its message, and the agent its settings picked when the maker said none", async () => {
    const store = settingsStore();
    await setUsageSharing(store, "owner", true);
    const { r, sent } = reporter(store, "win32");
    await r.onJobFinished(job({ status: "failed", state: { failure: "timed_out" } }));
    const body = JSON.parse(String(sent[0]!.init?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ event: "video_failed", errorCode: "timed_out", agent: "codex", model: "gpt-5", os: "windows" });
    expect(Object.keys(body).sort()).toEqual(ALLOWED);
    expect(String(sent[0]!.init?.body)).not.toContain("secret");
  });

  it("counts only videos that are settled: not other shapes, a retry to come, a cancel or a scene made again", async () => {
    const store = settingsStore();
    await setUsageSharing(store, "owner", true);
    const { r, sent } = reporter(store);
    await r.onJobFinished(job({ id: "a", type: "quiz" }));
    await r.onJobFinished(job({ id: "b", status: "failed", retryable: true }));
    await r.onJobFinished(job({ id: "c", status: "cancelled" }));
    await r.onJobFinished(job({ id: "d", input: { sources: [], remakeOf: { outputId: "o", scene: 1 } as unknown as JsonValue } }));
    expect(sent).toHaveLength(0);
  });

  it("a send that fails is dropped without a word, and turning sharing off drops the id", async () => {
    const store = settingsStore();
    await setUsageSharing(store, "owner", true);
    const r = new UsageReporter({ repos: store, fetch: async () => Promise.reject(new Error("offline")), version: "0.3.1", platform: "linux" });
    await expect(r.onJobFinished(job())).resolves.toBeUndefined();
    await setUsageSharing(store, "owner", false);
    expect(store.kept.get(USAGE_SHARE_KEY)).toBe(false);
    expect(store.kept.has(USAGE_INSTALL_KEY)).toBe(false);
  });

  it("names are cut to what the counter takes, and an unknown agent reads as auto", () => {
    expect(shortName("claude code (beta)", "auto")).toBe("claude-code--beta-");
    expect(shortName("", "auto")).toBe("auto");
    expect(shortName(undefined, "auto")).toBe("auto");
    expect(shortName("x".repeat(80), "auto")).toHaveLength(48);
    const plain = reportOf(job({ state: {}, input: { sources: [] } }), { install: "0".repeat(32), version: "0.3.1", os: "linux" });
    expect(plain).toMatchObject({ agent: "auto", model: "auto", style: "auto" });
  });
});
