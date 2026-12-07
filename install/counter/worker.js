// The counter at api.opensourcebook.app: the newest version for the app's update check, and plain counts of how
// the app is used, for those who turn usage counts on. It never reads, logs or stores the address a request comes
// from, and keeps no text beyond the short fields listed in USAGE_FIELDS.
//
//   GET  /v1/latest?v=<version>&os=<mac|windows|linux>   the newest release, in GitHub's own shape; counts (day, version, os)
//   POST /v1/usage                                       one made or failed video; counts it by day and its fields
//
// The handlers take their storage and fetch as arguments, so the tests run them in Node without Cloudflare.

export const REPO = "Mikiyas-Meles-Assefa/opensourcebook";
export const OSES = ["mac", "windows", "linux"];
export const EVENTS = ["video_made", "video_failed"];
export const MAX_BODY = 2048;
export const CACHE_SECONDS = 3600;

/** A version as the app sends it: "0.3.1", "v0.3.1", "0.3.1-beta.2". Anything else counts as "other". */
const VERSION = /^v?\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[0-9A-Za-z.]{1,20})?$/;
/** A short name: an agent ("claude-code"), a model ("opus-4.5"), a style, an error code. Letters, digits and . _ - / : only. */
const NAME = /^[0-9A-Za-z][0-9A-Za-z._\-/:]{0,47}$/;
/** The install id: a random id the app made once, 16 to 64 hex digits or a UUID. Never anything about the person. */
const INSTALL = /^(?:[0-9a-f]{16,64}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/** Every field a usage report may have. Any other field, or a field of the wrong kind, refuses the whole report. */
export const USAGE_FIELDS = {
  install: { required: true, check: (v) => typeof v === "string" && INSTALL.test(v) },
  event: { required: true, check: (v) => EVENTS.includes(v) },
  agent: { required: true, check: (v) => typeof v === "string" && NAME.test(v) },
  model: { required: true, check: (v) => typeof v === "string" && NAME.test(v) },
  style: { required: true, check: (v) => typeof v === "string" && NAME.test(v) },
  seconds: { required: true, check: (v) => Number.isFinite(v) && v >= 0 && v <= 86_400 },
  errorCode: { required: false, check: (v) => typeof v === "string" && NAME.test(v) },
  version: { required: true, check: (v) => typeof v === "string" && VERSION.test(v) },
  os: { required: true, check: (v) => OSES.includes(v) },
};

const json = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });

/** Today in UTC as YYYY-MM-DD. */
export const dayOf = (now = new Date()) => now.toISOString().slice(0, 10);

/** The fields of GitHub's latest release that the app reads (desktop/src/update.ts releaseFrom), and nothing else. */
export function slimRelease(answer) {
  if (!answer || typeof answer !== "object" || typeof answer.tag_name !== "string") return undefined;
  const text = (v) => (typeof v === "string" ? v : null);
  const assets = Array.isArray(answer.assets)
    ? answer.assets
        .filter((a) => a && typeof a.name === "string" && typeof a.browser_download_url === "string")
        .map((a) => ({ name: a.name, browser_download_url: a.browser_download_url, size: typeof a.size === "number" ? a.size : null }))
    : [];
  return {
    tag_name: answer.tag_name,
    name: text(answer.name),
    body: text(answer.body),
    html_url: text(answer.html_url),
    tarball_url: text(answer.tarball_url),
    published_at: text(answer.published_at),
    draft: Boolean(answer.draft),
    prerelease: Boolean(answer.prerelease),
    assets,
  };
}

/**
 * The newest release, from the cache when it is under an hour old, else from GitHub. A cache is anything with
 * get(key) -> string|null and put(key, string, {expirationTtl}) (a KV namespace, or a Map-backed stand-in in tests);
 * without one, GitHub is asked every time. When GitHub fails, an older cached copy is used if there is one.
 */
export async function latestRelease({ cache, fetchImpl = fetch, now = Date.now(), repo = REPO, token }) {
  const cached = cache ? await cache.get("latest") : null;
  const parsed = cached ? safeParse(cached) : undefined;
  if (parsed && now - parsed.at < CACHE_SECONDS * 1000) return parsed.release;
  try {
    const headers = { accept: "application/vnd.github+json", "user-agent": "opensourcebook-counter" };
    if (token) headers.authorization = `Bearer ${token}`;
    const answer = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, { headers });
    if (answer.status === 404) return null;
    if (!answer.ok) return parsed?.release ?? undefined;
    const release = slimRelease(await answer.json());
    if (!release) return parsed?.release ?? undefined;
    // Kept a day, so a GitHub outage still has an answer; fresh for an hour.
    if (cache) await cache.put("latest", JSON.stringify({ at: now, release }), { expirationTtl: 86_400 });
    return release;
  } catch {
    return parsed?.release ?? undefined;
  }
}

