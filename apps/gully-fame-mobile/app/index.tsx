// The app opens straight onto the splash screen, which checks the saved login
// and routes to home, sign-in or onboarding. Rendering it here (instead of
// router.replace-ing to it after a short timer) removes a navigation hop that
// could get lost if Android recreated the activity during launch, leaving the
// app stuck on a "Loading..." screen.
export { default } from "./auth/splashscreen";
