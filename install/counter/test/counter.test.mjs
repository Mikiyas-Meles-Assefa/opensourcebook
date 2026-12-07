// The counter's handlers, run in Node with a stand-in database, cache and GitHub: node --test install/counter/test/
import assert from "node:assert/strict";
import { test } from "node:test";
import { handle, parseUsage, slimRelease, MAX_BODY } from "../worker.js";

/** A stand-in D1: records each statement and its values, and keeps the counts the SQL would keep. */
function fakeDb() {
  const runs = [];
  const prepare = (sql) => ({
    bind: (...values) => ({ sql, values, run: async () => runs.push({ sql, values }) }),
  });
  return { runs, prepare, batch: async (statements) => statements.forEach((s) => runs.push({ sql: s.sql, values: s.values })) };
}

function fakeCache() {
  const map = new Map();
  return { map, get: async (k) => map.get(k) ?? null, put: async (k, v) => void map.set(k, v) };
}

const GITHUB = {
  tag_name: "v0.3.1",
  name: "0.3.1",
  body: "## Fixes\n- one",
  html_url: "https://github.com/o/r/releases/tag/v0.3.1",
  tarball_url: "https://api.github.com/repos/o/r/tarball/v0.3.1",
  published_at: "2026-12-07T00:00:00Z",
  draft: false,
  prerelease: false,
  author: { login: "someone" },
  assets: [{ name: "opensourcebook-app.tar.gz", browser_download_url: "https://github.com/o/r/a.tar.gz", size: 10, uploader: {} }],
};

function github(answer = GITHUB, status = 200) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return new Response(JSON.stringify(answer), { status });
  };
  return { calls, fetchImpl };
}

const NOW = new Date("2026-12-07T12:00:00Z");
const latest = (query) => new Request(`https://api.opensourcebook.app/v1/latest${query}`, { headers: { "cf-connecting-ip": "203.0.113.9" } });

test("latest answers with GitHub's release, only the fields the app reads", async () => {
  const env = { DB: fakeDb(), CACHE: fakeCache() };
  const { fetchImpl } = github();
  const res = await handle(latest("?v=0.3.0&os=mac"), env, { fetchImpl, now: NOW });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.tag_name, "v0.3.1");
  assert.equal(body.assets[0].browser_download_url, "https://github.com/o/r/a.tar.gz");
  assert.equal(body.author, undefined);
  assert.equal(body.assets[0].uploader, undefined);
});

test("latest counts by day, version and os, and nothing about the address", async () => {
  const env = { DB: fakeDb(), CACHE: fakeCache() };
  await handle(latest("?v=v0.3.0&os=windows"), env, { fetchImpl: github().fetchImpl, now: NOW });
  assert.equal(env.DB.runs.length, 1);
  assert.deepEqual(env.DB.runs[0].values, ["2026-12-07", "0.3.0", "windows"]);
  assert.ok(!JSON.stringify(env.DB.runs).includes("203.0.113.9"));
  assert.ok(!JSON.stringify([...env.CACHE.map.values()]).includes("203.0.113.9"));
});

test("latest files a version or os it does not know under other", async () => {
  const env = { DB: fakeDb(), CACHE: fakeCache() };
  await handle(latest("?v=<script>&os=amiga"), env, { fetchImpl: github().fetchImpl, now: NOW });
  assert.deepEqual(env.DB.runs[0].values, ["2026-12-07", "other", "other"]);
});

test("latest asks GitHub once an hour, and keeps the old answer when GitHub fails", async () => {
  const env = { DB: fakeDb(), CACHE: fakeCache() };
  const first = github();
  await handle(latest("?v=0.3.0&os=mac"), env, { fetchImpl: first.fetchImpl, now: NOW });
  await handle(latest("?v=0.3.0&os=mac"), env, { fetchImpl: first.fetchImpl, now: new Date(NOW.getTime() + 30 * 60_000) });
  assert.equal(first.calls.length, 1);
  const down = github({}, 500);
  const res = await handle(latest("?v=0.3.0&os=mac"), env, { fetchImpl: down.fetchImpl, now: new Date(NOW.getTime() + 2 * 3600_000) });
  assert.equal(down.calls.length, 1);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).tag_name, "v0.3.1");
});