function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** GET /v1/latest: counts (day, version, os), then answers with the newest release. */
export async function handleLatest(request, env, { fetchImpl = fetch, now = new Date() } = {}) {
  const url = new URL(request.url);
  const v = url.searchParams.get("v") ?? "";
  const os = url.searchParams.get("os") ?? "";
  const version = VERSION.test(v) ? v.replace(/^v/, "") : "other";
  const system = OSES.includes(os) ? os : "other";
  if (env.DB) {
    await env.DB.prepare(
      "INSERT INTO checks (day, version, os, count) VALUES (?1, ?2, ?3, 1) ON CONFLICT (day, version, os) DO UPDATE SET count = count + 1",
    )
      .bind(dayOf(now), version, system)
      .run();
  }
  const release = await latestRelease({ cache: env.CACHE, fetchImpl, now: now.getTime(), repo: env.REPO || REPO, token: env.GITHUB_TOKEN });
  if (release === null) return json(404, { error: "no_release" });
  if (!release) return json(502, { error: "github_unavailable" });
  return json(200, release, { "cache-control": "public, max-age=300" });
}

/** The report as known fields only, or the reason it is refused. */
export function parseUsage(text) {
  if (typeof text !== "string" || text.length > MAX_BODY) return { error: "too_large" };
  const body = safeParse(text);
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "not_json_object" };
  for (const key of Object.keys(body)) if (!Object.hasOwn(USAGE_FIELDS, key)) return { error: `unknown_field:${key.slice(0, 32)}` };
  for (const [key, rule] of Object.entries(USAGE_FIELDS)) {
    if (!(key in body)) {
      if (rule.required) return { error: `missing_field:${key}` };
      continue;
    }
    if (!rule.check(body[key])) return { error: `bad_field:${key}` };
  }
  if (body.event === "video_made" && "errorCode" in body) return { error: "bad_field:errorCode" };
  return {
    usage: {
      install: body.install,
      event: body.event,
      agent: body.agent,
      model: body.model,
      style: body.style,
      seconds: Math.round(body.seconds),
      errorCode: body.errorCode ?? "",
      version: body.version.replace(/^v/, ""),
      os: body.os,
    },
  };
}

/** POST /v1/usage: adds one to the day's count for these fields, and notes the install as seen that day. */
export async function handleUsage(request, env, { now = new Date() } = {}) {
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) return json(415, { error: "json_only" });
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY) return json(413, { error: "too_large" });
  const text = await readCapped(request, MAX_BODY);
  if (text === undefined) return json(413, { error: "too_large" });
  const { usage, error } = parseUsage(text);
  if (error) return json(400, { error });
  if (!env.DB) return json(503, { error: "no_storage" });
  const day = dayOf(now);
  const u = usage;
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO usage (day, event, agent, model, style, error_code, version, os, count, seconds)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, ?9)
       ON CONFLICT (day, event, agent, model, style, error_code, version, os)
       DO UPDATE SET count = count + 1, seconds = seconds + ?9`,
    ).bind(day, u.event, u.agent, u.model, u.style, u.errorCode, u.version, u.os, u.seconds),
    env.DB.prepare("INSERT OR IGNORE INTO installs (day, install) VALUES (?1, ?2)").bind(day, u.install),
  ]);
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}

/** The body as text, or undefined when it runs past `limit` bytes (a missing or false Content-Length is not trusted). */
async function readCapped(request, limit) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

/** The whole Worker: two routes, everything else 404. No CORS: the app asks from Node, not from a web page. */
export async function handle(request, env, options = {}) {
  const { pathname } = new URL(request.url);
  if (pathname === "/v1/latest") {
    if (request.method !== "GET" && request.method !== "HEAD") return json(405, { error: "method" }, { allow: "GET, HEAD" });
    return handleLatest(request, env, options);
  }
  if (pathname === "/v1/usage") {
    if (request.method !== "POST") return json(405, { error: "method" }, { allow: "POST" });
    return handleUsage(request, env, options);
  }
  return json(404, { error: "not_found" });
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch {
      // Nothing about the request is logged, on purpose.
      return json(500, { error: "failed" });
    }
  },
};
