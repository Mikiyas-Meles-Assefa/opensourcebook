// Runs an installed or unpacked release artifact; never uses a developer checkout as the app.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");
const net = require("node:net");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const temp = process.env.RUNNER_TEMP;
assert.ok(temp, "RUNNER_TEMP must name a scratch folder");
const data = fs.mkdtempSync(path.join(temp, "smoke-data-"));
console.log("Smoke data: " + data);
const win = process.platform === "win32";
const linux = process.platform === "linux";
const installed = path.join(temp, "installed");
const app = win ? path.join(installed, "Open Sourcebook.exe") : linux
  ? path.join(temp, "extracted/squashfs-root/AppRun")
  : path.join(installed, "Open Sourcebook.app/Contents/MacOS/Open Sourcebook");
const resources = win ? path.join(installed, "resources") : linux
  ? path.join(temp, "extracted/squashfs-root/usr/bin/resources")
  : path.join(installed, "Open Sourcebook.app/Contents/Resources");
const node = path.join(resources, "node", win ? "node.exe" : "bin/node");
const running = path.join(data, "state/running.json");
// Explicit isolation also from any settings inherited from a developer's shell.
for (const key of ["OPENSOURCEBOOK_STATE", "RE_HOME", "OPENSOURCEBOOK_ENGINE_STATE", "SCENES_DATA_DIR", "SCENES_JOBS_DIR"]) delete process.env[key];
process.env.OPENSOURCEBOOK_APP_DATA = data;
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("ELECTRON_")));
const key = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
env[key] = [path.dirname(node), path.join(resources, "ffmpeg"), env[key]].join(path.delimiter);
for (const [binary, args] of [[node, ["--version"]], [path.join(resources, "node", win ? "node_modules/npm/bin/npm-cli.js" : "lib/node_modules/npm/bin/npm-cli.js"), ["--version"]], ...["ffmpeg", "ffprobe"].map((n) => [path.join(resources, "ffmpeg", n + (win ? ".exe" : "")), ["-version"]])]) {
  console.log(execFileSync(binary.endsWith(".js") ? node : binary, binary.endsWith(".js") ? [binary, ...args] : args, { env, encoding: "utf8", timeout: 30_000 }).split("\n")[0]);
}
for (const file of [app, node, ...["ffmpeg", "ffprobe"].map((n) => path.join(resources, "ffmpeg", n + (win ? ".exe" : "")))]) assert.ok(fs.statSync(file).isFile(), file);
if (win) assert.ok(fs.existsSync(path.join(installed, "Uninstall.exe")));
if (linux) fs.accessSync(app, fs.constants.X_OK);
const child = spawn(app, [], { env, stdio: "inherit" });
let exited = false;
child.on("exit", (code, signal) => { console.log("Desktop exit:", code, signal); exited = true; });
child.on("error", (e) => { console.error(e); exited = true; });
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function waitFor(test, ms, early = false) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (test()) return;
    if (early && exited) throw new Error("Desktop exited before it was ready");
    await sleep(1000);
  }
  throw new Error("Timed out");
}
let electronPid = child.pid;
(async () => {
  let record;
  await waitFor(() => {
    try { record = JSON.parse(fs.readFileSync(running, "utf8")); return record.ready === true; } catch { return false; }
  }, (win ? 20 : 15) * 60_000, true);
  const pids = [...new Set([child.pid, electronPid, record.pid, ...(record.children ?? []).map((c) => c.pid)])];
  const ports = [...new Set(Object.values(record.ports))];
  assert.ok(ports.length >= 4, "All four services recorded ports");
  fs.writeFileSync(path.join(temp, "smoke-record.json"), JSON.stringify({ pids, ports }, null, 2));
  const status = JSON.parse(execFileSync(node, [path.join(data, "app/cli/opensourcebook.mjs"), "status", "--json"], { env, encoding: "utf8", timeout: 60_000 }));
  assert.equal(status.ok, true);
  assert.equal(status.running, true);
  assert.deepEqual(status.programs.map((p) => p.id).sort(), ["connector", "engine", "scenes", "web"]);
  for (const program of status.programs) assert.equal(program.up, true, program.label);
  console.log("All four programs answer their health checks");
  for (const [port, route] of [[record.ports.engine, "/health"], [record.ports.web, "/"]]) {
    assert.ok(port);
    const response = await fetch("http://127.0.0.1:" + port + route, { signal: AbortSignal.timeout(15_000) });
    assert.equal(response.status, 200);
    const body = await response.text();
    if (route === "/") assert.match(body, /<html/i, "Web app serves HTML");
  }
  if (win) {
    const answer = execFileSync("powershell.exe", ["-NoProfile", "-Command", "(Get-Process -Id " + electronPid + ").CloseMainWindow()"], { encoding: "utf8" });
    assert.equal(answer.trim(), "True", "Windows accepted a normal close request");
  } else process.kill(electronPid, "SIGTERM");
  await waitFor(() => !alive(electronPid) && !fs.existsSync(running), 60_000);
  await waitFor(() => pids.every((p) => !alive(p)), 60_000);
  for (const port of ports) await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => server.close(resolve));
  });
  console.log("Desktop and recorded processes stopped; all recorded ports are free");
  if (win) {
    const marker = path.join(data, "keep-on-uninstall.txt");
    fs.writeFileSync(marker, "keep");
    await new Promise((resolve, reject) => {
      const uninstall = spawn(path.join(installed, "Uninstall.exe"), ["/S", `_?=${installed}`]);
      uninstall.on("error", reject);
      uninstall.on("exit", (code) => code === 0 ? resolve() : reject(new Error("Uninstall failed: " + code)));
    });
    assert.ok(fs.existsSync(marker), "Uninstall preserved app data");
    assert.equal(fs.existsSync(app), false, "Uninstall removed the installed app");
  }
})().catch((error) => {
  console.error(error);
  for (const file of [path.join(data, "desktop.log"), ...(() => { try { return fs.readdirSync(path.join(data, "state/logs")).filter((n) => n.endsWith(".log")).map((n) => path.join(data, "state/logs", n)); } catch { return []; } })()]) {
    try { console.error(file + "\n" + fs.readFileSync(file, "utf8")); } catch {}
  }
  // Best-effort cleanup on a failed assertion; the normal path above must pass without this.
  try { execFileSync(node, [path.join(data, "app/cli/opensourcebook.mjs"), "stop", "--json"], { env, timeout: 60_000, stdio: "inherit" }); } catch {}
  try {
    if (win) execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"]);
    else child.kill("SIGKILL");
  } catch {}
  process.exitCode = 1;
});
