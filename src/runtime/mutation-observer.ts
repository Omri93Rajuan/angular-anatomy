import type { Reply, Request } from "../model.js";

type WatchState = { revision: number; observer: MutationObserver };
const key = Symbol.for("angular-anatomy.watch.v1");

/** Handles lightweight follow-change requests without invoking discovery. */
export function dispatchWatch(request: Request): Reply | undefined {
  if (!request.kind.startsWith("watch-")) return undefined;
  const root = document.documentElement as unknown as HTMLElement & {
    [key]?: WatchState;
  };
  if (request.kind === "watch-stop") {
    root[key]?.observer.disconnect();
    delete root[key];
    return { watching: false, revision: 0 };
  }
  if (request.kind === "watch-result")
    return { watching: !!root[key], revision: root[key]?.revision || 0 };
  if (root[key]) return { watching: true, revision: root[key]!.revision };
  const state = {
    revision: 0,
    observer: undefined as unknown as MutationObserver,
  };
  state.observer = new MutationObserver((changes) => {
    if (
      changes.some(
        (change) => change.type === "childList" || change.type === "attributes",
      )
    )
      state.revision++;
  });
  state.observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class", "style", "hidden", "open", "aria-expanded"],
  });
  root[key] = state;
  return { watching: true, revision: 0 };
}
