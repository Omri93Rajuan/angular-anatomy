# Angular Anatomy product plan

## Product target

Provide Angular developers with a local Chrome DevTools view that makes the running UI explorable as an interactive 3D anatomy: select from the page or tree, see visual layers, understand ownership, DI and signals, and safely follow live application changes. The reference quality bar is React Anatomy; Angular runtime boundaries and the local-first privacy model remain non-negotiable.

## Delivery plan

| Milestone            | Status      | Acceptance criteria                                                                                                                                                                                                                                 |
| -------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation           | Complete    | MV3 extension, no host permissions or telemetry, bounded and sanitized visual capture, Angular 12/14–22 runtime fixtures.                                                                                                                           |
| Explore              | Complete    | Collapsible virtual tree, selection restoration, focus branch, Reveal, page picker and temporary highlight.                                                                                                                                         |
| Live awareness       | Complete    | Navigation marks the snapshot stale; Follow changes refreshes after navigation and a local MutationObserver revision for page updates. Changed components are marked in the tree and 3D scene after a refresh.                                      |
| Visual depth         | In progress | Geometry-only DOM boxes now render as opt-in relative-depth planes without executing page HTML or collecting external URLs. Next: compare screenshots on nested layouts, clipping and repeated lists, then improve wrapper grouping and auto-depth. |
| Production readiness | Next        | Installed-extension E2E in headed Chrome, visual regression, accessibility audit, large-scene benchmark, lazy/projection/shadow-DOM fixtures and store review.                                                                                      |

## Guardrails

- The extension never loads remote code, sends telemetry, invokes application signal functions or calls `injector.get`.
- Picking/highlighting is explicit and temporary. It must never capture form values, editable content or application clicks beyond the single user-confirmed picker click.
- Every new visual feature needs a hard item, byte and time budget, a partial-result message and a contract test.
- “React-like” means comparable exploration quality, not copying React Fiber internals or loosening Angular Anatomy’s security model.
