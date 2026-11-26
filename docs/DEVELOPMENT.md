# Development guide

## Prerequisites

- Node.js 20 or later
- Python 3.12 or later
- Chromium supplied by Playwright for browser tests

## Standard workflow

```sh
npm ci
python3 -m pip install -r requirements-dev.txt
python3 -m playwright install chromium
npm run format:check
black --check tests
npm test
npm run test:browser
```

`npm test` compiles TypeScript, validates the extension package and runs Node
contract tests. `npm run test:browser` runs the Playwright contract suite
against the compiled extension scripts and synthetic Angular runtimes.

## Real Angular verification

The fixture builder installs one Angular major into `fixtures/.generated/`.
That directory is ignored by Git.

```sh
node scripts/build-fixture.mjs 20
npm run test:angular
```

CI runs the supported matrix: Angular 12 and 14 through 22. It also validates
the unpacked Manifest V3 extension in headed Chromium under Xvfb.

## Build artifact

```sh
npm run build
```

The build writes a deterministic unpacked-extension archive to:

```text
dist/angular-anatomy-extension-<version>.zip
```

The archive root contains `manifest.json` and is suitable for Chrome's
**Load unpacked** flow after extraction. Do not commit `dist/` artifacts.

## Contribution boundaries

- Keep the collector self-contained: it is serialized into the inspected page.
- Preserve the local-first model: no remote executable code, telemetry or host
  permissions.
- Add a bounded contract test for every new request kind, visual record or
  collector capability.
- Run format and both test suites before opening a pull request.
