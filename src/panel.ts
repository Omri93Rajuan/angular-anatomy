import { inspect, subscribeNavigation } from "./bridge.js";
import {
  Scene,
  element,
  branch,
  renderGraph,
  injectorGraph,
} from "./visual.js";
import type { Snapshot, Detail, ComponentNode } from "./model.js";
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const view = $("view"),
  scene = new Scene(view),
  tree = $("tree"),
  detailEl = $("detail"),
  legend = $("legend"),
  status = $("status"),
  runtimeBadge = $("runtime-badge");
const search = $<HTMLInputElement>("search"),
  live = $<HTMLInputElement>("live"),
  values = $<HTMLInputElement>("values"),
  focus = $<HTMLInputElement>("focus"),
  wrappers = $<HTMLInputElement>("wrappers"),
  autoDepth = $<HTMLInputElement>("auto-depth"),
  spread = $<HTMLInputElement>("spread"),
  zoom = $<HTMLInputElement>("zoom"),
  labels = $<HTMLSelectElement>("labels");
const treeTitle = $("tree-title"),
  domOnlyBanner = $("dom-only-banner"),
  domOnlyHelp = $<HTMLButtonElement>("dom-only-help"),
  domOnlyHelpText = $("dom-only-help-text"),
  domOnlyDismiss = $<HTMLButtonElement>("dom-only-dismiss");
const exportNote = $("export-note") as HTMLDialogElement,
  exportNoteDismiss = $<HTMLInputElement>("export-note-dismiss");
try {
  document.body.dataset.theme =
    (
      globalThis as {
        chrome?: { devtools?: { panels?: { themeName?: string } } };
      }
    ).chrome?.devtools?.panels?.themeName === "light"
      ? "light"
      : "dark";
} catch {
  document.body.dataset.theme = "dark";
}
type InspectionMode = "angular" | "dom-only";
let snapshot: Snapshot | null = null,
  detail: Detail | null = null,
  selected: string | null = null,
  viewMode = "components",
  mode: InspectionMode = "angular",
  generation = 0,
  refreshing = false,
  queuedRefresh: "standard" | "expanded" | null = null,
  detailRequest = 0,
  signalSelection: string | null = null,
  picking = false,
  pickTimer: number | undefined,
  watchRevision = 0,
  watchTimer: number | undefined,
  changed = new Set<string>(),
  hovered: string | null = null,
  angularAvailable = false,
  runtimeVersion = "0";
