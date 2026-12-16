import { Dimensions } from "react-native";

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
  if (typeof document !== "undefined") {
    const gutter = `max(0px, calc((100% - ${WEB_MAX_WIDTH}px) / 2))`;
    const style = document.createElement("style");
    style.setAttribute("data-gullyfame", "web-column");
    style.textContent = `[aria-modal="true"] { left: ${gutter} !important; right: ${gutter} !important; }`;
    document.head.appendChild(style);
  }
}
