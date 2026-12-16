import { Platform } from "react-native";

// App-wide feature switches. Flip a value to true to bring the feature back;
// the code behind each switch is kept as it is.

// Buying GFI coins (Razorpay). Off for launch: competition entry is free, so
// users have no need to buy coins. Turn on only after the Play Store payments
// decision (Play Billing) is made.
// Always off on iOS: Apple requires coins bought in an iPhone app to use Apple
// In-App Purchase, not Razorpay (App Review guideline 3.1.1).
const COIN_PURCHASE_ON = false;
export const COIN_PURCHASE_ENABLED = COIN_PURCHASE_ON && Platform.OS !== "ios";

// Tipping creators with coins. On: users tip with coins they earned
// (competition prizes, referrals). The backend limits tips per day.
export const TIPPING_ENABLED = true;

// Coins a user needs before they can withdraw (the server's WITHDRAW_MIN_COINS decides;
// this copy is only for progress text before the summary loads).
export const WITHDRAW_MIN_COINS = 1000;

// Shown when a user has too few coins and cannot buy more.
export const EARN_COINS_MESSAGE = "Not enough coins. Earn coins by winning competitions and inviting friends.";

// Daily missions, XP, levels and streaks. Off: the home-screen level card,
// the daily mission line and the "+5 XP" vote popup are hidden. The backend
// switch is GAMIFICATION_ENABLED in the server .env; turn both on together.
export const XP_AND_MISSIONS_ENABLED = false;

// Google / Instagram / Apple sign-in buttons on the sign-in and sign-up
// screens. Off: the server's POST /auth/login/social does not verify a Google
// ID token yet (backend B1), Instagram and Apple sign-in are not built, and
// EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is not set for release builds. Turn on only
// after the backend verifies the idToken the app now sends.
// Always off on iOS until Sign in with Apple is built: Apple requires it
// whenever Google sign-in is offered (App Review guideline 4.8), and Google
// sign-in on iOS also needs an iOS client ID and URL scheme.
const SOCIAL_LOGIN_ON = false;
export const SOCIAL_LOGIN_ENABLED = SOCIAL_LOGIN_ON && Platform.OS !== "ios";

// Camera "Lenses" (pictures over the camera, managed in the admin panel: App Content > Lenses).
// A lens recorded over a video becomes an image layer in the editor, so it is baked into the export;
// a photo gets it drawn in when taken. The button also needs the Lenses tool on and at least one lens.
export const LENSES_ENABLED = true;

// Onboarding step 3: "What do you perform?" (participants) / "What do you like to watch?" (fans),
// app/onboarding/select-category.tsx. Off: it is skipped, so personal details go straight to the
// profile photo step, and the step counter reads "of 4" instead of "of 5". Turn on only when the
// categories list on the server is filled in (the screen is empty without it).
// See DISABLED_FEATURES.md in the project root.
export const ONBOARDING_CATEGORY_STEP_ENABLED = false;

// Last onboarding step: "Verify yourself" face scan, app/onboarding/face-scan.tsx. Off: the server has
// no face-verification service yet, so the screen could only show "Not available yet". Profile photo
// now finishes onboarding and goes straight to "All done", the step counter reads "of 3", and the
// "Face Recognition" card on the Verified screen is hidden. Turn on once the backend can verify a face.
// See DISABLED_FEATURES.md in the project root.
export const ONBOARDING_FACE_SCAN_STEP_ENABLED = false;

// KYC check before joining or entering a competition (validateKycBeforeCompetition in
// src/utils/kycValidation.ts). Off for now: users join without the "KYC Verification Required" /
// "Verify now" prompt. The KYC screens themselves (Settings > KYC Status) still work.
// Turn on before paying out prize money, so winners are verified people.
// See DISABLED_FEATURES.md in the project root.
export const KYC_BEFORE_COMPETITION_ENABLED = false;

// Step counter shown at the top of the onboarding screens (follows the two switches above).
// Steps: verify identity, personal details, [category], profile photo, [face scan].
export const ONBOARDING_TOTAL_STEPS =
  3 + (ONBOARDING_CATEGORY_STEP_ENABLED ? 1 : 0) + (ONBOARDING_FACE_SCAN_STEP_ENABLED ? 1 : 0);
export const ONBOARDING_AVATAR_STEP = ONBOARDING_CATEGORY_STEP_ENABLED ? 4 : 3;

/** Opens the Withdraw screen (earned coins to UPI / bank, paid within 24-48 hours). */
export const WITHDRAW_ROUTE = "/(main)/withdraw";
