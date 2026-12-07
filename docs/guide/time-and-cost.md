# Time and cost per video

How long a video takes and how much it would cost depend on the agent, the model and its effort. These are measured numbers from real videos made with Open Sourcebook on one Mac, in December 2026.

Each number is per **1 minute of finished video**, so a short video and a long one can be compared.

**The reviewer was off for every video here.** Each video is one turn of the agent that makes it: it plans, draws, watches its own frames, fixes them and finishes. No fresh viewer watched the cut (**Reviewed by**), and no fix-up turn followed. So no number on this page includes a review.

The app's default is the reviewer on. With it on, a video takes longer and costs more, because the viewer watches the cut and the maker may fix it in another turn. How much more is not measured yet.

## How to read the table

| Column | What it means |
|---|---|
| Runs | How many times that agent, model and effort was asked for a video. "One run" means a single video, so treat it as a rough sign, not an average. |
| Finished | Whether a video came out, or "could not finish". |
| Minutes of making | Minutes from pressing the button to the finished file, for each minute of video, with the reviewer off. It includes the agent's work, the drawing, the voice and the render on the computer. |
| API equivalent | What the same tokens would cost at the provider's public API prices, for each minute of video, with the reviewer off. Every kind of token is counted at its own price: fresh input, output, cache reads, and cache writes where the provider charges for them. On a plan you already pay for you are not charged this; it shows how much work the video was. |
| Share of a subscription | How much of a plan's usage one minute of video takes. Not measured yet, so it is blank. |

What was measured is the making agent's tokens, as Open Sourcebook logs them for each video. This page does not measure how good each video is.

## The numbers

Each request was a portrait video with narration from one or two web sources, with "let the length fit the material", so the videos run from about 1 to 3.5 minutes. Topics and styles differ from row to row.

### Claude Code

| Model | Effort | Runs | Finished | Minutes of making per 1 min of video | API equivalent per 1 min of video | Share of a subscription |
|---|---|---|---|---|---|---|
| Haiku 5.5 | low | 1 (one run) | yes | 4.0 | $0.31 | |
| Haiku 5.5 | medium | 1 (one run) | yes | 4.1 | $0.41 | |
| Haiku 5.5 | high (its default) | 1 (one run) | yes | 7.3 | $0.72 | |
| Sonnet 5.5 | low | 1 (one run) | yes | 3.7 | $0.94 | |
| Sonnet 5.5 | medium | 1 (one run) | yes | 3.3 | $0.59 | |
| Sonnet 5.5 | high (its default) | 1 (one run) | yes | 9.3 | $1.18 | |
| Opus 5.5 | low | 1 (one run) | yes | 7.3 | $2.67 | |
| Opus 5.5 | medium | | | | | |
| Opus 5.5 | high | | | | | |

### Codex

These rows come from runs on the previous version of Open Sourcebook, not this one. The other model and effort rows have no run yet.

| Model | Effort | Runs | Finished | Minutes of making per 1 min of video | API equivalent per 1 min of video | Share of a subscription |
|---|---|---|---|---|---|---|
| gpt-6.2-sol | low | 1 (one run) | yes | 4.6 | $0.58 | |
| gpt-6.2-sol | medium | | | | | |
| gpt-6.2-sol | high | | | | | |
| gpt-6.1-terra | low | 1 (one run) | yes | 2.6 | $0.17 | |
| gpt-6.1-terra | medium | 1 (one run) | yes | 5.0 | $0.23 | |
| gpt-6.1-terra | high | | | | | |
| gpt-6-luna | low | 1 (one run) | yes | 4.9 | $0.05 | |
| gpt-6-luna | medium | | | | | |
| gpt-6-luna | high | | | | | |

### Antigravity

Antigravity's log counts its fresh input tokens as 0, which is a bug. The fresh input in these rows comes from a separate measurement of the same runs (Antigravity's own record of each step), so the cost counts every kind of token.

