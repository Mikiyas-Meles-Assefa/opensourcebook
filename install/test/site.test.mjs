import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import vm from 'node:vm';

const site = new URL('../site/', import.meta.url);
const html = await readFile(new URL('index.html', site), 'utf8');
const summary = await readFile(new URL('llms.txt', site), 'utf8');
const packaging = await readFile(new URL('../../desktop/scripts/package.ts', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const executable = scripts.filter(([, attrs]) => !/application\/ld\+json/i.test(attrs));
const plain = (markup) => markup.replace(/<[^>]*>/g, '').replaceAll('&amp;', '&');
const downloads = [...html.matchAll(/<a\b([^>]*\bdata-os="([^"]+)"[^>]*)>([\s\S]*?)<\/a>/g)];
const artifacts = {
  mac: 'Open-Sourcebook-mac-arm64.dmg',
  win: 'Open-Sourcebook-win-x64.exe',
  linux: 'Open-Sourcebook-linux-x64.AppImage',
};

test('all desktop downloads use release links, with Mac as the script-free default', () => {
  assert.equal(downloads.length, 3);
  for (const [os, artifact] of Object.entries(artifacts)) {
    const link = downloads.find(([, , platform]) => platform === os);
    assert.ok(link, os);
    const url = `https://github.com/Mikiyas-Meles-Assefa/opensourcebook/releases/latest/download/${artifact}`;
    assert.ok(link[1].includes(`href="${url}"`), os);
    assert.match(plain(link[3]), /Download for/);
    assert.doesNotMatch(link[1], /\bhidden\b|\bdisabled\b/);
    if (os !== 'mac') assert.match(link[3], /class="beta">Beta<\/span>/);
    assert.equal(/\brecommended\b/.test(link[1]), os === 'mac');
    assert.ok(summary.includes(url), `summary download for ${os}`);
  }
  assert.match(summary, /Mac desktop app works on Apple Silicon/);
  assert.match(summary, /Windows and Linux desktop builds are in beta/);
});

test('download filenames match the desktop packager for every offered system', () => {
  // Evaluate only the filename function: checking links needs no desktop dependencies or build.
  const source = packaging.match(/export function artifactName\([^]*?\n}/)?.[0];
  assert.ok(source, 'desktop packager declares artifactName');
  const javascript = source.replace('export ', '').replace(/: string/g, '');
  const artifactName = vm.runInNewContext(`(${javascript})`, { process: { platform: 'darwin', arch: 'arm64' } });
  for (const [os, platform, arch] of [['mac', 'darwin', 'arm64'], ['win', 'win32', 'x64'], ['linux', 'linux', 'x64']]) {
    assert.equal(artifacts[os], artifactName(platform, arch));
  }
});

test('unsigned first-open instructions are visible without scripts for every system', () => {
  const instructions = html.match(/<div class="first-open">([\s\S]*?)<\/dl>\s*<\/div>/)?.[1];
  assert.ok(instructions);
  assert.doesNotMatch(instructions, /\bhidden\b|<details\b/i);
  const text = plain(instructions);
  for (const phrase of ['unsigned', 'Apple could not verify', 'Done', 'System Settings',
    'Privacy & Security', 'Open Anyway', 'Windows protected your PC', 'More info', 'Run anyway', 'chmod +x']) {
    assert.ok(text.includes(phrase), phrase);
  }
});

test('one-line commands, choices, code field and Copy remain available', () => {
  for (const command of ['curl -fsSL https://opensourcebook.app/install | sh',
    'irm https://opensourcebook.app/install.ps1 | iex']) {
    assert.ok(html.includes(command));
    assert.ok(summary.includes(command));
  }
  for (const label of ['Mac and Linux', 'Windows', 'Ask your agent']) {
    assert.ok(html.includes(`>${label}</button>`));
  }
  assert.match(html, /class="field"/);
  assert.match(html, /class="copy-label">Copy<\/span>/);
});

test('every local href, src and video poster resolves to a site file', async () => {
  let checked = 0;
  for (const [, path] of html.matchAll(/\b(?:href|src|poster)="(\/[^"?#]*)(?:[?#][^"]*)?"/g)) {
    if (path === '/') continue;
    assert.ok(!path.startsWith('//'), `external resource: ${path}`);
    // /llms.txt is served directly from site/, like the other static files.
    assert.ok((await stat(new URL(`.${path}`, site))).isFile(), path);
    checked++;
  }
  assert.ok(checked > 10);
});

test('all inline JavaScript and structured data parse', () => {
  assert.ok(executable.length > 0);
  assert.equal(scripts.length - executable.length, 1);
  for (const [, attrs, source] of scripts) {
    if (/application\/ld\+json/i.test(attrs)) {
      assert.equal(JSON.parse(source)['@type'], 'SoftwareApplication');
    } else {
      assert.doesNotThrow(() => new vm.Script(source));
    }
  }
});

test('page requests only its own assets and has no inline event attributes', () => {
  const tags = html.match(/<[a-z][^>]*>/gi) ?? [];
  for (const tag of tags) {
    assert.doesNotMatch(tag, /\son[a-z]+\s*=/i, tag);
    assert.doesNotMatch(tag, /\b(?:src|poster|srcset)\s*=\s*["']?\s*(?:https?:|\/\/)/i, tag);
    if (/^<link\b/i.test(tag) && !/rel="(?:canonical|alternate)"/i.test(tag)) {
      assert.doesNotMatch(tag, /\bhref\s*=\s*["']?\s*(?:https?:|\/\/)/i, tag);
    }
  }
  assert.doesNotMatch(html, /@import\b|url\(\s*["']?\s*(?:https?:|\/\/)/i);
});

// Run the actual page script with just its browser APIs supplied. This checks that
// download highlighting does not interrupt the install controls or the animation.
function runPage(navigator = {}) {
  const element = (dataset = {}) => {
    const classes = new Set();
    const listeners = {};
    return {
      dataset, listeners, textContent: '', hidden: false, attributes: {},
      classList: {
        add(name) { classes.add(name); },
        contains(name) { return classes.has(name); },
        toggle(name, on) { if (on) classes.add(name); else classes.delete(name); },
      },
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(name, fn) { listeners[name] = fn; },
      play() { this.playing = true; return Promise.resolve(); },
      pause() { this.playing = false; },
    };
  };
  const links = ['mac', 'win', 'linux'].map((os) => element({ os }));
  const choices = ['unix', 'win', 'agent'].map((pick) => element({ pick }));
  const texts = ['unix', 'win', 'agent', 'terminal', 'agent'].map((value) => element({ for: value }));
  texts[0].textContent = 'curl -fsSL https://opensourcebook.app/install | sh';
  texts[1].textContent = 'irm https://opensourcebook.app/install.ps1 | iex';
  texts[2].textContent = 'Install Open Sourcebook for me.';
  const screens = [element({ cap: 'First screen' }), element({ cap: 'Next screen' })];
  const reels = [element({ name: 'Chalkboard' }), element({ name: 'Blueprint' })];
  const single = Object.fromEntries(['.copy', '.copy-label', '.screen-cap', '.clip-style', '.style-name', '.stage']
    .map((selector) => [selector, element()]));
  const groups = { '.download': links, '.choice': choices, '[data-for]': texts, '.screen': screens, '.reel': reels };
  const intervals = [];
  let copied;
  vm.runInNewContext(executable.map(([, , source]) => source).join('\n'), {
    document: {
      documentElement: element(), hidden: false,
      querySelectorAll: (selector) => { assert.ok(groups[selector], selector); return groups[selector]; },
      querySelector: (selector) => single[selector] ?? texts.find((t) => selector === `[data-for="${t.dataset.for}"]`),
    },
    navigator: { ...navigator, clipboard: { writeText(text) { copied = text; return Promise.resolve(); } } },
    window: { matchMedia: () => ({ matches: false }) },
    setInterval(fn) { intervals.push(fn); }, setTimeout() {}, clearTimeout() {},
  });
  return { links, choices, texts, single, screens, reels, intervals, copied: () => copied };
}

for (const [name, navigator, expected] of [
  ['Mac', { platform: 'MacIntel' }, 'mac'],
  ['Windows', { platform: 'Win32' }, 'win'],
  ['Linux', { platform: 'Linux x86_64' }, 'linux'],
  ['modern platform', { userAgentData: { platform: 'Windows' }, platform: 'MacIntel' }, 'win'],
  ['user agent fallback', { userAgent: 'Windows NT 10.0' }, 'win'],
  ['unknown', { platform: 'Unknown' }, 'mac'],
  ['missing', {}, 'mac'],
]) {
  test(`platform highlighting and install controls work for ${name}`, async () => {
    const page = runPage(navigator);
    assert.deepEqual(page.links.filter((link) => link.classList.contains('recommended')).map((link) => link.dataset.os), [expected]);
    assert.equal(page.choices.find((choice) => choice.attributes['aria-pressed'] === 'true').dataset.pick, expected === 'win' ? 'win' : 'unix');
    for (const [i, choice] of page.choices.entries()) {
      choice.listeners.click();
      assert.equal(page.texts[i].hidden, false);
      page.single['.copy'].listeners.click();
      await Promise.resolve();
      assert.equal(page.copied(), page.texts[i].textContent);
      assert.equal(page.single['.copy-label'].textContent, 'Copied');
    }
    assert.equal(page.reels[0].playing, true);
    page.single['.stage'].listeners.mouseenter();
    page.intervals.forEach((tick) => tick());
    assert.equal(page.reels[0].playing, true);
    page.single['.stage'].listeners.mouseleave();
    page.intervals.forEach((tick) => tick());
    assert.equal(page.reels[1].playing, true);
    assert.equal(page.single['.screen-cap'].textContent, 'Next screen');
  });
}
