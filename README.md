# Conversation search

Find messages inside the current DeepSeek Harness conversation, preview matching text, and jump to the original message. The search reads older history that has not been loaded into the visible transcript.

## Features

- Search user messages and AI replies with literal text matching.
- Filter results by sender.
- Use `↑` and `↓` to select a result, `Enter` to open it, and `Esc` to close the dialog.
- Open with `⌘⌥F` on macOS or `Ctrl+Alt+F` on Windows/Linux.
- Reuse DSH's existing sensitive-text masking rules.
- Keep results in memory for the current search window only.

## Privacy

The plugin uses the authorized current-session history API exposed by DSH. It does not call external services, upload transcript content, collect telemetry, or create a persistent search index. Search results disappear when the dialog closes.

## Installation

Supports DeepSeek Harness `0.2.3-alpha.2` and `^0.3.0-rc.2`. Add the local plugin directory or package through **Plugins → Add plugin**. The plugin is available to every workspace and conversation in the selected DSH profile.

## Development

```sh
npm ci
npm test
npm run build
npm pack
```

See [README.zh-CN.md](README.zh-CN.md) for Chinese documentation and [CONTRIBUTING.md](CONTRIBUTING.md) for development and pull-request guidelines. User-visible changes are recorded in [CHANGELOG.md](CHANGELOG.md).

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
