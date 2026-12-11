/**
 * Gully Fame brand artwork. Source files: brand/gullyfame-logo/ in the repo root; the PNGs in
 * assets/images/brand/ are generated from them (dark-background wordmark with a transparent
 * background, so it sits on any dark surface).
 */

/** Wordmark with the road icon: white "GULLY", gold "FAME", white "INDIA". For dark backgrounds. */
export const BRAND_LOGO = require("../../assets/images/brand/logo.png");
/** Width / height of BRAND_LOGO. Size boxes as `{ width: w, height: w / BRAND_LOGO_RATIO }`. */
export const BRAND_LOGO_RATIO = 960 / 371;

/** The square app icon (rounded corners come from the container). */
export const BRAND_ICON = require("../../assets/images/brand/icon.png");