let domOnlyDismissed = false;
try {
  domOnlyDismissed = sessionStorage.getItem("aa-dom-only-dismissed") === "1";
} catch {}
const collapsed = new Set<string>();
let treeScrollTop = 0;
let visibleTreeNodes: ComponentNode[] = [];
const treeRowHeight = 28;
function message(text: string) {
  status.textContent = text;
}
const angularControlIds = [
  "pick",
  "export",
  "front",
  "reset",
  "capture-more",
  "highlight",
  "reveal",
] as const;
const angularInputIds = [
  "live",
  "values",
  "focus",
  "wrappers",
  "capture",
  "auto-depth",
  "spread",
  "zoom",
  "search",
] as const;
function setAngularAvailability(available: boolean) {
  angularAvailable = available;
  for (const id of angularControlIds)
    $<HTMLButtonElement>(id).disabled = !available;
  for (const id of angularInputIds)
    $<HTMLInputElement>(id).disabled = !available;
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-mode]",
  ))
    button.disabled = !available;
  if (available) spread.disabled = autoDepth.checked;
}
function updateSliderLabels() {
  $("spread-value").textContent = spread.value;
  $("zoom-value").textContent = `${zoom.value}%`;
  spread.setAttribute(
    "aria-valuetext",
    `${spread.value} pixels between depth levels`,
  );
  zoom.setAttribute("aria-valuetext", `${zoom.value}% zoom`);
}
function angularMajor() {
  return Number(runtimeVersion.split(".")[0]) || 0;
}
function setTabAvailability() {
  const injectors = document.querySelector<HTMLButtonElement>(
    '[data-mode="injectors"]',
  )!;
  const signals = document.querySelector<HTMLButtonElement>(
    '[data-mode="signals"]',
  )!;
  injectors.disabled = !angularAvailable || mode === "dom-only";
  injectors.title =
    mode === "dom-only"
      ? "Injectors aren't available in DOM-only mode."
      : "Inspect injector resolution and providers.";
  signals.disabled =
    !angularAvailable || mode === "dom-only" || angularMajor() < 16;
  signals.title =
    mode === "dom-only"
      ? "Signals aren't available in DOM-only mode."
      : angularMajor() < 16
        ? "Signals require Angular 16+."
        : "Inspect available Angular signals.";
  if (
    (injectors.disabled && viewMode === "injectors") ||
    (signals.disabled && viewMode === "signals")
  ) {
    viewMode = "components";
    for (const button of document.querySelectorAll<HTMLButtonElement>(
      "[data-mode]",
    ))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.mode === viewMode),
      );
  }
}
function renderDomOnlyNotice() {
  const visible = mode === "dom-only" && !domOnlyDismissed;
  domOnlyBanner.hidden = !visible;
  if (!visible) {
    domOnlyHelpText.hidden = true;
    domOnlyHelp.setAttribute("aria-expanded", "false");
  }
}
function displayName(node: ComponentNode) {
  return mode === "dom-only" && node.kind === "dom"
    ? `<${node.tag}>`
    : node.name;
}
function renderRuntimeState(next: Snapshot) {
  const hasDomFallback = next.nodes.some((node) => node.kind === "dom");
  runtimeVersion = next.version;
  mode = hasDomFallback ? "dom-only" : "angular";
  const debug = next.capabilities.legacy
    ? "Legacy debug API"
    : next.capabilities.components
      ? "Debug APIs"
      : "Limited runtime";
  if (next.status === "not-angular") {
    runtimeBadge.dataset.state = "missing";
    runtimeBadge.textContent = "Not an Angular application";
    runtimeBadge.title =
      "No Angular runtime marker or debug API was found in this tab.";
    setAngularAvailability(false);
    treeTitle.textContent = "Components";
    search.placeholder = "Filter components…";
    search.setAttribute("aria-label", "Filter components");
    setTabAvailability();
    renderDomOnlyNotice();
    return;
  }
  setAngularAvailability(true);
  treeTitle.textContent = mode === "dom-only" ? "Elements" : "Components";
  search.placeholder =
    mode === "dom-only" ? "Filter elements…" : "Filter components…";
  search.setAttribute(
    "aria-label",
    mode === "dom-only" ? "Filter elements" : "Filter components",
  );
  runtimeBadge.dataset.state = mode === "dom-only" ? "limited" : "ready";
  runtimeBadge.textContent = mode === "dom-only" ? "DOM-only mode" : debug;
  runtimeBadge.title =
    mode === "angular"
      ? "The component tree and available Angular debug APIs can be inspected."
      : "Showing DOM structure only because Angular debug APIs aren't available. Component names, inputs and injectors aren't inspected.";
  setTabAvailability();
  renderDomOnlyNotice();
}
function componentPath(node: ComponentNode, nodes: ComponentNode[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const path: string[] = [];
  let current: ComponentNode | undefined = node;
  for (let depth = 0; current && depth < 50; depth++) {
    path.push(`${current.name}<${current.tag}>`);
    current = current.parent ? byId.get(current.parent) : undefined;
  }
  return path.reverse().join(" › ");
}
function restoreSelection(
  previous: ComponentNode | undefined,
  previousNodes: ComponentNode[],
  nextNodes: ComponentNode[],
) {
  if (!previous) return nextNodes[0]?.id || null;
  const exact = nextNodes.find(
    (n) =>
      n.id === previous.id &&
      n.name === previous.name &&
      n.tag === previous.tag,
  );
  if (exact) return exact.id;
  const path = componentPath(previous, previousNodes);
  const candidates = nextNodes.filter(
    (n) =>
      n.name === previous.name &&
      n.tag === previous.tag &&
      componentPath(n, nextNodes) === path,
  );
  if (!candidates.length) return nextNodes[0]?.id || null;
  const cx = previous.rect.x + previous.rect.w / 2,
    cy = previous.rect.y + previous.rect.h / 2;
  candidates.sort(
    (a, b) =>
      Math.hypot(a.rect.x + a.rect.w / 2 - cx, a.rect.y + a.rect.h / 2 - cy) -
      Math.hypot(b.rect.x + b.rect.w / 2 - cx, b.rect.y + b.rect.h / 2 - cy),
  );
  return candidates[0]!.id;
}
function changedNodes(previous: ComponentNode[], next: ComponentNode[]) {
  const before = new Map(previous.map((n) => [n.id, n]));
  return new Set(
    next
      .filter((n) => {
        const old = before.get(n.id);
        return (
          !!old &&
          (old.name !== n.name ||
            old.tag !== n.tag ||
            old.parent !== n.parent ||
            Math.abs(old.rect.x - n.rect.x) > 0.5 ||
            Math.abs(old.rect.y - n.rect.y) > 0.5 ||
            Math.abs(old.rect.w - n.rect.w) > 0.5 ||
            Math.abs(old.rect.h - n.rect.h) > 0.5)
        );
      })
      .map((n) => n.id),
  );
}
function ancestorIds(nodes: ComponentNode[], id: string | null) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const ancestors = new Set<string>();
  let parent = id ? byId.get(id)?.parent : null;
  while (parent && !ancestors.has(parent)) {
    ancestors.add(parent);
    parent = byId.get(parent)?.parent || null;
  }
  return ancestors;
}
function setHovered(id: string | null) {
  if (hovered === id) return;
  hovered = id;
  scene.setHovered(id);
  renderTree();
}
function addKV(key: string, value: string, parent = detailEl) {
  const row = element("div", undefined, "kv");
  row.append(element("span", key), element("span", value));
  parent.append(row);
}
function textNote(text: string) {
  detailEl.append(element("p", text, "muted"));
}
function title(text: string) {
  detailEl.append(element("h3", text));
}
function detailSection(name: string, open = false) {
  const section = element("details") as HTMLDetailsElement;
  section.open = open;
  section.append(element("summary", name));
  detailEl.append(section);
  return section;
}
function renderDetail() {
  detailEl.replaceChildren();
  const n = snapshot?.nodes.find((n) => n.id === selected);
  $<HTMLButtonElement>("reveal").disabled = !n;
  $<HTMLButtonElement>("highlight").disabled = !n;
  if (!n) {
    values.closest("label")!.hidden = true;
    textNote("Choose a component to inspect its runtime metadata.");
    return;
  }
  if (n.kind === "dom") {
    title(`<${n.tag}>`);
    values.closest("label")!.hidden = true;
    const overview = detailSection("Overview", true);
    addKV("Type", "HTML element (no Angular component detected)", overview);
    addKV(
      "Host size",
      `${Math.round(n.rect.w)} × ${Math.round(n.rect.h)}`,
      overview,
    );
    if (n.dom?.likelyComponent) {
      const badge = element("span", "Likely component", "chip");
      badge.title =
        "Inferred from tag name and _nghost attribute — not verified Angular data";
      overview.append(badge);
    }
    const dom = detailSection("DOM", true);
    addKV("Tag", `<${n.tag}>`, dom);
    if (n.dom?.id) addKV("id", n.dom.id, dom);
    if (n.dom?.classes.length) addKV("Classes", n.dom.classes.join(" "), dom);
    for (const attribute of n.dom?.attributes || [])
      addKV(attribute.name, attribute.value || "(empty)", dom);
    const box = detailSection("Computed box");
    if (n.dom?.box) {
      addKV("Margin", n.dom.box.margin, box);
      addKV("Border", n.dom.box.border, box);
      addKV("Padding", n.dom.box.padding, box);
      addKV("Content", n.dom.box.content, box);
    }
    const angular = detailSection("Angular");
    angular.append(
      element(
        "p",
        "Inputs, outputs and injector aren't available in DOM-only mode. Run a development build to see them.",
        "muted",
      ),
    );
    return;
  }
  title(n.name);
  addKV("Host", `<${n.tag}>`);
  addKV("Angular", n.version);
  addKV("Strategy", n.strategy);
  addKV(
    "Standalone",
    n.standalone === null ? "Unavailable" : String(n.standalone),
  );
  addKV("Host size", `${Math.round(n.rect.w)} × ${Math.round(n.rect.h)}`);
  if (n.directives.length) {
    title("Directives");
    for (const d of n.directives) detailEl.append(element("span", d, "chip"));
  }
  if (!detail) {
    values.closest("label")!.hidden = true;
    textNote("Loading runtime detail…");
    return;
  }
  if (viewMode === "injectors" || viewMode === "components") {
    title("Injector resolution");
    if (!detail.injectors.length) textNote("Injector information unavailable.");
    for (const i of detail.injectors) {
      const group = element("details");
      group.id = `provider-${i.id}`;
      group.append(element("summary", `${i.name} · ${i.kind}`));
      if (i.providers === null)
        group.append(element("p", "Provider discovery unavailable.", "muted"));
      else if (!i.providers.length)
        group.append(element("p", "No recorded providers.", "muted"));
      else
        for (const p of i.providers)
          group.append(
            element("span", p.name + (p.multi ? " (multi)" : ""), "chip"),
          );
      detailEl.append(group);
    }
    title("Recorded dependencies");
    if (detail.dependencies === null)
      textNote(
        "Dependency records unavailable. No service is instantiated by this tool.",
      );
    else if (!detail.dependencies.length) textNote("No recorded dependencies.");
    else
      for (const d of detail.dependencies) {
        addKV(
          d.name,
          [
            d.injectorId
              ? detail.injectors.find((i) => i.id === d.injectorId)?.name
              : "Source unknown",
            d.instanceId ? `local identity ${d.instanceId}` : "",
            ...d.flags,
          ]
            .filter(Boolean)
            .join(" · "),
        );
      }
  }
  if (viewMode === "signals" || viewMode === "components") {
    title("Signals");
    textNote(detail.signals.note);
    if (signalSelection) {
      const n = detail.signals.nodes.find((n) => n.id === signalSelection);
      if (n) {
        addKV("Selected", n.name);
        addKV("Kind", n.kind);
        if (n.value !== undefined) addKV("Value", n.value);
        const incoming = detail.signals.edges
          .filter((e) => e.consumer === n.id)
          .map(
            (e) =>
              detail!.signals.nodes.find((v) => v.id === e.producer)?.name ||
              e.producer,
          );
        const outgoing = detail.signals.edges
          .filter((e) => e.producer === n.id)
          .map(
            (e) =>
              detail!.signals.nodes.find((v) => v.id === e.consumer)?.name ||
              e.consumer,
          );
        addKV("Reads", incoming.join(", ") || "—");
        addKV("Used by", outgoing.join(", ") || "—");
      }
    }
    for (const s of detail.signals.nodes) {
      const b = element("button", `${s.name} · ${s.kind}`, "chip");
      b.addEventListener("click", () => {
        signalSelection = s.id;
        renderDetail();
      });
      detailEl.append(b);
    }
  }
  values.closest("label")!.hidden = !detail.signals.nodes.length;
  for (const w of detail.warnings) textNote(w);
}
function renderTree() {
  tree.replaceChildren();
  const q = search.value.toLowerCase().trim(),
    nodes = snapshot?.nodes || [],
    byId = new Map(nodes.map((n) => [n.id, n])),
    children = new Map<string | null, ComponentNode[]>();
  for (const n of nodes) {
    const parent = byId.has(n.parent || "") ? n.parent : null;
    const list = children.get(parent) || [];
    list.push(n);
    children.set(parent, list);
  }
  const matched = new Set(
    nodes
      .filter(
        (n) => !q || `${displayName(n)} ${n.tag}`.toLowerCase().includes(q),
      )
      .map((n) => n.id),
  );
  const visible: ComponentNode[] = [];
  const visit = (node: ComponentNode) => {
    if (q) {
      if (matched.has(node.id)) visible.push(node);
      for (const child of children.get(node.id) || []) visit(child);
      return;
    }
    visible.push(node);
    if (collapsed.has(node.id)) return;
    for (const child of children.get(node.id) || []) visit(child);
  };
  for (const root of children.get(null) || []) visit(root);
  visibleTreeNodes = visible;
  const ancestors = ancestorIds(nodes, selected);
  $("count").textContent = q
    ? `${visible.length}/${nodes.length}`
    : String(nodes.length);
  const first = Math.max(0, Math.floor(treeScrollTop / treeRowHeight) - 8),
    last = Math.min(
      visible.length,
      Math.ceil((treeScrollTop + tree.clientHeight) / treeRowHeight) + 8,
    );
  const spacer = element("div");
  spacer.style.height = `${visible.length * treeRowHeight}px`;
  spacer.style.position = "relative";
  const frag = document.createDocumentFragment();
  for (let index = first; index < last; index++) {
    const n = visible[index]!;
    const hasChildren = (children.get(n.id) || []).length > 0;
    const item = element("div");
    item.setAttribute("role", "listitem");
    item.style.cssText = `position:absolute;top:${index * treeRowHeight}px;left:0;right:0;height:${treeRowHeight}px`;
    const b = element(
      "button",
      undefined,
      `tree-item${n.kind === "dom" ? " dom-node" : ""}${changed.has(n.id) ? " changed" : ""}${n.id === hovered ? " hovered" : ""}${ancestors.has(n.id) ? " ancestor" : ""}`,
    );
    b.setAttribute("role", "treeitem");
    b.setAttribute("aria-selected", String(n.id === selected));
    b.style.paddingLeft = `${6 + Math.min(n.depth, 12) * 11}px`;
    b.dataset.id = n.id;
    b.setAttribute("aria-current", String(n.id === selected));
    b.title =
      n.kind === "dom"
        ? `<${n.tag}> — DOM-only mode, not a verified Angular component`
        : `${n.name} <${n.tag}>`;
    if (hasChildren) {
      const toggle = element(
        "span",
        collapsed.has(n.id) ? "›" : "⌄",
        "tree-toggle",
      );
      const change = () => {
        if (collapsed.has(n.id)) collapsed.delete(n.id);
        else collapsed.add(n.id);
        renderTree();
      };
      toggle.setAttribute("role", "button");
      toggle.tabIndex = 0;
      toggle.setAttribute(
        "aria-label",
        `${collapsed.has(n.id) ? "Expand" : "Collapse"} ${n.name}`,
      );
      toggle.setAttribute("aria-expanded", String(!collapsed.has(n.id)));
      toggle.addEventListener("click", (event) => {
        event.stopPropagation();
        change();
      });
      toggle.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          change();
        }
      });
      b.append(toggle);
      b.setAttribute("aria-expanded", String(!collapsed.has(n.id)));
    } else b.append(element("i", "◇"));
    b.append(element("span", displayName(n)));
    b.addEventListener("click", () => select(n.id));
    b.addEventListener("pointerenter", () => setHovered(n.id));
    b.addEventListener("pointerleave", () => setHovered(null));
    if (ancestors.has(n.id)) {
      b.dataset.ancestor = "true";
      b.title += " · Ancestor of selected element";
    }
    item.append(b);
    frag.append(item);
  }
  spacer.append(frag);
  tree.append(spacer);
}
function renderView() {
  const s = snapshot;
  $("controls").hidden = viewMode !== "components";
  $("controls").style.display = viewMode === "components" ? "flex" : "none";
  if (!s) {
    scene.clear();
    view.replaceChildren(element("div", "No snapshot available.", "empty"));
    return;
  }
  if (viewMode === "components") {
    let nodes = s.nodes;
    if (focus.checked && selected) {
      const ids = branch(nodes, selected);
      nodes = nodes.filter((n) => ids.has(n.id));
    }
    const count = scene.render(
      s,
      nodes,
      selected,
      changed,
      (id) => select(id, true),
      setHovered,
    );
    const skipped = s.visual?.omitted || 0;
    legend.textContent = `${count} layers · ${changed.size} changed since last capture · ${skipped} elements skipped${skipped ? " (unsupported, private or cross-origin)" : ""}`;
    return;
  }
  scene.clear();
  if (!detail) {
    view.replaceChildren(
      element(
        "div",
        "Select a component to inspect its runtime graph.",
        "empty",
      ),
    );
    legend.textContent = "";
    return;
  }
  if (viewMode === "injectors") {
    const g = injectorGraph(detail);
    renderGraph(view, g.nodes, g.edges, (id) => {
      const item = document.getElementById(
        `provider-${id}`,
      ) as HTMLDetailsElement | null;
      if (item) {
        item.open = true;
        item.scrollIntoView({ block: "nearest" });
      }
    });
    legend.textContent =
      "Arrows follow injector lookup order; provider lists are in the inspector.";
  } else {
    const g = detail.signals;
    renderGraph(view, g.nodes, g.edges, (id) => {
      signalSelection = id;
      renderDetail();
    });
    legend.textContent = g.note;
  }
}
async function loadDetail() {
  const id = selected;
  if (!id) return;
  const req = ++detailRequest;
  try {
    const result = await inspect<Detail>({
      kind: "detail",
      id,
      values: values.checked,
    });
    if (req !== detailRequest || selected !== id) return;
    if (
      !Array.isArray(result.injectors) ||
      !Array.isArray(result.signals?.nodes)
    )
      throw Error("Invalid detail response");
    detail = result;
    renderDetail();
    if (viewMode !== "components") renderView();
  } catch (e) {
    if (req === detailRequest) {
      detail = null;
      renderDetail();
      textNote(e instanceof Error ? e.message : "Detail unavailable.");
    }
  }
}
function select(id: string, scrollTree = false) {
  if (selected === id && detail) return;
  selected = id;
  detail = null;
  signalSelection = null;
  detailRequest++;
  renderTree();
  renderDetail();
  renderView();
  if (scrollTree) {
    const index = visibleTreeNodes.findIndex((node) => node.id === id);
    if (index >= 0)
      tree.scrollTop = Math.max(
        0,
        index * treeRowHeight - tree.clientHeight / 2,
      );
  }
  void loadDetail();
}
async function refresh(visualBudget: "standard" | "expanded" = "standard") {
  if (refreshing) {
    // Coalesce bursts into one follow-up, retaining the only request that can
    // increase collected data. Chrome's inspectedWindow API cannot abort eval.
    queuedRefresh =
      queuedRefresh === "expanded" || visualBudget === "expanded"
        ? "expanded"
        : "standard";
    return;
  }
  refreshing = true;
  const g = ++generation;
  try {
    const next = await inspect<Snapshot>({
      kind: "snapshot",
      visual: $<HTMLInputElement>("capture").checked,
      ...(visualBudget === "expanded" ? { visualBudget } : {}),
    });
    if (g !== generation) return;
    if (next.schema !== 1 || !Array.isArray(next.nodes) || !next.capabilities)
      throw Error("Unsupported snapshot");
    renderRuntimeState(next);
    const previousNodes = snapshot?.nodes || [],
      prev = previousNodes.find((n) => n.id === selected);
    changed = changedNodes(previousNodes, next.nodes);
    if (!$<HTMLInputElement>("capture").checked) delete next.visual;
    snapshot = next;
    const restored = restoreSelection(prev, previousNodes, next.nodes);
    if (restored !== selected) {
      selected = restored;
      signalSelection = null;
    }
    status.dataset.stale = "false";
    detail = null;
    detailRequest++;
    $("version").textContent = `Angular ${next.version}`;
    message(
      [
        next.status === "not-angular"
          ? "Angular was not detected."
          : next.status === "limited"
            ? "Angular runtime inspection is limited."
            : `${next.nodes.length} components · ${next.scanned} elements scanned`,
        ...next.warnings,
      ].join(" | "),
    );
    $<HTMLButtonElement>("capture-more").disabled =
      !next.visual?.truncated || visualBudget === "expanded";
    $<HTMLButtonElement>("capture-more").title = next.visual?.truncated
      ? "Capture more visible page appearance with a larger local budget"
      : "Nothing more to capture";
    renderTree();
    renderDetail();
    renderView();
    if (selected) await loadDetail();
  } catch (e) {
    runtimeBadge.dataset.state = "error";
    runtimeBadge.textContent = "Inspection unavailable";
    runtimeBadge.title =
      "Reload the inspected page or open an Angular development application.";
    setAngularAvailability(false);
    message(e instanceof Error ? e.message : "Inspection failed.");
  } finally {
    refreshing = false;
    const next = queuedRefresh;
    queuedRefresh = null;
    if (next) void refresh(next);
  }
}
$("capture").addEventListener("change", () => {
  if (snapshot) {
    delete snapshot.visual;
    renderView();
  }
  void refresh();
});
$("capture-more").addEventListener("click", () => void refresh("expanded"));
$("front").addEventListener("click", () => {
  const front = $("front").getAttribute("aria-pressed") !== "true";
  $("front").setAttribute("aria-pressed", String(front));
  scene.setFront(front);
});
labels.addEventListener("change", () => {
  scene.setLabels(labels.value as "all" | "focus" | "off");
  renderView();
});
wrappers.addEventListener("change", () => {
  scene.setWrappers(wrappers.checked);
  renderView();
});
autoDepth.addEventListener("change", () => {
  spread.disabled = autoDepth.checked;
  scene.setAutoDepth(autoDepth.checked);
  renderView();
});
view.addEventListener("scenezoom", (e) => {
  zoom.value = String((e as CustomEvent<number>).detail);
});
tree.addEventListener("scroll", () => {
  treeScrollTop = tree.scrollTop;
  renderTree();
});
tree.addEventListener("keydown", (event) => {
  const rows = [...tree.querySelectorAll<HTMLButtonElement>("[role=treeitem]")];
  const current = document.activeElement as HTMLButtonElement | null;
  if (!current) return;
  const index = rows.indexOf(current!);
  if (index < 0) return;
  const move = (next: number) => {
    event.preventDefault();
    rows[Math.max(0, Math.min(rows.length - 1, next))]?.focus();
  };
  if (event.key === "ArrowDown") move(index + 1);
  else if (event.key === "ArrowUp") move(index - 1);
  else if (event.key === "Home") move(0);
  else if (event.key === "End") move(rows.length - 1);
  else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    const id = current.dataset.id;
    const toggle = current.querySelector<HTMLElement>(".tree-toggle");
    if (!id || !toggle) return;
    const isCollapsed = collapsed.has(id);
    if (
      (event.key === "ArrowRight" && isCollapsed) ||
      (event.key === "ArrowLeft" && !isCollapsed)
    ) {
      event.preventDefault();
      toggle.click();
    }
  }
});
$("refresh").addEventListener("click", () => void refresh());
search.addEventListener("input", renderTree);
focus.addEventListener("change", renderView);
values.addEventListener("change", () => {
  detail = null;
  signalSelection = null;
  renderDetail();
  void loadDetail();
});
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-mode]"))
  b.addEventListener("click", () => {
    viewMode = b.dataset.mode || "components";
    for (const o of document.querySelectorAll<HTMLButtonElement>("[data-mode]"))
      o.setAttribute("aria-pressed", String(o.dataset.mode === viewMode));
    renderDetail();
    renderView();
  });