test("latest says so when there is no release, or GitHub fails with nothing cached", async () => {
  assert.equal((await handle(latest(""), { DB: fakeDb(), CACHE: fakeCache() }, { fetchImpl: github({}, 404).fetchImpl, now: NOW })).status, 404);
  assert.equal((await handle(latest(""), { DB: fakeDb(), CACHE: fakeCache() }, { fetchImpl: github({}, 503).fetchImpl, now: NOW })).status, 502);
});

const GOOD = { install: "a".repeat(32), event: "video_made", agent: "claude-code", model: "opus", style: "chalk", seconds: 94.6, version: "0.3.1", os: "mac" };
const usage = (body, headers = {}) =>
  new Request("https://api.opensourcebook.app/v1/usage", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.9", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

test("usage adds one to the day's count and notes the install, nothing else", async () => {
  const env = { DB: fakeDb() };
  const res = await handle(usage(GOOD), env, { now: NOW });
  assert.equal(res.status, 204);
  assert.equal(env.DB.runs.length, 2);
  assert.deepEqual(env.DB.runs[0].values, ["2026-12-07", "video_made", "claude-code", "opus", "chalk", "", "0.3.1", "mac", 95]);
  assert.deepEqual(env.DB.runs[1].values, ["2026-12-07", "a".repeat(32)]);
  assert.ok(!JSON.stringify(env.DB.runs).includes("203.0.113.9"));
});

test("usage takes a failure with its error code", async () => {
  const parsed = parseUsage(JSON.stringify({ ...GOOD, event: "video_failed", errorCode: "agent_timeout" }));
  assert.equal(parsed.usage.errorCode, "agent_timeout");
});

test("usage refuses unknown fields, missing fields, wrong kinds and long text", () => {
  assert.match(parseUsage(JSON.stringify({ ...GOOD, email: "x@y.z" })).error, /^unknown_field:email/);
  const { model: _m, ...noModel } = GOOD;
  assert.equal(parseUsage(JSON.stringify(noModel)).error, "missing_field:model");
  assert.equal(parseUsage(JSON.stringify({ ...GOOD, event: "opened" })).error, "bad_field:event");
  assert.equal(parseUsage(JSON.stringify({ ...GOOD, os: "amiga" })).error, "bad_field:os");
  assert.equal(parseUsage(JSON.stringify({ ...GOOD, seconds: "94" })).error, "bad_field:seconds");
  assert.equal(parseUsage(JSON.stringify({ ...GOOD, seconds: -1 })).error, "bad_field:seconds");
  assert.equal(parseUsage(JSON.stringify({ ...GOOD, style: "x".repeat(49) })).error, "bad_field:style");
  assert.equal(parseUsage(JSON.stringify({ ...GOOD, agent: "has space" })).error, "bad_field:agent");
  assert.equal(parseUsage(JSON.stringify({ ...GOOD, install: "not-an-id" })).error, "bad_field:install");
  assert.equal(parseUsage(JSON.stringify({ ...GOOD, errorCode: "x" })).error, "bad_field:errorCode");
  assert.equal(parseUsage("[1]").error, "not_json_object");
  assert.equal(parseUsage("{").error, "not_json_object");
});

test("usage refuses a body over the size limit, whatever Content-Length says", async () => {
  const big = JSON.stringify({ ...GOOD, pad: "x".repeat(MAX_BODY) });
  assert.equal((await handle(usage(big), { DB: fakeDb() }, { now: NOW })).status, 413);
  assert.equal((await handle(usage(big, { "content-length": "10" }), { DB: fakeDb() }, { now: NOW })).status, 413);
});

test("usage takes JSON only, by POST only; other paths are not found", async () => {
  assert.equal((await handle(usage(GOOD, { "content-type": "text/plain" }), { DB: fakeDb() }, { now: NOW })).status, 415);
  assert.equal((await handle(new Request("https://api.opensourcebook.app/v1/usage"), { DB: fakeDb() })).status, 405);
  assert.equal((await handle(new Request("https://api.opensourcebook.app/v1/latest", { method: "POST" }), {})).status, 405);
  assert.equal((await handle(new Request("https://api.opensourcebook.app/"), {})).status, 404);
});

test("no answer carries CORS headers", async () => {
  const res = await handle(usage(GOOD), { DB: fakeDb() }, { now: NOW });
  assert.equal(res.headers.get("access-control-allow-origin"), null);
});

test("slimRelease drops what is not a release", () => {
  assert.equal(slimRelease(null), undefined);
  assert.equal(slimRelease({ name: "x" }), undefined);
});
