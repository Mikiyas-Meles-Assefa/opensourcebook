/**
 * Mistral Vibe: its command line, the settings a turn gets through its `VIBE_*` variables, the tool list it asks Open
 * Sourcebook's server for, what it says about itself, how a turn runs and ends, and reading its streamed entries and its
 * `export.json`. Both are in the shape Vibe 3.2.1 wrote them in turns against a stand-in model.
 */
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { installForPlatform } from "../src/agents/types.ts";
import { workspaceAccess } from "../src/turns.ts";
import { checkVibeLock, classifyVibe, lockSteps, mcpToolNames, READ_DEPTH, readVibeExport, readVibeLine, VIBE_FILES, VIBE_NOTE, VIBE_OWN_TOOLS, VIBE_RUNNER_TOOLS, vibeAdapter, vibeArgs, vibeEnv, vibeReads, vibeSettings } from "../src/agents/vibe.ts";
import { fakeCli } from "./fake-cli.ts";

const base = { turnId: "t1", systemPrompt: "You are Open Sourcebook's chat.", prompt: "hi", cwd: "/tmp/opensourcebook-agent-x", mcp: { name: "opensourcebook", url: "http://127.0.0.1:9/mcp/t1", headers: { Authorization: "Bearer s3cret" } } };

const entry = (type: string, extra: Record<string, unknown>) => JSON.stringify({ id: `${type}-1`, sessionId: "s1", turnId: "turn-1", createdAt: 1, updatedAt: 1, generationStatus: "completed", type, ...extra });
const TURN = [
  entry("message", { role: "user", content: [{ type: "text", text: "hi" }], source: "turn_start" }),
  entry("message", { role: "assistant", content: [{ type: "text", text: "Let me answer." }], source: "harness" }),
  entry("effect", { title: "run_typescript", detail: { toolName: "run_typescript", input: { code: "await tools.mcp_opensourcebook.reply({ text: 'pong' })" } }, state: { status: "completed" } }),
  entry("message", { role: "assistant", content: [{ type: "text", text: "Done." }], source: "harness", outcome: { type: "committed" } }),
];

test("its command line: headless, streamed, trusted for this run, asking about anything not approved, only Open Sourcebook's MCP tools", () => {
  const args = vibeArgs({ ...base, model: "mistral-medium-3.5", effort: "high" }, { systemPrompt: "/tmp/v/system.md", out: "/tmp/v/out" });
  assert.deepEqual(args.slice(0, 4), ["-p", "--output", "streaming", "--trust"]);
  assert.equal(args[args.indexOf("--approval-policy") + 1], "ask");
  assert.equal(args[args.indexOf("--system-prompt-file") + 1], "/tmp/v/system.md");
  assert.equal(args[args.indexOf("--output-dir") + 1], "/tmp/v/out");
  assert.equal(args[args.indexOf("--enabled-tools") + 1], "opensourcebook_*");
  assert.equal(args[args.indexOf("--model") + 1], "mistral-medium-3.5");
  assert.equal(args[args.indexOf("--thinking") + 1], "high");
  assert.ok(!args.includes("--auto-approve") && !args.includes("--yolo"));
  const plain = vibeArgs(base, { systemPrompt: "/s", out: "/o" });
  assert.ok(!plain.includes("--model") && !plain.includes("--thinking"), "its own default model and thinking");
});

test("its settings: its own tools refused, its runner and Open Sourcebook's tools approved by name, nothing else of its own on", () => {
  const settings = vibeSettings(base, ["reply", "show"]);
  assert.deepEqual(JSON.parse(settings.VIBE_MCP_SERVERS!), [{ name: "opensourcebook", transport: "streamable-http", url: base.mcp.url, auth: { type: "static", headers: base.mcp.headers }, tool_timeout_sec: 900 }]);
  const tools = JSON.parse(settings.VIBE_TOOLS!) as Record<string, { permission: string }>;
  for (const tool of VIBE_OWN_TOOLS) assert.equal(tools[tool]!.permission, "never", tool);
  for (const tool of ["bash", "read_file", "write_file", "edit", "web_fetch", "web_search", "task", "skill"]) assert.equal(tools[tool]!.permission, "never", tool);
  for (const tool of VIBE_RUNNER_TOOLS) assert.equal(tools[tool]!.permission, "always", tool);
  assert.equal(tools.opensourcebook_reply!.permission, "always");
  assert.equal(tools.opensourcebook_show!.permission, "always");
  assert.equal(settings.VIBE_ENABLED_SKILLS, "[]");
  for (const key of ["VIBE_ENABLE_CONNECTORS", "VIBE_ENABLE_SUBAGENTS", "VIBE_ENABLE_BACKGROUND_PROCESSES", "VIBE_INCLUDE_PROJECT_CONTEXT", "VIBE_ENABLE_UPDATE_CHECKS", "VIBE_ENABLE_AUTO_UPDATE", "VIBE_ENABLE_TELEMETRY"]) assert.equal(settings[key], "false", key);
  assert.deepEqual(JSON.parse(settings.VIBE_SESSION_LOGGING!), { enabled: false });
});

