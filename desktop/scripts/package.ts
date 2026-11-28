import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, cpSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { packager } from "@electron/packager";
import { DESKTOP, REPO, RESOURCES, stageAll } from "./resources.ts";

const OUT = join(DESKTOP, "out");
const run = (command: string, args: string[]) => execFileSync(command, args, { stdio: "inherit" });

/** The words in the disk image beside the app: how to open it the first time. */
export const FIRST_OPEN = `Open Sourcebook: the first time you open it

1. Drag Open Sourcebook into the Applications folder.
2. Open it. Your Mac says it cannot check it, because Open Sourcebook is not signed with a paid Apple certificate. Click Done (or OK).
3. Open System Settings, then Privacy & Security. Scroll down to the line about Open Sourcebook and click Open Anyway, then confirm.

You do this once. After that it opens like any other app.

The first start sets everything up and takes a few minutes; later starts take seconds. Your projects are kept in
~/Library/Application Support/Open Sourcebook, which updating or replacing the app never touches.
`;

function icon(): string {
  const set = join(OUT, "icon.iconset");
  rmSync(set, { recursive: true, force: true });
  mkdirSync(set, { recursive: true });
  const source = join(REPO, "install", "site", "icon-512.png");
  for (const size of [16, 32, 128, 256, 512]) {
    run("sips", ["-z", String(size), String(size), source, "--out", join(set, `icon_${size}x${size}.png`)]);
    if (size <= 256) run("sips", ["-z", String(size * 2), String(size * 2), source, "--out", join(set, `icon_${size}x${size}@2x.png`)]);
  }
  const file = join(OUT, "icon.icns");
  run("iconutil", ["-c", "icns", set, "-o", file]);
  rmSync(set, { recursive: true, force: true });
  return file;
}

async function macMain(): Promise<void> {
  const own = JSON.parse(readFileSync(join(DESKTOP, "package.json"), "utf8")) as { version: string; productName: string };
  compile();
  await stageAll();
  mkdirSync(OUT, { recursive: true });
  const arch = process.arch === "arm64" ? "arm64" : "x64";
  const [appDir] = await packager({
    dir: DESKTOP,
    out: join(OUT, "app"),
    overwrite: true,
    platform: "darwin",
    arch,
    name: own.productName,
    appBundleId: "app.opensourcebook.desktop",
    appCategoryType: "public.app-category.education",
    appVersion: own.version,
    icon: icon(),
    asar: true,
    prune: true,
    extraResource: ["node", "ffmpeg", "installer", "payload", "icon.png"].map((dir) => join(RESOURCES, dir)),
    // Only the built main process, the page and package.json go in the app.
    ignore: [/^\/(src|test|scripts|out|\.cache)(\/|$)/, /^\/tsconfig.*\.json$/, /^\/README\.md$/, /^\/\.gitignore$/],
  });
  if (!appDir) throw new Error("The packager made no app.");
  const app = join(appDir, `${own.productName}.app`);
  run("codesign", ["--force", "--deep", "--sign", "-", app]);
  run("codesign", ["--verify", "--deep", "--strict", app]);

  const stage = join(OUT, "dmg");
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  cpSync(app, join(stage, `${own.productName}.app`), { recursive: true, verbatimSymlinks: true });
  symlinkSync("/Applications", join(stage, "Applications"));
  writeFileSync(join(stage, "Open this first.txt"), FIRST_OPEN);
  const dmg = join(OUT, artifactName("darwin", arch));
  rmSync(dmg, { force: true });
  run("hdiutil", ["create", "-volname", own.productName, "-srcfolder", stage, "-ov", "-format", "UDZO", "-fs", "HFS+", dmg]);
  rmSync(stage, { recursive: true, force: true });
  console.log(`Made ${app}\nMade ${dmg} (${Math.round(statSync(dmg).size / 1e6)} MB)`);
}



export function artifactName(platform = process.platform, arch: string = process.arch): string {
  if (platform === "darwin") return `Open-Sourcebook-mac-${arch}.dmg`;
  if (platform === "win32") return `Open-Sourcebook-win-${arch}.exe`;
  if (platform === "linux") return `Open-Sourcebook-linux-${arch}.AppImage`;
  throw new Error(`Unsupported system: ${platform}`);
}