const settings = () => {
  updateSliderLabels();
  scene.settings(Number(zoom.value), Number(spread.value));
};
spread.addEventListener("input", settings);
zoom.addEventListener("input", settings);
for (const [input, defaultValue] of [
  [spread, "60"],
  [zoom, "90"],
] as const)
  input.addEventListener("dblclick", () => {
    input.value = defaultValue;
    settings();
  });
$("reset").addEventListener("click", () => {
  zoom.value = "90";
  spread.value = "60";
  settings();
  scene.reset();
});
domOnlyHelp.addEventListener("click", () => {
  domOnlyHelpText.hidden = !domOnlyHelpText.hidden;
  domOnlyHelp.setAttribute("aria-expanded", String(!domOnlyHelpText.hidden));
});
domOnlyDismiss.addEventListener("click", () => {
  domOnlyDismissed = true;
  try {
    sessionStorage.setItem("aa-dom-only-dismissed", "1");
  } catch {}
  renderDomOnlyNotice();
});
$("reveal").addEventListener("click", async () => {
  if (!selected) return;
  try {
    const r = await inspect<{ revealed: boolean }>({
      kind: "reveal",
      id: selected,
    });
    message(
      r.revealed
        ? "Selected host scrolled into view."
        : "Host disappeared. Refresh the tree.",
    );
  } catch {
    message("Could not reveal the host.");
  }
});
$("highlight").addEventListener("click", async () => {
  if (!selected) return;
  try {
    const r = await inspect<{ highlighted: boolean }>({
      kind: "highlight",
      id: selected,
      durationMs: 1200,
    });
    message(
      r.highlighted
        ? "Selected host highlighted on the page."
        : "Host disappeared. Refresh the tree.",
    );
  } catch {
    message("Could not highlight the host.");
  }
});
function setPicking(active: boolean) {
  picking = active;
  const button = $<HTMLButtonElement>("pick");
  button.setAttribute("aria-pressed", String(active));
  button.textContent = active ? "Cancel pick" : "Pick on page";
}
async function pollPick() {
  if (!picking) return;
  try {
    const result = await inspect<{
      picking: "active" | "selected" | "cancelled";
      id?: string;
    }>({ kind: "pick-result" });
    if (!picking) return;
    if (result.picking === "active") {
      pickTimer = setTimeout(() => void pollPick(), 120);
      return;
    }
    setPicking(false);
    if (result.picking === "selected" && result.id) {
      select(result.id);
      message("Component selected from the page.");
    } else message("Page pick cancelled.");
  } catch {
    setPicking(false);
    message("Page pick failed.");
  }
}
$("pick").addEventListener("click", async () => {
  if (picking) {
    if (pickTimer !== undefined) clearTimeout(pickTimer);
    try {
      await inspect<{ picking: "cancelled" }>({ kind: "pick-cancel" });
    } catch {}
    setPicking(false);
    message("Page pick cancelled.");
    return;
  }
  try {
    const result = await inspect<{ picking: "active" }>({
      kind: "pick-start",
      timeoutMs: 15000,
    });
    if (result.picking === "active") {
      setPicking(true);
      message("Move over a component and click it. Press Escape to cancel.");
      void pollPick();
    }
  } catch {
    message("Could not start page pick.");
  }
});
function exportSnapshot() {
  if (!snapshot) return;
  const clean = detail
    ? {
        ...detail,
        signals: {
          ...detail.signals,
          nodes: detail.signals.nodes.map(({ value, ...n }) => n),
        },
      }
    : null;
  const blob = new Blob(
    [
      JSON.stringify(
        {
          snapshot: (({ visual, ...metadata }) => metadata)(snapshot),
          detail: clean,
        },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const url = URL.createObjectURL(blob),
    a = element("a");
  a.href = url;
  a.download = "angular-anatomy.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$("export").addEventListener("click", () => {
  try {
    if (sessionStorage.getItem("aa-export-notice") === "1")
      return exportSnapshot();
  } catch {}
  exportNote.showModal();
});
$("export-confirm").addEventListener("click", () => {
  if (exportNoteDismiss.checked)
    try {
      sessionStorage.setItem("aa-export-notice", "1");
    } catch {}
  exportSnapshot();
});
async function stopWatching() {
  if (watchTimer !== undefined) clearTimeout(watchTimer);
  watchTimer = undefined;
  try {
    await inspect<{ watching: boolean; revision: number }>({
      kind: "watch-stop",
    });
  } catch {}
}
async function pollWatch() {
  if (!live.checked || document.hidden) return;
  try {
    const result = await inspect<{ watching: boolean; revision: number }>({
      kind: "watch-result",
    });
    if (!live.checked) return;
    if (!result.watching) {
      void startWatching();
      return;
    }
    if (result.revision !== watchRevision) {
      watchRevision = result.revision;
      void refresh();
    }
  } catch {
  } finally {
    if (live.checked) watchTimer = setTimeout(() => void pollWatch(), 350);
  }
}
async function startWatching() {
  try {
    const result = await inspect<{ watching: boolean; revision: number }>({
      kind: "watch-start",
    });
    watchRevision = result.revision;
    if (live.checked && watchTimer === undefined)
      watchTimer = setTimeout(() => void pollWatch(), 350);
  } catch {
    message("Follow changes is unavailable on this page.");
  }
}
live.addEventListener("change", () => {
  if (live.checked) {
    void startWatching();
    void refresh();
  } else void stopWatching();
});
const unsubscribeNavigation = subscribeNavigation(() => {
  generation++;
  status.dataset.stale = "true";
  detail = null;
  detailRequest++;
  message("The inspected page navigated; this snapshot is stale.");
  if (live.checked)
    setTimeout(() => {
      void startWatching();
      void refresh();
    }, 350);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (watchTimer !== undefined) clearTimeout(watchTimer);
    watchTimer = undefined;
  } else if (live.checked) {
    void startWatching();
  }
});
setAngularAvailability(false);
addEventListener(
  "unload",
  () => {
    unsubscribeNavigation();
    void stopWatching();
    if (pickTimer !== undefined) clearTimeout(pickTimer);
    if (picking)
      void inspect<{ picking: "cancelled" }>({ kind: "pick-cancel" });
  },
  { once: true },
);
updateSliderLabels();
void refresh();
