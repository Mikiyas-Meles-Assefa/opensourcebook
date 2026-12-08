import { sampleProviders } from "../test/fakeEngine";
import { newChatStart, pickToKeep } from "./providers";

test("a pick is kept as its agent and model, with an effort only its agent takes", () => {
  expect(pickToKeep(sampleProviders, "agent:zeta:z-big", "high")).toEqual({ agent: "zeta", model: "z-big", effort: "high" });
  expect(pickToKeep(sampleProviders, "agent:alpha:a-one", "high")).toEqual({ agent: "alpha", model: "a-one", effort: null });
  // The agent with its own default model keeps no model.
  expect(pickToKeep(sampleProviders, "agent:zeta", undefined)).toEqual({ agent: "zeta", model: null, effort: null });
  expect(pickToKeep(sampleProviders, "agent:nobody:x", "low")).toBeUndefined();
});

test("a new chat starts on the last pick only with no default, and only while it can answer", () => {
  const last = { agent: "zeta", model: "z-big", effort: "high" };
  expect(newChatStart({ ...sampleProviders, picks: { "chat.last": last } })).toEqual({ pick: "agent:zeta:z-big", effort: "high" });
  expect(newChatStart({ ...sampleProviders, picks: { chat: { agent: "alpha" }, "chat.last": last } })).toEqual({});
  expect(newChatStart({ ...sampleProviders, picks: { "chat.last": { agent: "zeta", model: "z-gone" } } })).toEqual({});
  expect(newChatStart({ ...sampleProviders, picks: { "chat.last": { agent: "zeta", effort: "gone" } } })).toEqual({ pick: "agent:zeta" });
  const off = { ...sampleProviders, providers: sampleProviders.providers.map((p) => (p.id === "zeta" ? { ...p, enabled: false } : p)), picks: { "chat.last": last } };
  expect(newChatStart(off)).toEqual({});
  expect(newChatStart(undefined)).toEqual({});
});
