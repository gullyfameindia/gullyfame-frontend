import { apiRequest, type HttpResult } from './http';
import catalog from './appTextCatalog.json';

/**
 * App text and icon (App Content > App Text & Icon):
 *   GET admin/app-content                     { texts, appIcon, version, updatedAt } or null
 *   PUT admin/app-content { texts, appIcon }  the whole document; empty texts are dropped
 * The app reads GET public/app-content at launch and when it comes back to the foreground.
 *
 * lib/appTextCatalog.json lists every text the app lets the admin change, with its built-in
 * default. It is a copy of the mobile app's src/content/appTextCatalog.json; a mobile unit test
 * fails when the two differ.
 */

export interface AppContentData {
  texts: Record<string, string>;
  appIcon: string;
  version?: number;
  updatedAt?: string;
}

export interface CatalogItem {
  key: string;
  label: string;
  default: string;
  multiline?: boolean;
  /** Extra guidance shown under the field, e.g. a placeholder like {age}. */
  help?: string;
}
export interface CatalogSection {
  id: string;
  title: string;
  items: CatalogItem[];
}

export const TEXT_SECTIONS: CatalogSection[] = catalog.sections as CatalogSection[];
export const APP_ICONS: { name: string; label: string }[] = catalog.appIcons;

export async function getAppContent(): Promise<HttpResult<AppContentData | null>> {
  return apiRequest<AppContentData | null>('GET', 'admin/app-content');
}

export async function saveAppContent(data: AppContentData): Promise<HttpResult<AppContentData>> {
  return apiRequest<AppContentData>('PUT', 'admin/app-content', {
    body: { texts: data.texts, appIcon: data.appIcon },
  });
}
