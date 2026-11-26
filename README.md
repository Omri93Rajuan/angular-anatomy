# Angular Anatomy

**See the structure behind your Angular UI.**

Independent Chrome DevTools extension for inspecting Angular component appearance and geometry, injector resolution and reactive dependencies. Built as a read-only, local-first developer tool; no application-side package or telemetry. This is **0.3.0 alpha**, not a certified cross-version release.

![Component visualization from synthetic fixture](docs/preview.png)

## Install (unpacked)

1. Build with `npm ci && npm run build`, then extract `dist/angular-anatomy-extension-0.3.0.zip` into a folder. The manifest must be at the folder root. Release downloads already contain this archive.
2. Visit `chrome://extensions`, enable Developer mode, select **Load unpacked**, and choose that folder.
3. Open an Angular development build (e.g. `ng serve`), open Chrome DevTools, and choose **Angular Anatomy** (possibly in the `»` overflow menu). Refresh the panel after navigation.
4. Select a component. Switch between 3D layers, Injectors and Signals. Drag to orbit or use arrow keys; Shift+drag to pan, scroll to zoom, and use Front to flatten layers. Toggle Page appearance to switch to wireframe; it is enabled by default and may contain visible sensitive text or pixels. Use Selected branch to isolate descendants. Reveal scrolls the actual host into view only when explicitly requested.

## Features

- Reconstructed UI on independent 3D component planes: computed backgrounds, gradients, borders, radii, shadows, text line boxes, safe inline SVG shapes and origin-clean image/canvas pixels. Optional **DOM boxes** add bounded, geometry-only wrapper frames at relative depth. Front view, orbit, zoom, Shift+drag pan, labels, focus branch and wireframe opt-out. If the standard capture is truncated, **Capture more** explicitly repeats it with a larger local budget. Hidden hosts stay in the tree. This is an approximate paint reconstruction, not a screenshot or browser compositor.
- Virtualized, collapsible component tree, filter, directives, standalone metadata when available, OnPush / Default / Eager metadata, explicit page picker, temporary page highlight, manual refresh, stale-navigation notice, opt-in Follow changes via a bounded local MutationObserver, changed-component markers between snapshots and JSON export.
- Runtime state badge: **Angular · Debug APIs** when inspection is available, **Limited / DOM fallback** for production or restricted builds, and **Not an Angular application** when no Angular runtime is detected. The production fallback gives a bounded 3D DOM structure inside Angular roots, with page selection and highlighting; it never claims DOM nodes are Angular components or invents unavailable DI, signal or component metadata.
- Injector lookup path, element/environment/null types, provider tokens, recorded dependencies, optional flags and per-selection local object identity (not a cross-component singleton detector). Does not call `injector.get` or instantiate a service.
- Angular signal graph when present, including framework-reported signals, computeds, effects, templates, linked signals and resource nodes. Producer-to-consumer arrows. Click a node for upstream/downstream details. Older runtimes: own signal fields only, with no invented graph edges. Values are off by default, limited to primitive previews when enabled and stripped from export. No application signal function is directly invoked by the collector.

## Visual fidelity and limitations

The visual mode reads the current top-level viewport. It does not copy executable HTML or load external image/font URLs. Cross-origin tainted images, external background images, pseudo-elements, embedded frames, video, form controls and complex SVG definitions are omitted or simplified. Web fonts not installed locally, transforms, stacking contexts, RTL/wrapped text, clipping, blend/filter effects, and some shadow DOM structures are approximations. Large scenes use explicit budgets and warn about partial results. Front view is a reconstruction, not a screenshot. The wireframe remains available.

[Original fixture](docs/original-ui.png) · [Front view](docs/front.png) · [Exploded view](docs/preview.png)

## Compatibility targets

