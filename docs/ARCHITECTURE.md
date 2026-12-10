# Design notes

## Boundaries

- `src/model.ts`: serialized snapshot/detail contracts; no page object references cross the bridge.
- `src/collector.ts`: standalone function, no imports at runtime. Optional framework calls are guarded. DOM traversal is iterative with a 20,000 element, 1,800 component and 450 ms scan budget (checked between elements; not a hard execution timeout). The graph caps at 400 nodes/1,600 edges and provider lists at 200 per injector. No global patching. Explicit Reveal scrolls the selected host; explicit Highlight/Picker add only a pointer-transparent, `aria-hidden` temporary overlay. Picker listeners are capture-phase, intercept only the one confirming click, and are removed on selection, Escape, cancellation or timeout. On large pages results may be incomplete.
- `src/bridge.ts` and `src/protocol.ts`: fixed bundled code evaluated via Chrome's inspectedWindow API, never downloaded; 8s client timeout does not interrupt page-side execution. Wire requests and snapshots use schema version 1. The inspected page is not trusted: requests and replies have bounded runtime validation. `devtools.network.onNavigated` invalidates the document generation so an older reply cannot write panel state. Text is rendered with `textContent` and the extension has a strict local CSP.
- `src/visual.ts`: CSS perspective planes with inert paint fragments, viewport clipping, finite rect guards, focus branch traversal, graph layout with cycle fallback. Layer cap 700; rotation/zoom may clip at panel edges. Hidden elements have no visual plane unless visible owned paint yields bounds, but are inspectable via the tree.
- `src/panel.ts`: UI state, response generation guards, a virtualized/collapsible tree, explicit refresh or opt-in Follow changes. Follow changes polls only a MutationObserver revision and refreshes on detected DOM changes; it does not repeatedly rescan an unchanged application. Hidden panels stop the poll timer. Repeated refreshes coalesce to one latest follow-up; no profiler hooks or forced change detection are used. Component selection IDs are document-session scoped WeakMap identities, not DOM paths.

## Visual reconstruction (0.3.0)

The collector walks composed DOM from the body, assigns visual ownership to the nearest discovered component host, intersects overflow clipping and viewport, and emits a bounded list of boxes, geometry-only DOM frames, text fragments, images and SVG shapes. DOM frames contain only rect, clip and relative depth; they carry no HTML, attributes or text and render only when the user enables DOM boxes. Text uses Range line geometry and computed font attributes. Image capture uses a temporary detached canvas only for origin-clean pixels; SVG is restricted to a shape/attribute vocabulary. The standard tier limits capture to 650 ms, 18k visited nodes, 4,500 paint fragments and ~1.7M serialized characters; the explicit expanded tier doubles those budgets. The panel independently allowlists CSS and SVG attributes and rejects non-PNG image sources. CSP blocks remote resources.

Rendering groups fragments by owner; all fragments use the same viewport coordinate system and a shared scale. CSS perspective separates the groups by component depth. Front mode zeroes depth. This is not an exact compositor: cross-layer stacking, complex SVG references, CSS transforms, masks, custom fonts, video, background-image URLs, pseudo-elements and overlapping layout have limitations. Capture is on by default, can be disabled, and is stripped from export.

## Angular internals

Public `getComponent`, `getOwningComponent`, `getInjector`, `getDirectives`, `getDirectiveMetadata` where exposed; old `ng.probe` for View Engine. Internal DI and signal functions are guarded by capability probes and exception fallback. Signal graph index edges are normalized to per-snapshot identifiers. Older runtime fallback reads own data descriptors and recognizes `ng.isSignal` or the internal SIGNAL symbol; it never invokes a signal to compute a value. Private metadata can differ across patches; the real-version test matrix is the release gate.

References (implementation contracts, not copied code):

- https://angular.dev/tools/devtools
- https://angular.dev/tools/devtools/signals
- https://angular.dev/tools/devtools/injectors
- https://github.com/angular/angular/blob/main/packages/core/src/render3/util/global_utils.ts
- https://developer.chrome.com/docs/extensions/reference/api/devtools/inspectedWindow

## Known gaps / release gates

1. Real fixtures pass locally for Angular 12, 14–22 in development/production, plus standalone and zoneless where supported. Extend this coverage to lazy routes, projected content, nested shadow DOM, deferred views and large repeated lists.
2. Test the actual installed DevTools panel in Chrome for Testing and Chrome Stable, navigation, panel close/reopen and permission review.
3. Component identity survives reorders inside one document session using WeakMaps. A full logical forest including detached views and cross-frame/multiple-runtime support is not implemented.
4. Global DI scope comparison, instance lifetime histories and change detection profiling are not implemented. Current DI graph is a selected injector resolution chain, not a whole-app service graph.
5. Add transport schema validation/fuzz tests, render performance benchmarks, visual regression and accessibility audit before stable release.
6. No store submission yet. Do not use the synthetic screenshot as evidence of verified Angular 22 integration.
