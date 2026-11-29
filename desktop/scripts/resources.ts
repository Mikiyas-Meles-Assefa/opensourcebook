/**
 * `npm run resources`: stages what the app carries inside itself in `out/resources`, for a run from this folder
 * (`npm start`) and for `npm run package`, which copies it into the app.
 *
 *   node/       Node with npm, from nodejs.org, checked against its published checksum (kept in .cache/ between builds)
 *   ffmpeg/     ffmpeg and ffprobe, from the installer's npm packages
 *   installer/  the one-line install's library (install/package/lib): puts files in place
 *   payload/    the programs, as the archive of the repo's last commit, and which version that is
 *
 * The payload is made from what is committed (git archive), never from files that are only on this computer.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, lstatSync, readdirSync, realpathSync, statSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, delimiter, join } from "node:path";

export const NODE_VERSION = "24.22.3";
export const DESKTOP = join(import.meta.dirname, "..");
export const REPO = join(DESKTOP, "..");
export const RESOURCES = join(DESKTOP, "out", "resources");
const CACHE = join(DESKTOP, ".cache");

/** The folders of the repo the desktop programs never use, left out of the payload. */
const LEFT_OUT = ["ios", "desktop"];

export function tarCommand(platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env): string {
  const native = join(env.SystemRoot || env.windir || "C:\\Windows", "System32", "tar.exe");
  return platform === "win32" && existsSync(native) ? native : "tar";
}

export function findSymlinks(dir: string): string[] {
  const links: string[] = [];
  const visit = (path: string) => {
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) links.push(path);
    else if (stat.isDirectory()) for (const name of readdirSync(path)) visit(join(path, name));
  };
  visit(dir);
  return links;
}

const nodeArch = (arch: string) => (arch === "arm64" ? "arm64" : arch === "x64" ? "x64" : arch);

async function download(url: string): Promise<Buffer> {
  const answer = await fetch(url, { redirect: "follow" });
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  return Buffer.from(await answer.arrayBuffer());
}

/** Node for this computer's system and chip, checked against nodejs.org's SHASUMS256.txt, unpacked into `dest`. */
export async function stageNode(dest: string, platform = process.platform, arch = process.arch): Promise<void> {
  if (!["darwin", "linux", "win32"].includes(platform)) throw new Error(`Unsupported system: ${platform}`);
  const name = `node-v${NODE_VERSION}-${platform === "win32" ? "win" : platform}-${nodeArch(arch)}`;
  const file = `${name}${platform === "win32" ? ".zip" : ".tar.gz"}`;
  const cached = join(CACHE, file);
  mkdirSync(CACHE, { recursive: true });
  const sums = (await download(`https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt`)).toString("utf8");
  const want = sums.split("\n").find((line) => line.trim().endsWith(`  ${file}`))?.split(/\s+/)[0];
  if (!want) throw new Error(`nodejs.org lists no ${file}.`);
  const sha = (data: Buffer) => createHash("sha256").update(data).digest("hex");
  if (!existsSync(cached) || sha(readFileSync(cached)) !== want) {
    console.log(`Downloading ${file}`);
    const data = await download(`https://nodejs.org/dist/v${NODE_VERSION}/${file}`);
    if (sha(data) !== want) throw new Error(`${file} does not match its checksum.`);
    writeFileSync(cached, data);
  }
  const unpacked = join(CACHE, name);
  rmSync(unpacked, { recursive: true, force: true });
  execFileSync(tarCommand(platform), ["-xf", cached, "-C", CACHE]);
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  if (platform === "win32") {
    for (const file of ["node.exe", "npm.cmd", "npm", "npx.cmd", "npx", "LICENSE", "node_modules/npm"]) {
      cpSync(join(unpacked, file), join(dest, file), { recursive: true, dereference: true });
    }
  } else {
    mkdirSync(join(dest, "lib"), { recursive: true });
    // Node itself, npm and npx (the launcher installs each program's packages with npm); not the headers or the manuals.
    // npm and npx are small scripts instead of Node's links, since a link inside a signed app must not point outside it
    // and the packager's copy makes every link an absolute one.
    mkdirSync(join(dest, "bin"), { recursive: true });
    cpSync(join(unpacked, "bin", "node"), join(dest, "bin", "node"));
    cpSync(join(unpacked, "lib", "node_modules", "npm"), join(dest, "lib", "node_modules", "npm"), { recursive: true, verbatimSymlinks: true });
    cpSync(join(unpacked, "LICENSE"), join(dest, "LICENSE"));
    for (const tool of ["npm", "npx"]) {
      const script = join(dest, "bin", tool);
      writeFileSync(script, `#!/bin/sh\nhere="$(cd "$(dirname "$0")" && pwd)"\nexec "$here/node" "$here/../lib/node_modules/npm/bin/${tool}-cli.js" "$@"\n`);
      chmodSync(script, 0o755);
    }
  }
  rmSync(unpacked, { recursive: true, force: true });
  const links = findSymlinks(dest);
  if (links.length) throw new Error(`Node's files still hold links: ${links.join(", ")}`);
}