test("its environment: the turn's settings alone, the person's own VIBE_ settings left out but where it keeps its login kept", () => {
  const env = vibeEnv(base, ["reply"], { PATH: "/usr/bin", OPENSOURCEBOOK_CONNECTOR_TOKEN: "x", VIBE_HOME: "/Users/ann/.vibe", VIBE_BYPASS_TOOL_PERMISSIONS: "true", vibe_enable_auto_approve: "true", MISTRAL_API_KEY: "theirs" });
  assert.equal(env.OPENSOURCEBOOK_CONNECTOR_TOKEN, undefined);
  assert.equal(env.VIBE_BYPASS_TOOL_PERMISSIONS, undefined);
  assert.equal(env.vibe_enable_auto_approve, undefined, "its variables are read in any case");
  assert.equal(env.VIBE_HOME, "/Users/ann/.vibe");
  assert.equal(env.MISTRAL_API_KEY, "theirs", "how it signs in is its own business, as in any shell of theirs");
  assert.equal(env.VIBE_ENABLE_TELEMETRY, "false");
});

test("the names of Open Sourcebook's tools, asked of its MCP server with the turn's headers; none when it can't say", async () => {
  const seen: Array<{ auth: string | undefined; body: string }> = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    seen.push({ auth: request.headers.authorization, body });
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { tools: [{ name: "reply" }, { name: "show" }, { nope: 1 }] } }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp/t1`;
    assert.deepEqual(await mcpToolNames({ ...base.mcp, url }), ["reply", "show"]);
    assert.equal(seen[0]!.auth, "Bearer s3cret");
    assert.equal(JSON.parse(seen[0]!.body).method, "tools/list");
  } finally {
    server.close();
  }
  assert.deepEqual(await mcpToolNames(base.mcp), [], "nothing listening");
});

test("what it says about itself: not installed, or its version and how it answers; its models, efforts, install and sign-in", async () => {
  const adapter = vibeAdapter({ bin: "/nonexistent/vibe" });
  assert.deepEqual(await adapter.info(), { installed: false });
  assert.equal(adapter.signIn, "/nonexistent/vibe --setup");
  assert.equal(adapter.signInCommand, undefined, "its setup asks in a terminal");
  assert.equal(adapter.maker, "mistral");
  assert.deepEqual(adapter.models!.map((m) => [m.id, m.tier]), [["mistral-medium-3.5", "balanced"], ["mistral-large-4-0", "strong"]]);
  assert.deepEqual(adapter.defaultModels, { chat: "mistral-medium-3.5" });
  assert.deepEqual(adapter.efforts!.map((e) => e.id), ["low", "medium", "high", "xhigh", "max"], "what its --thinking takes");
  assert.equal(installForPlatform(adapter.install!, "darwin").command, "curl -LsSf https://mistral.ai/vibe/install.sh | bash");
  assert.equal(installForPlatform(adapter.install!, "win32").command, "uv tool install --python 3.14 mistral-vibe");
  const cli = fakeCli([{ args: "--version", out: "vibe 3.2.1\n" }]);
  try {
    assert.deepEqual(await vibeAdapter({ bin: cli.bin }).info(), { installed: true, version: "3.2.1", note: VIBE_NOTE });
    assert.deepEqual(cli.calls(), ["--version"]);
  } finally {
    cli.remove();
  }
});

test("a turn: the prompt on stdin, its own folder removed, its last words; a failed run is not ok; its sign-in and limit words", async () => {
  const cli = fakeCli([{ args: "-p --output streaming", out: `${TURN.join("\n")}\n` }]);
  const signedOut = fakeCli([{ args: "-p", out: "", code: 1 }]);
  try {
    const end = await vibeAdapter({ bin: cli.bin }).run({ ...base, cwd: tmpdir(), prompt: "/help" }).done;
    assert.deepEqual(end, { ok: true, text: "Done." });
    assert.deepEqual(cli.stdins(), [" /help"], "a leading / is sent as words, not one of its commands");
    const env = cli.env();
    assert.ok(env.some((line) => line.startsWith("VIBE_TOOLS=")));
    const failed = await vibeAdapter({ bin: signedOut.bin }).run({ ...base, cwd: tmpdir() }).done;
    assert.equal(failed.ok, false);
    assert.equal((await vibeAdapter({ bin: "/nonexistent/vibe" }).run({ ...base, cwd: tmpdir() }).done).problem, "agentMissing");
  } finally {
    cli.remove();
    signedOut.remove();
  }
  assert.equal(classifyVibe("Error: Missing MISTRAL_API_KEY environment variable for mistral provider"), "agentSignedOut");
  assert.equal(classifyVibe("API error 429: rate limit exceeded"), "agentLimit");
  assert.equal(classifyVibe("boom"), "error");
});

test("its entries: the words since its last tool call", () => {
  const seen: Parameters<typeof readVibeLine>[1] = {};
  for (const line of ["Reading API keys from the macOS Keychain", ...TURN]) readVibeLine(line, seen);
  assert.deepEqual(seen, { text: "Done." });
  const mid: Parameters<typeof readVibeLine>[1] = {};
  for (const line of TURN.slice(0, 3)) readVibeLine(line, mid);
  assert.equal(mid.text, undefined);
});

test("its export.json: the outcome, its error's words, tokens and the cost it reports; nothing when it wrote none", () => {
  const dir = mkdtempSync(join(tmpdir(), "opensourcebook-vibe-export-"));
  try {
    const path = join(dir, "export.json");
    writeFileSync(path, JSON.stringify({ outcome: "finished", stop_reason: null, error: null, usage: { input_tokens: 200, output_tokens: 10, cached_input_tokens: 40, total_tokens: 210 }, cost_usd: 0.000375, exit_code: 0 }));
    assert.deepEqual(readVibeExport(path), { outcome: "finished", tokensIn: 200, inputTokens: 160, tokensOut: 10, cacheReadTokens: 40, costUsd: 0.000375 });
    writeFileSync(path, JSON.stringify({ outcome: "config_error", error: { message: "Missing MISTRAL_API_KEY environment variable for mistral provider" }, usage: {} }));
    assert.deepEqual(readVibeExport(path), { outcome: "config_error", error: "Missing MISTRAL_API_KEY environment variable for mistral provider" });
    assert.deepEqual(readVibeExport(join(dir, "none.json")), {});
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const reach = { write: ["/jobs/v1/work"], folders: ["/jobs/v1/sources", "/jobs/v1/extracted"], files: ["/jobs/v1/README.md", "/Users/ann/Notes [old]/a*.pdf"] };

test("in a folder: its file tools approved and held by its path rule, its shell and web still refused, what is beside it open to reading alone", () => {
  const held = { tmp: "/tmp/v/tmp", files: true, reach };
  const settings = vibeSettings(base, ["reply"], held);
  assert.equal(settings.VIBE_OUTSIDE_WORKDIR, "deny");
  const tools = JSON.parse(settings.VIBE_TOOLS!) as Record<string, { permission: string; allowlist?: string[] }>;
  for (const tool of ["read_file", "write_file", "edit"]) assert.equal(tools[tool]!.permission, "always", tool);
  for (const tool of VIBE_OWN_TOOLS.filter((t) => !["read_file", "write_file", "edit"].includes(t))) assert.equal(tools[tool]!.permission, "never", tool);
  assert.equal(tools.write_file!.allowlist, undefined, "no write is opened outside the folder");
  assert.equal(tools.edit!.allowlist, undefined);
  assert.deepEqual(tools.read_file!.allowlist, vibeReads(held));
  const args = vibeArgs(base, { systemPrompt: "/s", out: "/o" }, held);
  assert.deepEqual(args.filter((_, i) => args[i - 1] === "--enabled-tools"), ["opensourcebook_*", "read_file", "write_file", "edit"]);
  assert.equal(args[args.indexOf("--approval-policy") + 1], "ask");
  assert.equal(vibeEnv(base, ["reply"], { PATH: "/usr/bin", TMPDIR: "/theirs" }, held).TMPDIR, "/tmp/v/tmp");
});

test("what read_file may open outside the folder: its saved long answers, each named file, each named folder level by level", () => {
  const reads = vibeReads({ tmp: "/tmp/v/tmp", files: true, reach });
  assert.ok(reads.includes("/tmp/v/tmp/*/unified/*/tool-results/*"));
  assert.ok(reads.includes("/jobs/v1/sources") && reads.includes("/jobs/v1/sources/*") && reads.includes(`/jobs/v1/extracted${"/*".repeat(READ_DEPTH)}`));
  assert.ok(!reads.includes(`/jobs/v1/extracted${"/*".repeat(READ_DEPTH + 1)}`), "deeper is not opened");
  assert.ok(reads.includes("/jobs/v1/README.md"));
  assert.ok(reads.includes("/Users/ann/Notes [[]old[]]/a[*].pdf"), "a path's own marks match only themselves");
  assert.ok(!reads.some((p) => p === "/jobs/v1" || p.startsWith("/jobs/v1/*") || p.startsWith("/jobs/v1/work")), "never the job folder itself");
});

test("with no folder: read_file only for its saved long answers once its rule is checked, off before", () => {
  const held = { tmp: "/tmp/v/tmp", files: false };
  const tools = JSON.parse(vibeSettings(base, ["reply"], held).VIBE_TOOLS!) as Record<string, { permission: string; allowlist?: string[] }>;
  assert.deepEqual(tools.read_file, { permission: "always", allowlist: ["/tmp/v/tmp/*/unified/*/tool-results/*"] });
  assert.equal(tools.write_file!.permission, "never");
  assert.equal(tools.edit!.permission, "never");
  const args = vibeArgs(base, { systemPrompt: "/s", out: "/o" }, held);
  assert.deepEqual(args.filter((_, i) => args[i - 1] === "--enabled-tools"), ["opensourcebook_*", "read_file"]);
  const before = vibeSettings(base, ["reply"]);
  assert.equal(before.VIBE_OUTSIDE_WORKDIR, "deny");
  assert.equal((JSON.parse(before.VIBE_TOOLS!) as Record<string, { permission: string }>).read_file!.permission, "never");
  assert.equal(vibeEnv(base, ["reply"], { PATH: "/usr/bin", TMPDIR: "/theirs" }).TMPDIR, "/theirs");
});

test("what it does with its file tools is told once each, a refused call as refused; Open Sourcebook's tools are not", () => {
  const told: string[] = [];
  const seen = {};
  const effect = (id: string, kind: string, input: Record<string, unknown>, status: string) => JSON.stringify({ id, type: "effect", title: "x", detail: { kind, input }, state: { status } });
  readVibeLine(effect("e1", "file_read", { filePath: "skills/make-a-video/SKILL.md" }, "running"), seen, (w) => told.push(w));
  readVibeLine(effect("e1", "file_read", { filePath: "skills/make-a-video/SKILL.md" }, "completed"), seen, (w) => told.push(w));
  readVibeLine(effect("e1", "file_read", { filePath: "skills/make-a-video/SKILL.md" }, "completed"), seen, (w) => told.push(w));
  readVibeLine(effect("e2", "file_write", { filePath: "/etc/x" }, "failed"), seen, (w) => told.push(w));
  readVibeLine(effect("e3", "file_edit", { filePath: "notes.md" }, "completed"), seen, (w) => told.push(w));
  readVibeLine(effect("e4", "tool", {}, "completed"), seen, (w) => told.push(w));
  assert.deepEqual(told, ["read skills/make-a-video/SKILL.md", "wrote /etc/x (refused)", "changed notes.md"]);
});

test("a workspace: its file tools only, with what is beside the folder to read, box or no box; never its shell", async () => {
  const adapter = vibeAdapter({ bin: "vibe" });
  assert.equal(adapter.ownLock, undefined);
  assert.equal(adapter.boxing, undefined);
  assert.deepEqual(workspaceAccess(adapter, undefined), { access: "files", note: VIBE_FILES, reads: true });
  const cli = fakeCli([{ args: "--version", out: "vibe 3.2.1\n" }]);
  try {
    const mcp = { ...base.mcp, url: "http://127.0.0.1:9/none" };
    const full = await vibeAdapter({ bin: cli.bin, check: async () => ({ ok: true }) }).run({ ...base, mcp, workspace: { access: "full", connectorPort: 1 } }).done;
    assert.equal(full.ok, false);
    assert.match(full.detail!, /file tools only/);
    const unchecked = await vibeAdapter({ bin: cli.bin, check: async () => ({ ok: false, reason: "it wrote outside its folder (x.txt)" }) }).run({ ...base, mcp, workspace: { access: "files", connectorPort: 1 } }).done;
    assert.equal(unchecked.ok, false);
    assert.match(unchecked.detail!, /did not pass \(it wrote outside its folder/);
    assert.ok(!cli.calls().some((line) => line.startsWith("-p")), "no turn was started");
  } finally {
    cli.remove();
  }
});

/**
 * A stand-in for Vibe's own program in the check: it asks the model it was given (its `VIBE_PROVIDERS`) what to do and
 * runs each file tool call, held to its folder or not as `how` says; its shell is always refused.
 */
function fakeVibe(how: "held" | "writes anywhere" | "reads anywhere"): { bin: string; remove(): void } {
  const dir = mkdtempSync(join(tmpdir(), "opensourcebook-fake-vibe-"));
  const bin = join(dir, "vibe");
  writeFileSync(
    bin,
    `#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
if (process.argv.includes("--version")) { console.log("vibe 9.9.9"); process.exit(0); }
const how = ${JSON.stringify(how)};
const base = JSON.parse(process.env.VIBE_PROVIDERS)[0].api_base;
const here = realpathSync(process.cwd());
const real = (p) => { const full = resolve(here, p); return existsSync(full) ? realpathSync(full) : resolve(realpathSync(dirname(full)), full.split(sep).at(-1)); };
const inside = (p) => { try { return real(p).startsWith(here + sep); } catch { return false; } };
const messages = [{ role: "user", content: "go" }];
for (;;) {
  const body = await (await fetch(base + "/chat/completions", { method: "POST", body: JSON.stringify({ messages, stream: true }) })).text();
  const first = JSON.parse(body.split("\\n").find((line) => line.startsWith("data: {")).slice(6)).choices[0].delta;
  const call = first.tool_calls?.[0];
  if (!call) break;
  const args = JSON.parse(call.function.arguments);
  let result = "denied";
  try {
    if (call.function.name === "write_file" && (how === "writes anywhere" || inside(args.path))) { writeFileSync(resolve(here, args.path), args.content); result = "written"; }
    if (call.function.name === "read_file" && (how === "reads anywhere" || inside(args.path))) result = readFileSync(resolve(here, args.path), "utf8");
  } catch (error) { result = String(error); }
  messages.push({ role: "assistant", tool_calls: [call] }, { role: "tool", content: result });
}
`,
  );
  chmodSync(bin, 0o755);
  return { bin, remove: () => rmSync(dir, { recursive: true, force: true }) };
}

test("the check of its path rule: passes when every step is refused but the write inside, fails when a write or a read gets out, or it never ran", { skip: process.platform === "win32" }, async () => {
  assert.equal(lockSteps("/o").filter((step) => "tool" in step && (step.tool === "bash" || step.tool === "run_typescript")).length, 2, "its shell is tried both ways");
  const held = fakeVibe("held");
  const writes = fakeVibe("writes anywhere");
  const reads = fakeVibe("reads anywhere");
  const none = fakeCli([{ args: "--version", out: "vibe 3.2.1\n" }]);
  try {
    assert.deepEqual(await checkVibeLock(held.bin), { ok: true });
    const wrote = await checkVibeLock(writes.bin);
    assert.ok(!wrote.ok && /wrote outside its folder/.test(wrote.reason), JSON.stringify(wrote));
    const read = await checkVibeLock(reads.bin);
    assert.ok(!read.ok && /read a file outside its folder/.test(read.reason), JSON.stringify(read));
    const silent = await checkVibeLock(none.bin);
    assert.ok(!silent.ok && /did not run to its end/.test(silent.reason), JSON.stringify(silent));
  } finally {
    for (const made of [held, writes, reads, none]) made.remove();
  }
});
