import { collect } from "./collector.js";
import type { Request, Reply } from "./model.js";
type NavigationListener = (url: string) => void;
type NavigationEvent = {
  addListener(listener: NavigationListener): void;
  removeListener(listener: NavigationListener): void;
};
type InspectedWindow = {
  eval(
    expression: string,
    callback: (
      result: unknown,
      exception?: {
        isException?: boolean;
        isError?: boolean;
        description?: string;
        value?: string;
      },
    ) => void,
  ): void;
  onNavigated?: NavigationEvent;
};
type DevtoolsChrome = { devtools: { inspectedWindow: InspectedWindow } };
type OptionalDevtoolsChrome = {
  devtools?: { inspectedWindow?: InspectedWindow };
};
declare const chrome: DevtoolsChrome;
export function inspect<T extends Reply>(request: Request): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      reject(new Error("The inspected page did not respond."));
    }, 8000);
    try {
      chrome.devtools.inspectedWindow.eval(
        `(${collect.toString()})(${JSON.stringify(request)})`,
        (result, error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (error?.isException || error?.isError) {
            reject(
              new Error(
                "Cannot inspect this page. Reload or open an Angular development application.",
              ),
            );
            return;
          }
          if (!result || typeof result !== "object") {
            reject(new Error("Invalid runtime response."));
            return;
          }
          resolve(result as T);
        },
      );
    } catch (e) {
      clearTimeout(timer);
      settled = true;
      reject(e);
    }
  });
}
/** Subscribe only when the real DevTools navigation event is exposed. */
export function subscribeNavigation(
  listener: (url: string) => void,
): () => void {
  const event = (
    globalThis as typeof globalThis & { chrome?: OptionalDevtoolsChrome }
  ).chrome?.devtools?.inspectedWindow?.onNavigated;
  if (
    !event ||
    typeof event.addListener !== "function" ||
    typeof event.removeListener !== "function"
  )
    return () => {};
  const guarded: NavigationListener = (url) => {
    try {
      listener(typeof url === "string" ? url : "");
    } catch {}
  };
  try {
    event.addListener(guarded);
    return () => {
      try {
        event.removeListener(guarded);
      } catch {}
    };
  } catch {
    return () => {};
  }
}