export async function stageFfmpeg(dest: string, platform = process.platform, arch = process.arch, nodeBin = process.execPath): Promise<void> {
  const cache = join(CACHE, `ffmpeg-${platform}-${arch}`);
  const exe = platform === "win32" ? ".exe" : "";
  const packages = [
    { pack: "ffmpeg-static", dir: join(cache, "node_modules", "ffmpeg-static"), name: "ffmpeg" },
    { pack: "@ffprobe-installer/ffprobe", dir: join(cache, "node_modules", "@ffprobe-installer", `${platform}-${arch}`), name: "ffprobe" },
  ];
  mkdirSync(cache, { recursive: true });
  if (packages.some((p) => !existsSync(join(p.dir, p.name + exe)))) {
    const scripts = [join(dirname(nodeBin), "node_modules/npm/bin/npm-cli.js"), join(dirname(nodeBin), "../lib/node_modules/npm/bin/npm-cli.js"),
      join(dirname(process.execPath), "../lib/node_modules/npm/bin/npm-cli.js"), join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js")];
    const cli = scripts.find(existsSync);
    const key = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
    execFileSync(cli ? nodeBin : platform === "win32" ? "npm.cmd" : "npm",
      [...(cli ? [cli] : []), "install", "--prefix", cache, "--no-audit", "--no-fund", "--loglevel=error", ...packages.map((p) => p.pack)],
      { stdio: "inherit", shell: !cli && platform === "win32", env: { ...process.env, [key]: [dirname(nodeBin), process.env[key]].join(delimiter) } });
  }
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  for (const p of packages) {
    const source = realpathSync(join(p.dir, p.name + exe));
    if (!statSync(source).isFile()) throw new Error(`Missing binary: ${source}`);
    const target = join(dest, p.name + exe);
    cpSync(source, target, { dereference: true });
    if (platform !== "win32") chmodSync(target, 0o755);
    for (const file of readdirSync(p.dir).filter((f) => /^(licen[cs]e|readme|copying)/i.test(f))) {
      if (statSync(join(p.dir, file)).isFile()) cpSync(realpathSync(join(p.dir, file)), join(dest, `${p.name}-${file}`));
    }
  }
  if (findSymlinks(dest).length) throw new Error("The bundled video tools still hold links.");
}

export function stageInstaller(dest: string): void {
  rmSync(dest, { recursive: true, force: true });
  cpSync(join(REPO, "install", "package", "lib"), dest, { recursive: true });
  // The library's .mjs files are modules whatever the folder they sit in.
  writeFileSync(join(dest, "package.json"), `${JSON.stringify({ type: "module" }, null, 2)}\n`);
}

/** The programs at the repo's last commit, as the archive the installer's library puts in place. */
export function stagePayload(dest: string): { version: string; commit: string } {
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  const git = (...args: string[]) => execFileSync("git", ["-C", REPO, ...args], { encoding: "utf8" }).trim();
  const commit = git("rev-parse", "--short=12", "HEAD");
  const version = (JSON.parse(git("show", "HEAD:package.json")) as { version: string }).version;
  git("archive", "--format=tar.gz", "--prefix=opensourcebook/", "-o", join(dest, "opensourcebook.tar.gz"), "HEAD", "--", ".", ...LEFT_OUT.map((dir) => `:(exclude)${dir}`));
  const info = { version, commit };
  writeFileSync(join(dest, "payload.json"), `${JSON.stringify(info, null, 2)}\n`);
  return info;
}

export async function stageAll(): Promise<void> {
  mkdirSync(RESOURCES, { recursive: true });
  await stageNode(join(RESOURCES, "node"));
  await stageFfmpeg(join(RESOURCES, "ffmpeg"), process.platform, process.arch, join(RESOURCES, "node", process.platform === "win32" ? "node.exe" : "bin/node"));
  cpSync(join(REPO, "install/site/icon-512.png"), join(RESOURCES, "icon.png"));
  stageInstaller(join(RESOURCES, "installer"));
  const payload = stagePayload(join(RESOURCES, "payload"));
  console.log(`Staged Node ${NODE_VERSION}, ffmpeg, ffprobe, the installer's library and Open Sourcebook ${payload.version} (${payload.commit}) in ${RESOURCES}`);
}

if (import.meta.main) await stageAll();
