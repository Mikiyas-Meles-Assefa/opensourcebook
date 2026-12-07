# What leaves your computer

Open Sourcebook keeps your files, your projects and everything it makes on your computer. It never receives them. There are three levels of what the app itself sends, and then what your own agent sends, which is separate.

## Level 1: nothing from the app

Without doing anything, the app sends nothing to us. We can see only what GitHub and the website show anyone: download counts, repository traffic and website visits.

## Level 2: the update check (on for everyone)

| | |
|---|---|
| What is sent | The desktop app asks `api.opensourcebook.app` for the newest version and sends only the version you have and your system (Mac, Windows or Linux). No ID. |
| What is kept | A daily count by version and system. The address a request came from is never read or stored, and logs are off. |
| When | A minute after the app starts, then now and then while it is open. |
| If it fails | The app asks GitHub instead, and GitHub sees that request as it sees any download. |
| Turn it off | Settings › Updates › **Check for updates automatically**. The button **Check for updates** still looks when you press it. |

The launcher (a clone, or the one-line install) does not use that address. It asks GitHub directly which commit is newest. `OPENSOURCEBOOK_UPDATE_CHECK=0` turns that off too, and so does the switch above.

## Level 3: usage statistics (only if you say Share)

Setup asks **Share usage statistics?** once, with **Share** and **No thanks**, and neither is chosen for you. A copy set up before this asks once on a card. Change it any time in Settings › Updates › **Share usage statistics**.

| | |
|---|---|
| What is sent | One report each time a video is made or fails, with exactly these fields: a random install ID, the event (made or failed), the agent, the model, the style, how many seconds it took, an error code if it failed, the version and your system. |
| Never sent | Files, text, prompts, titles, sources, names or your address. The server refuses a report with any other field. |
| The install ID | Random, made when you choose Share. It is dropped when you turn sharing off, so sharing again starts a new one. |
| Off or unanswered | Nothing is sent. |
| Use | Counts of what works and what fails. Nothing is used for training. |
| Turn it off | Settings › Updates › **Share usage statistics**. |

**Report this** (on an error) sends nothing by itself. It opens a short report as a new issue on GitHub in your browser, where you read it and send it or not.

## Your own agent (separate)

Your agent sends what it reads from your sources to its own provider, as it does whenever you use it. Turning the levels above off does not change that. Open Sourcebook only asks your agent to do the work.

## Everything else that leaves

The rest is what you set up or add yourself:

- what your own agent sends to its own provider as it works (Anthropic for Claude Code, OpenAI for Codex, OpenCode's own hosted models when you use OpenCode's free models without an account, Google for Antigravity, Cursor for Cursor's agent, GitHub for GitHub Copilot, Google for Gemini CLI, the provider you set up in Qwen Code (Alibaba for Qwen's own sign-in), Mistral for Mistral Vibe, and the provider an API key is from when you paste one);
- the requests Open Sourcebook makes to read what your sources point at: a link source's page and the pictures and files in it, and, if you set its key, the reader service `r.jina.ai` (`JINA_API_KEY`);
- the video agent's web searches and the pages, pictures, archives and videos it opens while it makes a video, and its calls to Meta's API if you set `META_API_KEY`;
- the text of a video's or an audio's narration if you add an ElevenLabs or a Speechify key (Kokoro sends nothing: it downloads its model from Hugging Face once, when you install it, and then runs on your computer);
- the update checks above, and with Share on, the counts above.

Only public addresses are opened that way, never this computer or your own network (see [`SECURITY.md`](../SECURITY.md) for how, and its one limit in the engine).