| Model | Effort | Runs | Finished | Minutes of making per 1 min of video | API equivalent per 1 min of video | Share of a subscription |
|---|---|---|---|---|---|---|
| Gemini 4 Hydrogen | low | 3 | 1 of 3 (see below) | 4.5 | $0.66 | |
| Gemini 4 Hydrogen | medium | 1 (one run) | yes | 5.8 | $0.66 | |
| Gemini 4 Hydrogen | high | 1 (one run) | yes | 17.0 | $2.42 | |
| Gemini 4 Neon | low | 1 (one run) | yes | 10.8 | $1.63 | |
| Gemini 4 Neon | medium | 1 (one run) | yes | 14.1 | $2.37 | |
| Gemini 4 Neon | high | 1 (one run) | yes | 23.3 | $3.85 | |

Gemini 4 Hydrogen at low stopped within two minutes twice, on a source page that held almost no text. On a source with real text it finished; that run is the one in the row.

### OpenCode

On OpenCode Go, with DeepSeek V4.1 Flash. The effort is the model's variant; "default" is no variant picked.

| Model | Effort | Runs | Finished | Minutes of making per 1 min of video | API equivalent per 1 min of video | Share of a subscription |
|---|---|---|---|---|---|---|
| DeepSeek V4.1 Flash | default | 2 | 1 of 2 (the other ran past 60 minutes and was stopped) | 12.6 | $0.21 | |
| DeepSeek V4.1 Flash | low | 1 (one run) | yes | 23.0 | $0.22 | |
| DeepSeek V4.1 Flash | high | | | | | |
| DeepSeek V4.1 Flash | max | 1 (one run) | yes | 25.0 | $0.28 | |

DeepSeek V4.1 Flash at high has no run yet: its one try did not start, because the model was missing from the list of models.

### Cursor

In Cursor the effort is part of the model's name.

| Model | Effort | Runs | Finished | Minutes of making per 1 min of video | API equivalent per 1 min of video | Share of a subscription |
|---|---|---|---|---|---|---|
| Grok 4.7 | low | 1 (one run) | yes | 15.9 | $2.74 | |
| Grok 4.7 | medium | | pending (being made) | | | |
| Grok 4.7 | high | 1 (one run) | could not finish (not done after 60 minutes) | | | |

### The other agents

GitHub Copilot, Gemini CLI, Qwen Code and Mistral Vibe have no measured videos yet.

### With the reviewer on

| Agent | Model, effort | Minutes of making per 1 min of video | API equivalent per 1 min of video |
|---|---|---|---|
| Any | Any | not measured yet | not measured yet |

Runs with the reviewer on are planned but none has run yet. Expect both numbers to be higher than the rows above.

### Before and after the first cut

Inside its one turn, the making agent draws a first cut, then watches it, fixes what it finds and renders again. For Antigravity and OpenCode the agents keep a record of each step, so the turn can be split at the moment the first cut came back. Tokens here are all kinds together (fresh input, output and cache reads). Minutes are the agent's own turn; the voice and the final render after it are not counted.

| Agent | Model, effort | Share of tokens after the first cut | Minutes to the first cut | Minutes after it |
|---|---|---|---|---|
| Antigravity | Gemini 4 Neon, low | 52% | 7.8 | 3.9 |
| Antigravity | Gemini 4 Hydrogen, medium | 39% | 6.7 | 3.5 |
| Antigravity | Gemini 4 Neon, medium | 41% | 12.6 | 5.7 |
| Antigravity | Gemini 4 Hydrogen, high | 40% | 22.0 | 13.0 |
| Antigravity | Gemini 4 Neon, high | 36% | 23.7 | 7.0 |
| OpenCode | DeepSeek V4.1 Flash, default | 25% | 26.0 | 7.0 |
| OpenCode | DeepSeek V4.1 Flash, low | 35% | 34.3 | 12.5 |
| OpenCode | DeepSeek V4.1 Flash, max | 42% | 38.2 | 14.1 |