/** BMP images in ICO use doubled heights and rows stored from bottom to top. */
export function buildIco(entries: Array<{ width: number; height: number; bgra: Buffer }>): Buffer {
  if (!entries.length || entries.length > 65535) throw new Error("An icon needs images.");
  const header = Buffer.alloc(6 + entries.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = header.length;
  const images = entries.map(({ width, height, bgra }, i) => {
    if (![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 256) || bgra.length !== width * height * 4) throw new Error("Invalid icon image.");
    const maskRow = Math.ceil(width / 32) * 4;
    const bmp = Buffer.alloc(40 + bgra.length + maskRow * height);
    bmp.writeUInt32LE(40, 0);
    bmp.writeInt32LE(width, 4);
    bmp.writeInt32LE(height * 2, 8);
    bmp.writeUInt16LE(1, 12);
    bmp.writeUInt16LE(32, 14);
    bmp.writeUInt32LE(bgra.length + maskRow * height, 20);
    for (let y = 0; y < height; y++) {
      const row = height - 1 - y;
      bgra.copy(bmp, 40 + row * width * 4, y * width * 4, (y + 1) * width * 4);
      for (let x = 0; x < width; x++) if (bgra[(y * width + x) * 4 + 3] === 0) bmp[40 + bgra.length + row * maskRow + (x >> 3)]! |= 0x80 >> (x % 8);
    }
    const d = 6 + i * 16;
    header[d] = width === 256 ? 0 : width;
    header[d + 1] = height === 256 ? 0 : height;
    header.writeUInt16LE(1, d + 4);
    header.writeUInt16LE(32, d + 6);
    header.writeUInt32LE(bmp.length, d + 8);
    header.writeUInt32LE(offset, d + 12);
    offset += bmp.length;
    return bmp;
  });
  return Buffer.concat([header, ...images]);
}

export const FIRST_OPEN_WIN = `Open Sourcebook for Windows (Beta)

If SmartScreen says "Windows protected your PC", choose More info -> Run anyway.
This unsigned beta installs for your account. The first start takes a few minutes.
Your projects stay in %APPDATA%\\Open Sourcebook when you update or uninstall.
`;
export const FIRST_OPEN_LINUX = `Open Sourcebook for Linux (Beta)

Make the download executable with chmod +x Open-Sourcebook-linux-*.AppImage, then open it.
This is an unsigned beta. The first start takes a few minutes.
Your projects stay in ~/.local/share/Open Sourcebook (or $XDG_DATA_HOME/Open Sourcebook).
`;

const nsisQuote = (s: string) => s.replace(/\$/g, "$$$$").replace(/"/g, '$\\"').replace(/\r?\n/g, "$\\n");
export function nsisScript(o: { productName: string; version: string; appDir: string; icon: string; outFile: string; firstOpenFile: string }): string {
  const q = nsisQuote;
  return `Unicode true
Name "${q(o.productName)} (Beta)"
OutFile "${q(o.outFile)}"
Icon "${q(o.icon)}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\\Programs\\Open Sourcebook"
; NSIS supports /S and /D= through its standard command line.
SilentInstall normal
SetCompressor /SOLID lzma
Section
SetShellVarContext current
SetOutPath "$INSTDIR"
File /r "${q(o.appDir)}\\*"
File /oname="Open this first.txt" "${q(o.firstOpenFile)}"
CreateShortcut "$SMPROGRAMS\\Open Sourcebook.lnk" "$INSTDIR\\Open Sourcebook.exe"
CreateShortcut "$DESKTOP\\Open Sourcebook.lnk" "$INSTDIR\\Open Sourcebook.exe"
WriteUninstaller "$INSTDIR\\Uninstall.exe"
WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OpenSourcebook" "DisplayName" "Open Sourcebook (Beta)"
WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OpenSourcebook" "DisplayVersion" "${q(o.version)}"
WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OpenSourcebook" "UninstallString" '$\\"$INSTDIR\\Uninstall.exe$\\"'
WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OpenSourcebook" "QuietUninstallString" '$\\"$INSTDIR\\Uninstall.exe$\\" /S'
SectionEnd
Section "Uninstall"
SetShellVarContext current
Delete "$SMPROGRAMS\\Open Sourcebook.lnk"
Delete "$DESKTOP\\Open Sourcebook.lnk"
DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OpenSourcebook"
RMDir /r "$INSTDIR"
SectionEnd
`;
}

export function appRunScript(): string {
  return `#!/bin/sh
HERE="$(dirname "$(readlink -f "$0")")"
if [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null)" = "1" ] || [ "$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null)" = "0" ]; then
  set -- --no-sandbox "$@"
fi
exec "$HERE/usr/bin/opensourcebook" "$@"
`;
}
export function desktopEntry(): string {
  return `[Desktop Entry]
Name=Open Sourcebook
Exec=opensourcebook %U
Icon=opensourcebook
Type=Application
Categories=Education;Utility;
Comment=Understand what you have to read. Explain what you know (Beta)
`;
}

function compile(): void {
  execFileSync(process.execPath, [join(DESKTOP, "node_modules/typescript/bin/tsc"), "-p", join(DESKTOP, "tsconfig.build.json")], { stdio: "inherit" });
}

async function main(): Promise<void> {
  if (process.platform === "darwin") await macMain();
  else {
    if (process.platform !== "win32" && process.platform !== "linux") throw new Error("Unsupported system.");
    compile();
    await stageAll();
    const own = JSON.parse(readFileSync(join(DESKTOP, "package.json"), "utf8")) as { version: string; productName: string };
    const arch = process.arch === "arm64" ? "arm64" : "x64";
    const png = join(REPO, "install/site/icon-512.png");
    let appIcon = png;
    if (process.platform === "win32") {
      appIcon = join(OUT, "icon.ico");
      const ffmpeg = join(RESOURCES, "ffmpeg", "ffmpeg.exe");
      writeFileSync(appIcon, buildIco([16, 32, 48, 64, 128, 256].map((size) => ({
        width: size, height: size,
        bgra: execFileSync(ffmpeg, ["-v", "error", "-i", png, "-vf", `scale=${size}:${size}`, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "bgra", "pipe:1"], { maxBuffer: 1024 * 1024 }),
      }))));
    }
    const [appDir] = await packager({
      dir: DESKTOP, out: join(OUT, "app"), overwrite: true, platform: process.platform, arch, name: own.productName,
      appVersion: own.version, icon: appIcon, asar: true, prune: true,
      ...(process.platform === "linux" ? { executableName: "opensourcebook" } : { win32metadata: { ProductName: own.productName, FileDescription: own.productName } }),
      extraResource: ["node", "ffmpeg", "installer", "payload", "icon.png"].map((dir) => join(RESOURCES, dir)),
      ignore: [/^\/(src|test|scripts|out|\.cache)(\/|$)/, /^\/tsconfig.*\.json$/, /^\/README\.md$/, /^\/\.gitignore$/],
    });
    if (!appDir) throw new Error("The packager made no app.");
    const artifact = join(OUT, artifactName());
    rmSync(artifact, { force: true });
    if (process.platform === "win32") {
      const first = join(OUT, "Open this first.txt");
      writeFileSync(first, FIRST_OPEN_WIN);
      const script = join(OUT, "installer.nsi");
      writeFileSync(script, nsisScript({ ...own, appDir, icon: appIcon, outFile: artifact, firstOpenFile: first }));
      const nsis = ["C:\\Program Files (x86)\\NSIS\\makensis.exe", "C:\\Program Files\\NSIS\\makensis.exe"].find(existsSync) ?? "makensis";
      run(nsis, [script]);
    } else {
      const appDirImage = join(OUT, "Open-Sourcebook.AppDir");
      rmSync(appDirImage, { recursive: true, force: true });
      mkdirSync(join(appDirImage, "usr"), { recursive: true });
      cpSync(appDir, join(appDirImage, "usr/bin"), { recursive: true, verbatimSymlinks: true });
      writeFileSync(join(appDirImage, "AppRun"), appRunScript(), { mode: 0o755 });
      writeFileSync(join(appDirImage, "opensourcebook.desktop"), desktopEntry());
      writeFileSync(join(appDirImage, "Open this first.txt"), FIRST_OPEN_LINUX);
      cpSync(png, join(appDirImage, "opensourcebook.png"));
      cpSync(png, join(appDirImage, ".DirIcon"));
      const toolArch = arch === "arm64" ? "aarch64" : "x86_64";
      let tool = "appimagetool";
      try { execFileSync(tool, ["--version"], { stdio: "ignore" }); }
      catch {
        tool = join(DESKTOP, ".cache", `appimagetool-${toolArch}.AppImage`);
        if (!existsSync(tool)) {
          const response = await fetch(`https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-${toolArch}.AppImage`);
          if (!response.ok) throw new Error(`appimagetool download: ${response.status}`);
          writeFileSync(tool, Buffer.from(await response.arrayBuffer()), { mode: 0o755 });
        }
        chmodSync(tool, 0o755);
      }
      execFileSync(tool, [appDirImage, artifact], { stdio: "inherit", env: { ...process.env, APPIMAGE_EXTRACT_AND_RUN: "1", ARCH: toolArch } });
      chmodSync(artifact, 0o755);
    }
  }
  cpSync(join(RESOURCES, "payload/opensourcebook.tar.gz"), join(OUT, "opensourcebook-app.tar.gz"));
}

if (import.meta.main) await main();
