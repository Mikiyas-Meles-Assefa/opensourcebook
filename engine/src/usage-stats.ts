/**
 * Usage statistics, for those who choose Share (setup's "Share usage statistics?" step, the one-time card, or the
 * switch in Settings). The one place a count leaves this computer: when a video is made or fails, one report goes to
 * the counter (install/counter, `POST /v1/usage`) with these fields and nothing else:
 *
 *   install    a random id made when the person chose Share, kept in `owner_settings`, dropped when they turn it off
 *   event      video_made or video_failed
 *   agent      the agent it was made with ("claude-code"), model ("opus") and style ("chalk"), as short names
 *   seconds    how long the making took
 *   errorCode  for a failure, its code ("timed_out"), never its message
 *   version    this copy's version, and os: mac, windows or linux
 *
 * Never a file, a source, a title, a brief or a prompt. Not chosen, or turned off: nothing is sent at all. A report
 * that cannot be sent is dropped: no retry, no queue, nothing about it logged.
 */
import { failureCodeOfJob } from "./jobs/failure-words";
import type { GenerationJob } from "./jobs/types";
import { agentPickOf } from "./engines/agent-fields";
import type { JsonValue } from "./studio/types";
import type { FetchLike } from "./types";

/** Whether the person chose to share: true or false once they answered; absent until then. */
export const USAGE_SHARE_KEY = "usage.share";
/** The random id reports carry while sharing is on. */
export const USAGE_INSTALL_KEY = "usage.install";
/** Where the reports go. */
export const COUNTER_USAGE_URL = "https://api.opensourcebook.app/v1/usage";
/** The job state key the output runner keeps the pick a thing was made on in (`OutputJobRunner`). */
export const MADE_ON_KEY = "madeOn";

/** Where the answer and the id are kept: `owner_settings` (StudioRepositories.ownerSettings), or a stand-in in tests. */
export interface UsageSettings {
  ownerSettings: { get(ownerId: string, key: string): Promise<JsonValue | undefined>; set(ownerId: string, key: string, value: JsonValue): Promise<void> };
}

/** Exactly the fields a report may hold; the counter refuses any other. */
export interface UsageReport {
  install: string;
  event: "video_made" | "video_failed";
  agent: string;
  model: string;
  style: string;
  seconds: number;
  errorCode?: string;
  version: string;
  os: "mac" | "windows" | "linux";
}

/** The answer kept: true or false, or null while the person has not answered. */
export async function usageSharing(repos: UsageSettings, ownerId: string): Promise<boolean | null> {
  const share = await repos.ownerSettings.get(ownerId, USAGE_SHARE_KEY);
  return typeof share === "boolean" ? share : null;
}

/** Keeps the answer. Share makes the random id when there is none; No thanks drops it, so a later Share starts a new one. */
export async function setUsageSharing(repos: UsageSettings, ownerId: string, share: boolean): Promise<void> {
  await repos.ownerSettings.set(ownerId, USAGE_SHARE_KEY, share);
  if (!share) {
    await repos.ownerSettings.set(ownerId, USAGE_INSTALL_KEY, null);
    return;
  }
  const kept = await repos.ownerSettings.get(ownerId, USAGE_INSTALL_KEY);
  if (typeof kept !== "string" || !INSTALL.test(kept)) await repos.ownerSettings.set(ownerId, USAGE_INSTALL_KEY, newInstallId());
}

/** 32 lowercase hex digits from the system's own random source. */
export function newInstallId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const INSTALL = /^[0-9a-f]{32}$/;
/** A version as the counter takes it: "0.3.1", "v0.3.1", "0.3.1-beta.2". */
const VERSION = /^v?\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[0-9A-Za-z.]{1,20})?$/;
/** The counter's rule for a short name: letters, digits and . _ - / :, starting with a letter or digit, at most 48. */
const NAME = /^[0-9A-Za-z][0-9A-Za-z._\-/:]{0,47}$/;