So about a quarter to a half of the work went into checking and fixing the first cut, and that is the agent's own check, not the reviewer. Claude Code and Cursor cannot be split this way: Open Sourcebook runs Claude Code without keeping its session, and Cursor's record of the turn has no token counts or times.

## How the cost was worked out

Each kind of token the agent logged for the video, times that kind's public API price for the model: fresh input, output, cache reads, and cache writes where the provider charges for them. Prices read from each provider's own pricing page on 2026-12-08:

| Provider | Price per million tokens used | Page |
|---|---|---|
| Anthropic | Claude Code reports its own cost for each run, counting fresh input, output, cache reads and cache writes. Opus 5.5: $4 in, $20 out, $0.20 cache read, $5 cache write (5 minutes) or $8 (1 hour). Sonnet 5.5: $2 in, $10 out, $0.10 read, $2.50 or $4 write. Haiku 5.5: $0.10 in, $0.50 out, $0.01 read, $0.125 or $0.20 write for a request up to 100,000 tokens; $0.50, $2.50, $0.05, $0.625 or $1 above. | [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing), read 2026-12-08 |
| OpenAI | gpt-6.2-sol: $2 in, $0.10 cached, $10 out. gpt-6.1-terra: $1, $0.05, $5. gpt-6-luna: $0.10, $0.01, $0.50. Short-context rates (up to 272,000 tokens). The page also lists cache writes, but Codex logged none for these runs, so none are counted. | [OpenAI API pricing](https://developers.openai.com/api/docs/pricing), read 2026-12-08 |
| Google | Gemini 4 Neon: $3 in, $0.15 cached, $15 out. Gemini 4 Hydrogen: $1.50, $0.075, $7.50. Standard tier. No cache write price is listed. | [Gemini API pricing](https://aistudio.google.com/docs/pricing), read 2026-12-08 |
| xAI | Grok 4.7: $2 in, $0.50 cached, $6 out, the rate for prompts under 200,000 tokens. A request of 200,000 tokens or more costs twice as much, so this is the low end. No cache write price is listed. | [xAI models and pricing](https://docs.grok.com/docs/models), read 2026-12-08 |
| DeepSeek | DeepSeek V4.1 Flash (`deepseek-flash`): $0.30 in, $0.006 cached, $1.20 out, the peak rate. Off-peak is half. No cache write price is listed. | [DeepSeek API pricing](https://api-docs.deepseek.com/quick_start/pricing), read 2026-12-08 |

Prices change. The tokens behind each row are kept, so the table can be worked out again.

## Which model and effort to pick

- **Start at low or medium.** On Claude Code and Antigravity, the highest effort took about 2 to 4 times as long for each minute of video, and cost more. Grok 4.7 at high did not finish within an hour. On DeepSeek V4.1 Flash, low and max were both slow.
- **For speed:** Claude Code with Sonnet 5.5 at medium or low, or Haiku 5.5 at low or medium, made a minute of video in about 3 to 4 minutes. Codex at low was in the same range on the previous version, and Gemini 4 Hydrogen at low or medium took about 5 to 6.
- **For the least work:** gpt-6-luna at low, gpt-6.1-terra, Haiku 5.5 and DeepSeek V4.1 Flash used the fewest dollars' worth of tokens. DeepSeek on OpenCode was slow, 12 to 25 minutes for each minute of video.
- **On Antigravity,** Gemini 4 Hydrogen at low or medium was the quickest and cheapest finish. Hydrogen at low stopped early twice on a source with almost no text, so give it sources with real text.
- **Gemini 4 Neon, Opus 5.5 and Grok 4.7** cost the most per minute here, from about $1.60 to $3.90. Keep them for a video a smaller model got wrong.
- **These are with the reviewer off.** The reviewer on, the app's default, adds time and cost that is not measured yet.

On a plan you already pay for, the cost is your plan's usage, not money ([Your plan's limits](your-agent.md#your-plans-limits)). Settings › What makes what also shows how long each pick usually takes on your own computer, once you have made one.
