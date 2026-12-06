import assert from "node:assert/strict";
import { test } from "node:test";
import { Remembered } from "../src/agents/process.ts";

test("a failed or empty fetch is not remembered, and a good one after it is", async () => {
  const r = new Remembered<string[]>(60_000);
  assert.deepEqual(await r.get(async () => []), []);
  await assert.rejects(r.get(async () => { throw new Error("down"); }));
  assert.deepEqual(await r.get(async () => ["a", "b"]), ["a", "b"]);
  assert.deepEqual(await r.get(async () => ["never asked"]), ["a", "b"]);
});

test("a failed or empty fetch after a good one keeps the good list", async () => {
  let now = 0;
  const real = Date.now;
  Date.now = () => now;
  try {
    const r = new Remembered<string[]>(1000);
    assert.deepEqual(await r.get(async () => ["a"]), ["a"]);
    now = 2000;
    assert.deepEqual(await r.get(async () => []), ["a"]);
    assert.deepEqual(await r.get(async () => { throw new Error("down"); }), ["a"]);
    assert.deepEqual(await r.get(async () => ["b"]), ["b"]);
  } finally {
    Date.now = real;
  }
});
