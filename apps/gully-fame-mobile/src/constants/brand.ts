/**
 * Gully Fame brand artwork. Source files: brand/gullyfame-star-logo/ in the repo root; the PNGs in
 * assets/images/brand/ are generated from them (gold "GULLY ★ FAME INDIA" wordmark with a
 * transparent background, so it sits on any dark surface).
 */

/** Stacked gold wordmark: "GULLY" above "F★ME", "INDIA" below. For dark backgrounds. */
export const BRAND_LOGO = require("../../assets/images/brand/logo.png");
/** Width / height of BRAND_LOGO. Size boxes as `{ width: w, height: w / BRAND_LOGO_RATIO }`. */
export const BRAND_LOGO_RATIO = 960 / 565;

/** The square app icon: yellow "GF" + shooting star on brown (rounded corners come from the container). */
export const BRAND_ICON = require("../../assets/images/brand/icon.png");
