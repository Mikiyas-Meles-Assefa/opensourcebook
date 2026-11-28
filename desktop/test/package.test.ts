import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { appRunScript, artifactName, buildIco, desktopEntry, FIRST_OPEN, FIRST_OPEN_LINUX, FIRST_OPEN_WIN, nsisScript } from "../scripts/package.ts";
import { findSymlinks, tarCommand } from "../scripts/resources.ts";

test("artifact names are stable across releases", () => {
  assert.equal(artifactName("darwin", "arm64"), "Open-Sourcebook-mac-arm64.dmg");
  assert.equal(artifactName("darwin", "x64"), "Open-Sourcebook-mac-x64.dmg");
  assert.equal(artifactName("win32", "x64"), "Open-Sourcebook-win-x64.exe");
  assert.equal(artifactName("linux", "x64"), "Open-Sourcebook-linux-x64.AppImage");
});

test("ICO directories point to bottom-up BMP images with aligned transparency masks", () => {
  const pixels = Buffer.from([1, 2, 3, 255, 4, 5, 6, 0]);
  const ico = buildIco([{ width: 1, height: 2, bgra: pixels }, { width: 256, height: 256, bgra: Buffer.alloc(256 * 256 * 4, 255) }]);
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 2);
  assert.equal(ico[6], 1);
  assert.equal(ico[22], 0);
  const start = ico.readUInt32LE(18);
  assert.equal(start, 38);
  assert.equal(ico.readUInt32LE(start), 40);
  assert.equal(ico.readInt32LE(start + 4), 1);
  assert.equal(ico.readInt32LE(start + 8), 4);
  assert.equal(ico.readUInt16LE(start + 14), 32);
  assert.deepEqual(ico.subarray(start + 40, start + 44), pixels.subarray(4));
  assert.equal(ico[start + 48], 128);
  assert.equal(ico.readUInt32LE(14), 56);
  assert.equal(ico.readUInt32LE(34), start + 56);
  assert.throws(() => buildIco([{ width: 32, height: 32, bgra: pixels }]));
});

test("Windows installer stays in the user's programs folder and preserves data", () => {
  const script = nsisScript({ productName: "Open Sourcebook", version: "0.2.0", appDir: "C:\\app$test", icon: "icon.ico", outFile: "out.exe", firstOpenFile: "first.txt" });
  assert.match(script, /RequestExecutionLevel user/);
  assert.match(script, /InstallDir "\$LOCALAPPDATA\\Programs\\Open Sourcebook"/);
  assert.match(script, /\/S and \/D=/);
  assert.match(script, /Open Sourcebook \(Beta\)/);
  assert.match(script, /app\$\$test/);
  assert.match(script, /WriteUninstaller/);
  // NSIS reads a /oname= whose name has spaces only when the whole switch is quoted.
  assert.match(script, /^File "\/oname=Open this first\.txt" "first\.txt"$/m);
  const uninstall = script.split('Section "Uninstall"')[1]!;
  assert.match(uninstall, /RMDir \/r "\$INSTDIR"/);
  assert.doesNotMatch(uninstall, /APPDATA|tools|projects/);
});

test("Linux entry handles restricted user namespaces and forwards arguments", () => {
  assert.match(appRunScript(), /apparmor_restrict_unprivileged_userns/);
  assert.match(appRunScript(), /unprivileged_userns_clone/);
  assert.match(appRunScript(), /set -- --no-sandbox "\$@"/);
  assert.match(appRunScript(), /exec "\$HERE\/usr\/bin\/opensourcebook" "\$@"/);
  assert.match(desktopEntry(), /Exec=opensourcebook %U/);
  assert.match(desktopEntry(), /Categories=Education;Utility;/);
  assert.match(FIRST_OPEN, /Open Anyway/);
  assert.match(FIRST_OPEN_WIN, /Windows protected your PC/);
  assert.match(FIRST_OPEN_WIN, /More info -> Run anyway/);
  assert.match(FIRST_OPEN_WIN, /%APPDATA%/);
  assert.match(FIRST_OPEN_LINUX, /chmod \+x/);
  assert.match(FIRST_OPEN_LINUX, /Beta/);
});

test("tar uses Windows' own tool when present; link scanning never follows links", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "osb-resources-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "System32"));
  writeFileSync(join(dir, "System32", "tar.exe"), "");
  assert.equal(tarCommand("win32", { SystemRoot: dir }), join(dir, "System32", "tar.exe"));
  assert.equal(tarCommand("win32", { windir: dir }), join(dir, "System32", "tar.exe"));
  assert.equal(tarCommand("linux", {}), "tar");
  assert.deepEqual(findSymlinks(dir), []);
  // A junction needs no Windows developer-mode privilege.
  symlinkSync(dir, join(dir, "loop"), process.platform === "win32" ? "junction" : "dir");
  assert.deepEqual(findSymlinks(dir), [join(dir, "loop")]);
});
