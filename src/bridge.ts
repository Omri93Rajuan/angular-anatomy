import type { Request, Reply } from "./model.js";
import { validateReply, validateRequest } from "./protocol.js";

let documentGeneration = 0;
let runtimeSource: Promise<string> | null = null;
type NavigationListener = (url: string) => void;

function loadRuntime(): Promise<string> {
  if (!runtimeSource) {
    const url = globalThis.chrome.runtime.getURL("runtime.js");
    runtimeSource = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error("Could not load the packaged runtime.");
      const source = await response.text();
      if (
        !source ||
        source.length > 2_000_000 ||
        /\bimport\s*(?:\(|['"])/.test(source)
      )
        throw new Error("Invalid packaged runtime.");
      return source;
    });
  }
  return runtimeSource;
}
export function inspect<T extends Reply>(request: Request): Promise<T> {
  if (!validateRequest(request))
    return Promise.reject(new Error("Invalid inspection request."));
  const generation = documentGeneration;
  // Keep the wire protocol independently versioned from extension releases.
  const wireRequest = { schema: 1, ...request };
  return loadRuntime().then(
    (source) =>
      new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          settled = true;
          reject(new Error("The inspected page did not respond."));
        }, 8000);
        try {
          chrome.devtools.inspectedWindow.eval(
            `(()=>{${source};try{return __AngularAnatomyRuntime.run(${JSON.stringify(wireRequest)});}finally{delete globalThis.__AngularAnatomyRuntime;}})()`,
            (result, error) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              if (generation !== documentGeneration) {
                reject(
                  new Error("The inspected page navigated; retry the request."),
                );
                return;
              }
              if (error?.isException || error?.isError) {
                reject(
                  new Error(
                    "Cannot inspect this page. Reload or open an Angular development application.",
                  ),
                );
                return;
              }
              if (!validateReply(result)) {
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
      }),
  );
}
/** Full-document navigation only. SPA routes do not emit this DevTools event. */
export function subscribeNavigation(
  listener: (url: string) => void,
): () => void {
  const event = globalThis.chrome?.devtools?.network?.onNavigated;
  if (
    !event ||
    typeof event.addListener !== "function" ||
    typeof event.removeListener !== "function"
  )
    return () => {};
  const guarded: NavigationListener = (url) => {
    documentGeneration++;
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
