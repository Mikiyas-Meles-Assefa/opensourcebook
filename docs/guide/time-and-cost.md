# Time and cost per video

How long a video takes and how much it would cost depend on the agent, the model and its effort. These are measured numbers from real videos made with Open Sourcebook on one Mac, in December 2026.

Each number is per **1 minute of finished video**, so a short video and a long one can be compared.

## How to read the table

| Column | What it means |
|---|---|
| Runs | How many times that agent, model and effort was asked for a video. "One run" means a single video, so treat it as a rough sign, not an average. |
| Finished | Whether a video came out, or "could not finish". |
| Minutes of making | Minutes from pressing the button to the finished file, for each minute of video. It includes the agent's work, the drawing, the voice and the render on the computer. |
| API equivalent | What the same tokens would cost at the provider's public API prices, for each minute of video. On a plan you already pay for you are not charged this; it shows how much work the video was. |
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

Antigravity logs fresh input tokens as 0, so its API equivalent is slightly low.

| Model | Effort | Runs | Finished | Minutes of making per 1 min of video | API equivalent per 1 min of video | Share of a subscription |
|---|---|---|---|---|---|---|
| Gemini 4 Hydrogen | low | 2 | could not finish | | | |
| Gemini 4 Hydrogen | medium | 1 (one run) | yes | 5.8 | $0.45 | |
| Gemini 4 Hydrogen | high | 1 (one run) | yes | 17.0 | $2.00 | |
| Gemini 4 Neon | low | 1 (one run) | yes | 10.8 | $0.96 | |
| Gemini 4 Neon | medium | 1 (one run) | yes | 14.1 | $1.74 | |
| Gemini 4 Neon | high | 1 (one run) | yes | 23.3 | $2.48 | |

Gemini 4 Hydrogen at low stopped within two minutes both times, on a source page that held almost no text. A run on a source with real text is pending.

### OpenCode

On OpenCode Go, with DeepSeek V4.1 Flash. The effort is the model's variant; "default" is no variant picked.

| Model | Effort | Runs | Finished | Minutes of making per 1 min of video | API equivalent per 1 min of video | Share of a subscription |
|---|---|---|---|---|---|---|
| DeepSeek V4.1 Flash | default | 2 | 1 of 2 (the other ran past 60 minutes and was stopped) | 12.6 | $0.21 | |
| DeepSeek V4.1 Flash | low | 1 (one run) | yes | 23.0 | $0.22 | |
| DeepSeek V4.1 Flash | high | | | | | |
| DeepSeek V4.1 Flash | max | 1 (one run) | yes | 25.0 | $0.28 | |

### Cursor

In Cursor the effort is part of the model's name.

| Model | Effort | Runs | Finished | Minutes of making per 1 min of video | API equivalent per 1 min of video | Share of a subscription |
|---|---|---|---|---|---|---|
| Grok 4.7 | low | 1 (one run) | yes | 15.9 | $2.74 | |
| Grok 4.7 | medium | | pending | | | |
| Grok 4.7 | high | | pending | | | |

### The other agents

GitHub Copilot, Gemini CLI, Qwen Code and Mistral Vibe have no measured videos yet.

## How the cost was worked out

Tokens times the provider's public API price for that model, checked on 2026-12-07:

| Provider | Price per million tokens used | Page |
|---|---|---|
| Anthropic | Claude Code reports its own cost for each run, worked out from these prices. Opus 5.5: $4 in, $20 out. Sonnet 5.5: $2 in, $10 out. Haiku 5.5: $0.10 in and $0.50 out up to 100,000 tokens a request, $0.50 and $2.50 above. Cache reads and writes at the page's rates. | [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing) |
| OpenAI | gpt-6.2-sol: $2 in, $0.10 cached, $10 out. gpt-6.1-terra: $1, $0.05, $5. gpt-6-luna: $0.10, $0.01, $0.50. Short-context rates. | [OpenAI API pricing](https://developers.openai.com/api/docs/pricing) |
| Google | Gemini 4 Neon: $3 in, $0.15 cached, $15 out. Gemini 4 Hydrogen: $1.50, $0.075, $7.50. | [Gemini API pricing](https://aistudio.google.com/docs/pricing) |
| xAI | Grok 4.7: $2 in, $0.50 cached, $6 out, the rate for prompts under 200,000 tokens. A request over that costs twice as much, so this is the low end. | [xAI models and pricing](https://docs.grok.com/docs/models) |
| DeepSeek | DeepSeek V4.1 Flash (`deepseek-flash`): $0.30 in, $0.006 cached, $1.20 out, the peak rate. Off-peak is half. | [DeepSeek API pricing](https://api-docs.deepseek.com/quick_start/pricing) |

Prices change. The tokens behind each row are kept, so the table can be worked out again.

## Which model and effort to pick

- **Start at low or medium.** In these runs, the highest effort took about twice as long or more for each minute of video, and cost more, on every model that was tried at both.
- **For speed:** Claude Code with Sonnet 5.5 at medium or low, or Haiku 5.5 at low or medium, made a minute of video in about 3 to 4 minutes. Codex at low was in the same range on the previous version.
- **For the least work:** gpt-6-luna at low, gpt-6.1-terra, Haiku 5.5 and DeepSeek V4.1 Flash used the fewest dollars' worth of tokens. DeepSeek on OpenCode was slow, 12 to 25 minutes for each minute of video.
- **On Antigravity,** Gemini 4 Hydrogen at medium was the quickest and cheapest finish. Avoid Hydrogen at low until its fair run is in.
- **Opus 5.5 and Grok 4.7** cost the most per minute here. Keep them for a video a smaller model got wrong.

On a plan you already pay for, the cost is your plan's usage, not money ([Your plan's limits](your-agent.md#your-plans-limits)). Settings › What makes what also shows how long each pick usually takes on your own computer, once you have made one.
