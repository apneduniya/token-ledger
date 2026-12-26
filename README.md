<h1 align="center">Token Ledger 📒</h1>

<p align="center">Every token your <b>Claude Code</b> and <b>Codex</b> have ever used, on one page worth sharing 🔥</p>

<div align="center">

[![Live at tokens.thatsmeadarsh.com](https://img.shields.io/badge/Live-tokens.thatsmeadarsh.com-2F5BEA?style=for-the-badge)](https://tokens.thatsmeadarsh.com)
[![Pull requests welcome](https://img.shields.io/badge/PRs-welcome-1a7f37?style=for-the-badge&logo=github&logoColor=white)](https://github.com/apneduniya/token-ledger/pulls)
[![Next.js](https://img.shields.io/badge/Next.js-15-111114?style=for-the-badge&logo=nextdotjs&logoColor=white)](src)
[![Python](https://img.shields.io/badge/Python-no_dependencies-3776AB?style=for-the-badge&logo=python&logoColor=white)](collector)
[![MIT licence](https://img.shields.io/badge/Licence-MIT-E8590C?style=for-the-badge)](LICENSE)

</div>

<p align="center">
  <a href="https://tokens.thatsmeadarsh.com"><img src=".github/assets/site.webp" alt="Token Ledger switching from 30 days to all time, then scrolling through volume, consistency and models" width="1000"></a>
</p>

<p align="center"><i>My real numbers, not a mockup. Yes, I should probably go outside.</i></p>

## 🎥 DEMO

**👉 [tokens.thatsmeadarsh.com](https://tokens.thatsmeadarsh.com)**

| The headline | A year of it |
|---|---|
| [![Total tokens, cost and streak](.github/assets/hero.webp)](https://tokens.thatsmeadarsh.com) | [![Consistency heatmap, models and where the cost goes](.github/assets/consistency.webp)](https://tokens.thatsmeadarsh.com) |

## 📙 Features

- 📊 **Volume over time**: from the last 24 hours to all time, by tokens or by cost.
- 🟧 **A year of consistency**: the heatmap you know, for tokens.
- 💸 **Where the cost goes**: cache reads, cache writes, output and fresh input.
- 🧠 **Every model**, with its share and its price.
- 🖼️ **Share card**: a 1200 × 630 image, and link previews that stay current.
- 💻 **Many machines, one page**: a laptop and a server add up without double counting.
- 🗃️ **Keeps your history**: Claude Code deletes old transcripts after 30 days. The counts stay here.

> 🔒 Only token counts leave your machine. Prompts, code, file paths and project names never do.

Costs are what the API would have charged. Subscriptions bill differently.

## 🧠 How it works

```mermaid
flowchart LR
    A[Laptop logs] --> C[collect.py]
    B[Server logs] --> D[collect.py]
    C --> E[merge.py: join and price]
    D --> E
    E --> F[serve.py: one private endpoint]
    F --> G[Next.js page and share card]
```

The collector is plain Python with nothing to install. It reads the logs both tools already write, counts each message once, and prices it with [LiteLLM](https://github.com/BerriAI/litellm)'s rates. More in [how it runs](docs/RUNTIME.md).

## 🚀 Quick Start

**You need:** Python 3, Node.js, [pnpm](https://pnpm.io), and some Claude Code or Codex history.

1. Clone and install.

```bash
git clone https://github.com/apneduniya/token-ledger.git
cd token-ledger
pnpm install
```

2. Start the endpoint. It reads the logs on this machine.

```bash
LEDGER_API_TOKEN=pick-a-secret python3 collector/serve.py
```

3. In a second terminal, start the page with your name on it.

```bash
LEDGER_API_URL=http://127.0.0.1:8330/usage LEDGER_API_TOKEN=pick-a-secret \
NEXT_PUBLIC_OWNER="Your name" NEXT_PUBLIC_HANDLE="@you" pnpm dev
```

4. Open http://localhost:3000.

> 💡 The first count reads your whole history, so it can take a minute or two. After that it only reads what's new.

## 🗂 Project layout

| Path | What's inside |
|---|---|
| [`collector`](collector) | Reads the logs, merges machines, serves the numbers |
| [`src`](src) | The page, the charts and the share card |
| [`deploy`](deploy) | systemd units for running it on a server |
| [`plans`](plans) | Notes behind the motion and polish |

## 🤗 Contributing

1. Fork the repository.
2. Create a new branch: `git checkout -b feature-name`.
3. Make your changes, and run `pnpm lint`.
4. Push your branch: `git push origin feature-name`.
5. Create a pull request.

## 🙏 Acknowledgements

- [LiteLLM](https://github.com/BerriAI/litellm) for model prices.
- [Recharts](https://recharts.org), [Radix](https://www.radix-ui.com), [Number Flow](https://number-flow.barvian.me) and [Remix Icon](https://remixicon.com).
- [emilkowalski/skills](https://github.com/emilkowalski/skills) for the animation skills in `.claude/skills`, under [their own MIT licence](.claude/skills/LICENSE-emilkowalski-skills).

## 🧾 License

[MIT](LICENSE). Not affiliated with Anthropic or OpenAI.

<p align="center">Made with ❤️ by <a href="https://thatsmeadarsh.com">Adarsh Gupta</a></p>
