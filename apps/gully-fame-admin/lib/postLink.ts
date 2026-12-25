/** The link button a creator can put under a video. */
export interface PostLink {
  label: string;
  url: string;
}

/** Reads a post's link the way the app does: only web addresses, and the words people see on the button. */
export function parsePostLink(raw: any): PostLink | null {
  const url = typeof raw?.url === 'string' ? raw.url : '';
  if (!/^https?:\/\//i.test(url)) return null;
  return { label: String(raw.label || 'Visit link').slice(0, 30), url };
}

/** The website a link really opens: "https://gullyfame.com@shop.example/x" opens shop.example. */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
