/// <reference types="node" />
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { migrationFiles, openSqliteD1 } from "../../src/native/sqlite-d1";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("persistent sqlite D1", () => {
  it("applies migrations once and keeps rows across reopen", async () => {
    const dir = mkdtempSync(join(tmpdir(), "osb-d1-"));
    dirs.push(dir);
    const path = join(dir, "db.sqlite");
    const first = openSqliteD1(path);
    const names = migrationFiles();
    expect(names.length).toBeGreaterThan(5);
    const applied = await first.prepare("SELECT name FROM _migrations ORDER BY name").all<{ name: string }>();
    expect(applied.results.map((row) => row.name)).toEqual(names);

    await first.prepare("INSERT INTO projects (id, owner_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(
      "p1",
      "owner",
      "Hello",
      "2026-01-01T00:00:00.000Z",
      "2026-01-01T00:00:00.000Z",
    ).run();
    first.close();

    const second = openSqliteD1(path);
    const again = await second.prepare("SELECT name FROM _migrations ORDER BY name").all<{ name: string }>();
    expect(again.results.map((row) => row.name)).toEqual(names);
    const project = await second.prepare("SELECT title FROM projects WHERE id = ?").bind("p1").first<{ title: string }>();
    expect(project?.title).toBe("Hello");
    second.close();
  });

  it("runs a batch as one transaction", async () => {
    const dir = mkdtempSync(join(tmpdir(), "osb-d1-"));
    dirs.push(dir);
    const db = openSqliteD1(join(dir, "db.sqlite"));
    const a = db.prepare("INSERT INTO projects (id, owner_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(
      "a",
      "o",
      "A",
      "2026-01-01T00:00:00.000Z",
      "2026-01-01T00:00:00.000Z",
    );
    const b = db.prepare("INSERT INTO projects (id, owner_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(
      "b",
      "o",
      "B",
      "2026-01-01T00:00:00.000Z",
      "2026-01-01T00:00:00.000Z",
    );
    await db.batch!([a, b]);
    const rows = await db.prepare("SELECT id FROM projects ORDER BY id").all<{ id: string }>();
    expect(rows.results.map((row) => row.id)).toEqual(["a", "b"]);
    db.close();
  });
});
