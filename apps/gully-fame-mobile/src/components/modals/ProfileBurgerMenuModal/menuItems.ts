import type { Ionicons } from "@expo/vector-icons";

// Shared by the profile menu and the web side menu.
type IconName = keyof typeof Ionicons.glyphMap;

export type MenuItem = {
  id: string;
  label: string;
  icon: IconName;
  path: string;
  danger?: boolean;
};

export const PROFILE_ITEMS: MenuItem[] = [
  { id: "account-center", label: "Account Center", icon: "person-circle-outline", path: "/(main)/account-center" },
  { id: "history", label: "History", icon: "time-outline", path: "/(main)/history" },
  { id: "saved-posts-reels", label: "Save Posts", icon: "bookmark-outline", path: "/(main)/saved" },
  { id: "community", label: "Community", icon: "people-outline", path: "/(main)/community" },
  { id: "invite-your-friend", label: "Invite Your Friend", icon: "person-add-outline", path: "/(main)/invite-friend" },
  { id: "downloads", label: "Downloads", icon: "download-outline", path: "/(main)/downloads" },
];

export const SETTINGS_ITEMS: MenuItem[] = [
  { id: "help-and-support", label: "Help & Support", icon: "help-circle-outline", path: "/(main)/settings/help-support" },
  { id: "faqs", label: "FAQs", icon: "chatbubble-ellipses-outline", path: "/(main)/faq" },
  { id: "privacy-policy", label: "Privacy Policy", icon: "lock-closed-outline", path: "/(main)/privacy-policy" },
  { id: "terms-of-service", label: "Terms of Service", icon: "document-text-outline", path: "/(main)/terms-of-service" },
  { id: "blocked-users", label: "Blocked Users", icon: "ban-outline", path: "/(main)/settings/blocked-users" },
  { id: "removed-reels", label: "Removed Reels & Appeals", icon: "alert-circle-outline", path: "/(main)/settings/removed-reels" },
  { id: "kyc-status", label: "KYC Status", icon: "shield-checkmark-outline", path: "/(main)/settings/kyc-status" },
  { id: "about", label: "About", icon: "information-circle-outline", path: "/(main)/settings/about" },
  { id: "delete-account", label: "Delete Account", icon: "trash-outline", path: "/(main)/settings/delete-account", danger: true },
];

export const MENU_ITEMS: MenuItem[] = [
  { id: "coins", label: "Coins Earned", icon: "cash-outline", path: "/(main)/coins" },
  ...PROFILE_ITEMS,
  ...SETTINGS_ITEMS,
];
