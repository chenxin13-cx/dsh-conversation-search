# Contributing

## Development setup

```sh
npm ci
npm test
npm run build
npm run verify:ui
```

The plugin is a local DSH bundle. Install the directory in DeepSeek Harness through **Plugins → Add plugin** when you need to test the assembled UI.

## Scope

Keep the default search local to the current conversation. Do not add network calls, telemetry, or persistent transcript indexes without a separate design discussion. Search results must not expose credential-like text, and every change that affects the UI should include a logic test and a running-page verification.

## Pull requests

- Explain the user-facing behavior and the DSH versions tested.
- Include `npm test`, `npm run build`, and the browser verification result.
- Keep generated bundles out of source changes unless the release process requires them.
- Update `CHANGELOG.md` for user-visible changes.
