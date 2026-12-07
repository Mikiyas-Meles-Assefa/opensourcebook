/**
 * A copy of a project (engine/docs/api.md, "Duplicating a project"): a new project named "<title> (copy)" with the
 * same sources, each its own row and, for an uploaded file, its own copy of the file, so changing or deleting either
 * project leaves the other as it was. What was read from a source is kept once by its content and shared, as it is
 * for the same file added twice. With `chats`, its chats come too, with their messages and what the agent did in
 * them; otherwise the copy starts with none. Plans and what was made stay with the original.
 */
import { uploadKeyForId } from "../uploads";
import type { R2BucketLike } from "../types";
import type { StudioRepositories } from "./repositories";
import type { Row } from "./repositories/project-rows";

export interface DuplicateDeps {
  repos: StudioRepositories;
  bucket?: R2BucketLike;
  now?: () => string;
  newId?: () => string;
}

export interface Duplicated {
  projectId: string;
  title: string;
  sources: number;
  chats: number;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const CHAT_TABLES = ["sessions", "messages", "agent_turns", "agent_steps"] as const;

/** Copies the project; the caller checked the owner. */
export async function duplicateProject(deps: DuplicateDeps, projectId: string, options: { chats: boolean }): Promise<Duplicated> {
  const newId = deps.newId ?? (() => crypto.randomUUID());
  const now = deps.now?.() ?? new Date().toISOString();
  const tables = await deps.repos.projectRows.rowsOf(projectId);
  const original = tables.projects?.[0];
  if (!original) throw new Error(`No project ${projectId}`);
  // A source the person removed stays only while a reply cites it: copied with the chats, else left behind.
  const sources = (tables.sources ?? []).filter((row) => options.chats || row.removed_at === null || row.removed_at === undefined);
  const chats = options.chats ? Object.fromEntries(CHAT_TABLES.map((table) => [table, tables[table] ?? []])) : {};

  const map = new Map<string, string>();
  map.set(projectId.toLowerCase(), newId());
  for (const row of [...sources, ...Object.values(chats).flat()]) map.set(String(row.id).toLowerCase(), newId());
  // Each uploaded file gets its own copy, so deleting one project never takes the other's file.
  const uploads = [...new Set(sources.flatMap((row) => (typeof row.upload_id === "string" && row.upload_id ? [row.upload_id] : [])))];
  if (deps.bucket) {
    for (const upload of uploads) {
      const object = await deps.bucket.get(uploadKeyForId(upload));
      if (!object) continue;
      const copy = newId();
      await deps.bucket.put(uploadKeyForId(copy), await object.arrayBuffer(), {
        ...(object.httpMetadata?.contentType ? { httpMetadata: { contentType: object.httpMetadata.contentType } } : {}),
        ...(object.customMetadata ? { customMetadata: object.customMetadata } : {}),
      });
      map.set(upload.toLowerCase(), copy);
    }
  }
  const remap = (value: string | number | null): string | number | null => (typeof value === "string" ? value.replace(UUID, (id) => map.get(id.toLowerCase()) ?? id) : value);
  const copied = (rows: Row[]): Row[] => rows.map((row) => Object.fromEntries(Object.entries(row).map(([column, value]) => [column, remap(value)])));

  const project: Row = {
    ...copied([original])[0]!,
    title: `${String(original.title)} (copy)`.slice(0, 200),
    created_at: now,
    updated_at: now,
    archived_at: null,
    // The copy is its own project: not linked to the original's folder, and its own folder in the library.
    folder_path: null,
    folder_checked_at: null,
    library_name: null,
  };
  const sessions = copied(chats.sessions ?? []).map((row) => ({ ...row, busy_since: null }));
  const turns = copied(chats.agent_turns ?? []).map((row) => (row.state === "running" ? { ...row, state: "stopped" } : row));
  await deps.repos.projectRows.insert([
    { table: "projects", rows: [project] },
    { table: "sources", rows: copied(sources) },
    { table: "sessions", rows: sessions },
    { table: "messages", rows: copied(chats.messages ?? []) },
    { table: "agent_turns", rows: turns },
    { table: "agent_steps", rows: copied(chats.agent_steps ?? []) },
  ]);
  return {
    projectId: String(project.id),
    title: String(project.title),
    sources: sources.filter((row) => row.removed_at === null || row.removed_at === undefined).length,
    chats: sessions.length,
  };
}
