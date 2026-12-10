# Production readiness report — 2026-12-09

## Recommendation

**Do not label this release production-ready.** The project has materially
stronger transport safety and verified compatibility than the initial baseline,
but required performance, coverage, and full DevTools E2E evidence is absent.

| Original requirement                                   | Status                     | Evidence                                                                                                                                         |
| ------------------------------------------------------ | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Navigation/request stale handling                      | IMPLEMENTED BUT UNVERIFIED | `src/bridge.ts`, `src/panel.ts`; synthetic panel test covers transport, but real DevTools navigation E2E is not automated.                       |
| Stable session component identity                      | IMPLEMENTED BUT UNVERIFIED | `src/collector.ts` WeakMaps; no real reordered-list fixture yet.                                                                                 |
| Bounded protocol validation                            | PARTIALLY IMPLEMENTED      | `src/protocol.ts` and Node adversarial tests; visual payload validation/fuzzing remains incomplete.                                              |
| Privacy controls                                       | PARTIALLY IMPLEMENTED      | Browser checks cover private/editable visual content and export stripping; comprehensive metadata/state privacy testing remains open.            |
| Browser and installed extension tests                  | VERIFIED COMPLETE          | `.venv/bin/python tests/browser.py` (61); `TEST_EXTENSION_INSTALL=1 ...` (62).                                                                   |
| Advertised Angular matrix                              | VERIFIED COMPLETE          | Fixture builder plus `tests/real-angular.py`: 12, 14–22 all passed locally.                                                                      |
| Architectural decomposition/build-time injected bundle | NOT IMPLEMENTED            | `collector.ts`, `panel.ts`, and `visual.ts` remain large; serialized collector constraint remains.                                               |
| Performance budgets/benchmarks                         | NOT IMPLEMENTED            | No measurements recorded.                                                                                                                        |
| Coverage/accessibility/visual regression               | PARTIALLY IMPLEMENTED      | Keyboard and UI behavior are browser-tested; no coverage report or dedicated a11y/visual-regression system.                                      |
| Release automation and docs                            | PARTIALLY IMPLEMENTED      | CI, packaging, Dependabot, security/privacy/contribution docs exist; tagged release workflow and artifact integrity verification are incomplete. |

## Actual commands and results

```text
.venv/bin/black --check tests                         PASS
npm run format:check                                  PASS
npm test                                              PASS (lint, build, 9 Node tests)
npm audit --omit=dev                                  PASS (0 vulnerabilities)
.venv/bin/python tests/browser.py                     PASS (61 checks)
TEST_EXTENSION_INSTALL=1 .venv/bin/python tests/browser.py  PASS (62 checks)
node scripts/build-fixture.mjs <major> && .venv/bin/python tests/real-angular.py
                                                      PASS (12, 14–22)
```

The browser test is a synthetic panel/runtime integration suite plus unpacked
manifest acceptance. It is not equivalent to automating Chrome DevTools panel
creation against every real Angular fixture.
