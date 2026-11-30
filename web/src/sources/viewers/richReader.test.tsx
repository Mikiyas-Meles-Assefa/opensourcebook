import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Source } from "../../api/types";
import { SourceReader } from "../../project/SourceReader";
import type { Spot } from "../../project/spot";
import { now } from "../../test/fakeEngine";
import { renderWithEngine } from "../../test/renderWithEngine";

function detail(source: Partial<Source>, text: string) {
  return {
    source: { id: "s1", projectId: "p1", kind: "text", title: "Week 3", createdAt: now, updatedAt: now, ...source },
    extraction: { contentHash: "h", kind: source.kind ?? "text", status: "ready", text, createdAt: now, updatedAt: now },
    chunkCount: 1,
  };
}

function openReader(d: ReturnType<typeof detail>, { spot, fileType, sources, onOpenSource }: { spot?: Spot; fileType?: string; sources?: Array<{ id: string; title: string }>; onOpenSource?: (id: string) => void } = {}) {
  return renderWithEngine(<SourceReader sourceId="s1" views={[]} {...(spot ? { spot } : {})} {...(sources ? { sources } : {})} {...(onOpenSource ? { onOpenSource } : {})} />, {
    "GET /v1/sources/:id": d,
    ...(fileType ? { "GET /v1/sources/:id/file": () => new Response("bytes", { headers: { "content-type": fileType } }) } : {}),
  });
}

const reader = () => screen.findByRole("region", { name: "Source" });

describe("a conversation", () => {
  const chat = detail({ title: "Study chat" }, "### User\nWhat is a limit?\n### Assistant\nWhere a function heads.");

  test("opens as a conversation, one turn each, and switches to its text", async () => {
    openReader(chat);
    const r = await reader();
    const turns = await within(r).findByRole("list", { name: "Conversation" });
    expect(within(turns).getAllByRole("listitem")).toHaveLength(2);
    expect(within(r).getByRole("button", { name: "Conversation" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(within(r).getByRole("button", { name: "Text" }));
    expect(within(r).queryByRole("list", { name: "Conversation" })).not.toBeInTheDocument();
    expect(within(r).getByText(/What is a limit\?/)).toBeInTheDocument();
  });

  test("a cite of its words opens the text with them marked", async () => {
    openReader(chat, { spot: { charStart: 0, charEnd: chat.extraction.text.length, quote: "a function heads", n: 1 } });
    const r = await reader();
    // A chat is Markdown: its cited block is marked, the quoted words in it exactly.
    expect(await within(r).findByText("a function heads")).toHaveClass("exact");
    expect(within(r).getByRole("button", { name: "Text" })).toHaveAttribute("aria-pressed", "true");
  });

  test("an uploaded chat export is a conversation once its file says it is text; a recording keeps its player", async () => {
    const stamped = "[00:01] Mira: Hello\n[00:05] Lee: Hi there";
    openReader(detail({ title: "Call", uploadId: "u1" }, stamped), { fileType: "text/plain" });
    expect(await within(await reader()).findByRole("list", { name: "Conversation" })).toBeInTheDocument();
  });

  test("a recording whose transcript reads like turns is still a player above its text", async () => {
    const { container } = openReader(detail({ title: "Call", kind: "audio", uploadId: "u1" }, "[00:01] Mira: Hello\n[00:05] Lee: Hi there"), { fileType: "audio/mpeg" });
    const r = await reader();
    await vi.waitFor(() => expect(container.querySelector("audio")).not.toBeNull());
    expect(within(r).queryByRole("list", { name: "Conversation" })).not.toBeInTheDocument();
  });
});

describe("an email", () => {
  const text = "From: Mira <mira@example.org>\nTo: Lee <lee@example.org>\nSubject: Week 3 notes\nDate: Mon, 30 Nov 2026 09:00:00 +0000\n\nA limit describes where a function heads.";

  test("shows its headers in a card above its body", async () => {
    openReader(detail({ title: "Week 3 notes", kind: "email" }, text));
    const r = await reader();
    const details = await within(r).findByLabelText("Email details");
    expect(within(details).getByText("Subject")).toBeInTheDocument();
    expect(within(details).getByText("Week 3 notes")).toBeInTheDocument();
    expect(within(r).getByText(/A limit describes/)).toBeInTheDocument();
    expect(within(r).queryByText(/^From: Mira/)).not.toBeInTheDocument();
  });

  test("a cite in its body is marked in the body under the card", async () => {
    const at = text.indexOf("where a function");
    openReader(detail({ title: "Week 3 notes", kind: "email" }, text), { spot: { charStart: at, charEnd: at + "where a function".length, n: 2 } });
    const r = await reader();
    expect(await within(r).findByText("where a function")).toHaveClass("spot");
    expect(within(r).getByLabelText("Email details")).toBeInTheDocument();
  });

  test("a cite in its headers marks the whole text as it was read", async () => {
    const at = text.indexOf("Week 3 notes");
    openReader(detail({ title: "Week 3 notes", kind: "email" }, text), { spot: { charStart: at, charEnd: at + "Week 3 notes".length } });
    const r = await reader();
    expect(await within(r).findByText("Week 3 notes", { selector: ".spot" })).toBeInTheDocument();
    expect(within(r).queryByLabelText("Email details")).not.toBeInTheDocument();
  });
});

describe("maths and links between notes", () => {
  const note = detail({ title: "Limits" }, "The limit $\\lim_{x \\to 0} x^2 = 0$ is in [[Week 4]] and [[Missing note]].");

  test("draws maths and opens the project's source a [[link]] names", async () => {
    const opened: string[] = [];
    const { container } = openReader(note, { sources: [{ id: "s1", title: "Limits" }, { id: "s4", title: "Week 4" }], onOpenSource: (id) => opened.push(id) });
    const r = await reader();
    await userEvent.click(await within(r).findByRole("button", { name: "Week 4" }));
    expect(opened).toEqual(["s4"]);
    expect(container.querySelector(".katex")).not.toBeNull();
    expect(within(r).queryByRole("button", { name: "Missing note" })).not.toBeInTheDocument();
    expect(within(r).getByText("Missing note")).toHaveAttribute("title", "Source not found");
  });

  test("a cited spot is marked on the plain text instead", async () => {
    const { container } = openReader(note, { spot: { charStart: 0, charEnd: 9, n: 1 } });
    const r = await reader();
    expect(await within(r).findByText("The limit")).toHaveClass("spot");
    expect(container.querySelector(".katex")).toBeNull();
  });
});
