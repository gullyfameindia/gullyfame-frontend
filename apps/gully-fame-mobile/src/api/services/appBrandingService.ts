import { apiGet, toResult, ApiResult } from "../client";

/**
 * Public branding.
 * GET /public/logo   -> data: logo URLs (string[]); {} or "" when none was uploaded
 * GET /public/splash -> data: onboarding image URLs by slide (string[], "" = built-in); [] when none
 * Older backends sent the logo as a single string, so both shapes are accepted.
 */

/** Keeps only non-empty strings: the backend may send {}, "", a string or an array. */
const toUrls = (value: unknown): string[] => {
  const list = Array.isArray(value) ? value : [value];
  return list.filter((v): v is string => typeof v === "string" && v.trim() !== "");
};

export interface LogoResponse {
  logoUrl: string;
}

export interface SplashResponse {
  images: string[];
}

export const getLogo = (): Promise<ApiResult<LogoResponse>> =>
  toResult(async () => ({ logoUrl: toUrls(await apiGet<unknown>("public/logo", { skipAuth: true }))[0] || "" }));

export const getSplash = (): Promise<ApiResult<SplashResponse>> =>
  toResult(async () => {
    const data = await apiGet<unknown>("public/splash", { skipAuth: true });
    // By position: image N is onboarding slide N, and "" is a slot the admin left empty
    // (that slide shows its built-in picture), so empty slots must not shift the rest.
    const list = Array.isArray(data) ? data : [data];
    const images = list.map((v) => (typeof v === "string" ? v.trim() : ""));
    return { images: images.some(Boolean) ? images : [] };
  });

export const appBrandingService = { getLogo, getSplash };

export default appBrandingService;
