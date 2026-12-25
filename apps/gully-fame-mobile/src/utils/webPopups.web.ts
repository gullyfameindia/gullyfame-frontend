/**
 * Web on a computer: turns every popup into a centred window over a dark page.
 *
 * The screens build popups for phones (a sheet at the bottom, a card, or a whole page) with React
 * Native's <Modal>. In the browser each one is a layer marked aria-modal="true". This file finds
 * the sheet inside that layer and marks it; the CSS below does the rest. Phone-size windows and
 * the phone apps are not affected.
 */
const CSS = `@media (min-width: 768px) {
  [data-gf-window] { left: 0 !important; right: 0 !important; background-color: transparent !important; }
  [data-gf-window="dim"] { background-color: rgba(0,0,0,0.65) !important; }
  [data-gf-overlay] { display: flex !important; flex-direction: column !important; justify-content: center !important; align-items: center !important; align-self: stretch !important; width: 100% !important; padding: 0 !important; }
  [data-gf-backdrop] { position: absolute !important; top: 0 !important; right: 0 !important; bottom: 0 !important; left: 0 !important; width: auto !important; height: auto !important; }
  [data-gf-sheet] {
    position: relative !important; top: auto !important; right: auto !important; bottom: auto !important; left: auto !important;
    z-index: 1; margin: 0 !important; box-sizing: border-box; align-self: center !important; flex: 0 1 auto !important;
    width: var(--gf-sheet-width) !important; max-width: calc(100% - 48px) !important; max-height: 86% !important;
    border-radius: 20px !important; border: 1px solid rgba(255,228,190,0.08) !important;
  }
  [data-gf-sheet="page"] { height: min(720px, 86%) !important; overflow: hidden !important; }
  [data-gf-handle] { opacity: 0; }
  [data-gf-sheet] :is(input, textarea):focus { outline: none !important; }
}`;

const elements = (node: Element) => Array.from(node.children).filter((child): child is HTMLElement => child instanceof HTMLElement && getComputedStyle(child).display !== "none");
const isEmpty = (node: Element) => !node.childElementCount && !node.textContent && !/^(INPUT|TEXTAREA|IMG|VIDEO|CANVAS)$/.test(node.tagName);
/** How solid the background is, 0 to 1. */
const solidity = (node: Element) => {
  const parts = getComputedStyle(node).backgroundColor.match(/[\d.]+/g) ?? [];
  return parts.length < 3 ? 0 : parts.length > 3 ? Number(parts[3]) : 1;
};

function arrange(modal: HTMLElement) {
  if (modal.querySelector("[data-gf-sheet]")) return;

  const overlays: HTMLElement[] = [];
  const backdrops: HTMLElement[] = [];
  let sheet: HTMLElement | null = null;
  let node = modal.firstElementChild as HTMLElement | null;
  while (node && !sheet) {
    overlays.push(node);
    const kids = elements(node);
    backdrops.push(...kids.filter(isEmpty));
    const rest = kids.filter((kid) => !isEmpty(kid));
    // Nothing drawn yet, or a layout this doesn't know: it keeps the phone-width column.
    if (rest.length !== 1) return;
    // A see-through layer that fills the page only holds the sheet.
    const fills = Number(getComputedStyle(rest[0]).flexGrow) >= 1;
    if (fills && solidity(rest[0]) < 0.95) node = rest[0];
    else sheet = rest[0];
  }
  if (!sheet) return;

  // Measured in the phone-width column, so small cards stay small.
  sheet.style.setProperty("--gf-sheet-width", `${sheet.offsetWidth}px`);
  const page = sheet.offsetHeight >= window.innerHeight * 0.95;
  // The little grab bar at the top is for fingers.
  let top: HTMLElement | undefined = elements(sheet)[0];
  for (let depth = 0; top && depth < 3; depth++, top = elements(top)[0]) {
    if (isEmpty(top) && top.offsetHeight > 0 && top.offsetHeight <= 6) top.setAttribute("data-gf-handle", "");
  }

  const dark = [...overlays, ...backdrops].some((layer) => solidity(layer) > 0.1);
  overlays.forEach((layer) => layer.setAttribute("data-gf-overlay", ""));
  backdrops.forEach((layer) => layer.setAttribute("data-gf-backdrop", ""));
  sheet.setAttribute("data-gf-sheet", page ? "page" : "");
  modal.setAttribute("data-gf-window", dark ? "" : "dim");
}

export function installWebPopups(): void {
  const style = document.createElement("style");
  style.setAttribute("data-gullyfame", "web-popups");
  style.textContent = CSS;
  document.head.appendChild(style);

  const arrangeAll = (host: Element) => host.querySelectorAll<HTMLElement>('[aria-modal="true"]').forEach(arrange);
  // Popups are drawn in their own box directly under <body>, which fills in a moment later.
  const watch = (host: Element) => {
    new MutationObserver(() => arrangeAll(host)).observe(host, { childList: true, subtree: true });
    arrangeAll(host);
  };
  new MutationObserver((changes) =>
    changes.forEach((change) => change.addedNodes.forEach((added) => added instanceof HTMLElement && added.tagName === "DIV" && added.id !== "root" && watch(added)))
  ).observe(document.body, { childList: true });
}
