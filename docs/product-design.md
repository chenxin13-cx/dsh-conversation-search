# Conversation search product design

## Product goal

Conversation search helps a DSH user recover one message from a long current conversation without manually paging through the transcript. The default flow stays local, fast to understand, and safe for sensitive content.

## Scope for 0.2

The plugin searches one current Session through DSH's authorized history page API. It searches committed user messages and assistant text, reads older pages when needed, masks credential-like ranges through DSH's text rules, and jumps to the canonical Chat node. The dialog supports sender filters, keyboard result navigation, retry feedback, and a short-lived in-memory result list.

Cross-session search, semantic search, persistent indexes, telemetry, external network calls, and model-generated summaries remain outside this release. They would change privacy, storage, upgrade, and performance characteristics and need a separate proposal.

## User flow

1. Open the search button or press `⌘⌥F` on macOS or `Ctrl+Alt+F` on Windows/Linux.
2. Type a literal phrase. Search starts after a short debounce and reports loading, match count, or failure.
3. Use sender filters and arrow keys to choose a result. Enter or clicking the result loads the target history window, opens Chat when another view is active, reveals folded content, scrolls to the canonical node, and highlights it briefly.
4. Escape or closing the dialog discards the query and results.

## Data and privacy

Search calls the Session page Remote with the current Session address and bounded message pages. No transcript text is persisted by the plugin. No external requests, telemetry, or analytics are emitted. Search previews are built after DSH's sensitive-text evaluator masks recognized credential ranges.

## Compatibility

The bundle declares support for DSH `0.2.3-alpha.2` and `^0.3.0-rc.2`. The plugin uses the conversation header utility slot, Session page Remote, Session `loadThrough`, conversation text masking, and Chat's stable `data-chat-node-key` / `data-chat-anchor-key` attributes.

## Testing and release

Pure search behavior is covered by Node tests. The release gate is `npm test`, `npm run build`, `node --check lib/client.js`, `npm run verify:ui`, and a real DSH page check covering opening, search, sender filtering, keyboard navigation, old-history loading, and jump highlighting. Each user-visible release updates the changelog and package version. GitHub Actions runs the Node test and build checks on pushes and pull requests.
