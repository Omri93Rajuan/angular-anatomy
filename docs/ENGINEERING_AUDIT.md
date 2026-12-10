# Engineering audit — 2026-12-09

## Baseline

`npm run format:check`, `npm test`, Black, and the production dependency audit
pass. The initial Python Playwright blocker was resolved using the pinned
dependencies in an ignored `.venv`; browser checks pass (61, plus unpacked MV3
acceptance) and real fixtures pass for Angular 12 and 14–22. Existing modified
PNGs and the untracked `dist/` directory were left untouched.

## Prioritized backlog

| Priority | Finding                                                                                                        | Impact and disposition                                                                                                                                                                                                                                                  |
| -------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0       | `src/bridge.ts` subscribed to `inspectedWindow.onNavigated`, which is not the DevTools navigation event.       | Full-document navigation could leave old replies active. Fixed with official typings, `devtools.network.onNavigated`, and a session generation gate.                                                                                                                    |
| P0       | Page replies were cast directly to TypeScript types.                                                           | A hostile or broken inspected page could crash the panel or force excessive work. Fixed with bounded runtime validation in `src/protocol.ts`. Transfer-size protection remains collector-side bounded; receiving validation cannot undo an already-transferred payload. |
| P0       | Component IDs were DOM paths (`collector.ts`).                                                                 | Reordering a list could make selection/reveal target the wrong instance. Fixed for component and DOM nodes with document-session WeakMap IDs.                                                                                                                           |
| P1       | Repeated refresh clicks dropped useful refreshes while one evaluation ran.                                     | State could lag behind intent. Fixed with a single coalesced follow-up request; Chrome eval has no cancellation API.                                                                                                                                                    |
| P1       | Attribute collection copied arbitrary application-controlled values.                                           | Tokens and PII in custom attributes could cross the bridge. Fixed with a narrow `role`/`type` allowlist and private-subtree traversal exclusion.                                                                                                                        |
| P1       | Follow-changes work could resume poorly across panel visibility changes.                                       | Hidden panels could poll or fail to resume. Fixed by stopping timers while hidden and resuming opt-in watch when visible.                                                                                                                                               |
| P2       | The collector remains one serialized function.                                                                 | It is difficult to test in isolation. This is constrained by `inspectedWindow.eval`; build-time bundling is a future refactor and must preserve the no-import injected artifact contract.                                                                               |
| P2       | Full DevTools workflow, performance benchmarks, coverage, and visual/a11y regression are not locally verified. | Angular matrix and unpacked-extension checks now pass; remaining release gates are documented in the readiness report.                                                                                                                                                  |

## Trust and lifecycle boundaries

The page is untrusted; only JSON-like bounded contracts cross into the panel.
The panel owns selection, rendering, preferences and request generations. The
page owns ephemeral component references and its MutationObserver. A full
document navigation invalidates all outstanding replies; SPA route changes are
observed only through the explicit Follow changes option.

## Release gate

Before a stable Chrome Web Store release, run the browser and real-Angular
matrix on a clean runner, validate the installed DevTools panel manually, and
record measured performance results for the documented workloads. Do not infer
those results from unit tests.