| Runtime                     | Component inspection                                                                 | DI                                             | Signals                                            |
| --------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------- | -------------------------------------------------- |
| AngularJS 1.x               | Not supported                                                                        | —                                              | —                                                  |
| Angular 2–8 View Engine     | Experimental `ng.probe` fallback                                                     | Injector presence only                         | —                                                  |
| Angular 9–15 Ivy            | `ng.getComponent` where exposed                                                      | Presence / available metadata                  | —                                                  |
| Angular 16                  | Same                                                                                 | Available debug helpers                        | Field discovery, best effort                       |
| Angular 17–18               | Same                                                                                 | Resolution and provider helpers when available | Field discovery                                    |
| Angular 19–22               | Same                                                                                 | Available debug helpers                        | Full graph when provided; field fallback otherwise |
| Optimized production builds | Bounded DOM-only fallback inside Angular roots; clearly marked as non-component data | Not available without debug APIs               | Not available without debug APIs                   |

Versions are targets, not verified coverage. APIs beginning with `ɵ` are internal and can change. The panel probes actual functions at runtime instead of relying on version alone. Multiple Angular roots are detected where visible; multi-runtime global API collisions, cross-origin iframes, closed shadow roots, SSR-only markup and detached views are not supported. Open shadow roots are traversed; projection uses `getOwningComponent` where available. DOM path identifiers may change after rerender/reorder.

## Build & test

```sh
npm install
npm run build
npm test
python3 -m pip install -r requirements-dev.txt
python3 -m playwright install chromium
npm run test:browser
```

`CHROMIUM_PATH` can override the browser executable. The offline browser contract suite executes compiled script bodies with a synthetic Angular API and stubbed Chrome transport; it is not an end-to-end test of the installed extension. `TEST_EXTENSION_INSTALL=1 npm run test:browser` also runs the unpacked-manifest smoke test in a headed Chrome environment; CI runs it through Xvfb. Chrome for Testing or Playwright Chromium may be required for sideload flags.

Real Angular integration matrix (requires npm access):

```sh
node scripts/build-fixture.mjs 20
npm run test:angular
```

The generated JIT fixture tests NgModule, standalone and zoneless (where supported), plus a production negative case. GitHub Actions defines independent jobs for Angular 12, 14–22. These jobs have **not** been executed in the authoring environment; they may need adjustments to package versions or framework API changes.

## Architecture

```text
Chrome DevTools panel
   ├── Panel state + request generation guards
   ├── CSS 3D paint scene + SVG graph layout
   └── Chrome inspectedWindow.eval (bundled fixed function)
          └── Runtime collector
              ├── Capability detection + legacy adapter
              ├── Component discovery + host geometry
              ├── Bounded visual capture + sanitized paint records
              ├── DI record normalization
              └── Signal graph / field fallback
```

Strict TypeScript and zero runtime dependencies. The panel deliberately uses native DOM/CSS/SVG rather than Angular and Three.js in this alpha, so the inspected framework is decoupled from the extension and the whole extension can be built offline with `tsc`. See [architecture](docs/ARCHITECTURE.md), [privacy](PRIVACY.md), and [release checklist](docs/RELEASE.md).

For local setup, formatting, test layers and real-Angular fixture verification, see the [development guide](docs/DEVELOPMENT.md).

## Verification status

- Strict TypeScript compilation: passed.
- Node unit tests: 8 passed.
- Chromium contract/UI checks: 34 passed against synthetic Angular APIs (see `docs/*-results.txt`). Screenshots show the actual compiled UI with synthetic fixture data.
- Real Angular integration: passed locally on Angular 12, 14–22 (development and production; standalone and zoneless when supported) on 2026-11-26. The CI matrix runs the same coverage independently.
- Actual DevTools extension installation and store submission: not run (managed Chromium blocks extensions; no Chrome Web Store developer submission was made).
- Performance profiling on large production-sized applications, cross-component DI identity comparison, actual change-detection event profiling, pixel-faithful rendering of advanced CSS and external assets and accessibility audit: future work.

## Privacy and license

Visible text and origin-clean image pixels are processed locally, excluded from export, and can be disabled with Page appearance. Form controls, editable subtrees and data-anatomy-private subtrees are skipped; ordinary page text can still be sensitive. No host permissions, no persistent storage, no remote executable code, no telemetry. All runtime requests are local to the selected DevTools tab. Export metadata can still reveal internal architecture. Review before sharing. Independent project, not affiliated with Google or the Angular team. MIT license proposed for open-source publication; confirm ownership and naming before publishing.
