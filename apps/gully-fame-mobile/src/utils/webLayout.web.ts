import { Dimensions } from "react-native";
import { installWebPopups } from "./webPopups.web";

// On desktop the app is shown in a centred phone-width column (see WebColumn in app/_layout.tsx).
// Many screens size things from Dimensions.get("window").width (and useWindowDimensions, which
// reads the same value), so the width they see is capped to the column too; otherwise layouts
// would be computed for a 1440px-wide window and spill out of the column. Phones are narrower
// than the cap, so nothing changes there.
export const WEB_MAX_WIDTH = 480;

let installed = false;

export function installWebLayout(): void {
  if (installed) return;
  installed = true;
  const originalGet = Dimensions.get.bind(Dimensions);
  (Dimensions as any).get = (dimension: "window" | "screen") => {
    const value = originalGet(dimension);
    return value.width > WEB_MAX_WIDTH ? { ...value, width: WEB_MAX_WIDTH } : value;
  };

  // React Native's <Modal> renders into document.body (outside the column) as a full-window
  // fixed layer marked aria-modal="true". Pin every modal to the same centred column, so popups,
  // sheets and pickers line up with the app instead of stretching across the desktop.
  // webPopups.web.ts then makes them centred windows on computers.
  if (typeof document !== "undefined") {
    // --gf-side and --gf-right are the widths of the side menu and right column (set by WebShell.web.tsx).
    const gutter = `max(0px, calc((100% - var(--gf-side, 0px) - var(--gf-right, 0px) - ${WEB_MAX_WIDTH}px) / 2))`;
    // The dark area behind a popup gets the keyboard focus first; the browser would outline it in blue.
    const style = document.createElement("style");
    style.setAttribute("data-gullyfame", "web-column");
    style.textContent = `[aria-modal="true"] { left: calc(var(--gf-side, 0px) + ${gutter}) !important; right: calc(var(--gf-right, 0px) + ${gutter}) !important; } [aria-modal="true"] > * > *:focus, [aria-modal="true"] div:empty:focus { outline: none !important; } body:has([aria-modal="true"]) [data-testid="web-side-menu"] { pointer-events: none; opacity: 0.4; }`;
    document.head.appendChild(style);
    installWebPopups();
  }
}