/** A short name the counter accepts, or `fallback`: anything else in it becomes "-". */
export function shortName(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value.trim().replace(/[^0-9A-Za-z._\-/:]/g, "-").replace(/^[^0-9A-Za-z]+/, "").slice(0, 48);
  return NAME.test(cleaned) ? cleaned : fallback;
}

/** The system as the counter names it; undefined for one it does not know (then nothing is sent). */
export function osName(platform: string | undefined): UsageReport["os"] | undefined {
  return platform === "darwin" ? "mac" : platform === "win32" ? "windows" : platform === "linux" ? "linux" : undefined;
}

const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** Whether a finished job is a video's making that counts: a made or failed video, not a scene made again or a review asked for after. */
export function eventOf(job: GenerationJob): UsageReport["event"] | undefined {
  if (job.kind !== "output" || job.type !== "video") return undefined;
  if (record(job.input).remakeOf !== undefined || record(job.input).reviewOf !== undefined) return undefined;
  if (job.status === "done") return "video_made";
  if ((job.status === "failed" && !job.retryable) || job.status === "dead") return "video_failed";
  return undefined;
}

/**
 * The report for a finished job, or undefined when it is not one that counts. The agent and model are the ones it
 * was made on when the maker said (`state.madeOn`), else the ones its settings picked, else "auto".
 */
export function reportOf(job: GenerationJob, at: { install: string; version: string; os: UsageReport["os"] }): UsageReport | undefined {
  const event = eventOf(job);
  if (!event) return undefined;
  const settings = record(record(job.input).settings);
  const madeOn = record(job.state[MADE_ON_KEY]);
  const picked = agentPickOf({ ...(typeof settings.agent === "string" ? { agent: settings.agent } : {}) });
  const started = Date.parse(job.startedAt ?? "");
  const finished = Date.parse(job.finishedAt ?? "");
  const seconds = Number.isFinite(started) && Number.isFinite(finished) ? Math.min(86_400, Math.max(0, Math.round((finished - started) / 1000))) : 0;
  const code = event === "video_failed" ? (failureCodeOfJob(job) ?? (job.status === "dead" ? "dead" : undefined)) : undefined;
  return {
    install: at.install,
    event,
    agent: shortName(madeOn.agent ?? picked.agent, "auto"),
    model: shortName(madeOn.model ?? picked.model, "auto"),
    style: shortName(settings.style, "auto"),
    seconds,
    ...(code ? { errorCode: shortName(code, "unknown") } : {}),
    version: at.version,
    os: at.os,
  };
}

export interface UsageReporterOptions {
  repos: UsageSettings;
  fetch: FetchLike;
  /** This copy's version ("0.3.1"). */
  version: string;
  /** `process.platform`. */
  platform: string | undefined;
  url?: string;
}

/** How many finished jobs it remembers having reported, so a repeated "finished" for one job is not counted twice. */
const REMEMBERED = 500;

/** Hears every finished job (the consumer's `onFinished`) and reports a made or failed video when sharing is on. */
export class UsageReporter {
  private readonly heard = new Set<string>();

  constructor(private readonly o: UsageReporterOptions) {}

  /** Never throws and never waits on the network for the caller: a report that fails is dropped. */
  onJobFinished(job: GenerationJob): Promise<void> {
    return this.report(job).catch(() => undefined);
  }

  private async report(job: GenerationJob): Promise<void> {
    if (!eventOf(job)) return;
    const os = osName(this.o.platform);
    if (!os || !VERSION.test(this.o.version)) return;
    const once = `${job.id}:${job.finishedAt ?? ""}`;
    if (this.heard.has(once)) return;
    this.heard.add(once);
    if (this.heard.size > REMEMBERED) this.heard.delete(this.heard.values().next().value as string);
    if ((await usageSharing(this.o.repos, job.ownerId)) !== true) return;
    const install = await this.o.repos.ownerSettings.get(job.ownerId, USAGE_INSTALL_KEY);
    if (typeof install !== "string" || !INSTALL.test(install)) return;
    const report = reportOf(job, { install, version: this.o.version, os });
    if (!report) return;
    await this.o.fetch(this.o.url ?? COUNTER_USAGE_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(10_000),
    });
  }
}
