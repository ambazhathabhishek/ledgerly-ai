/**
 * Demo mode switch.
 *
 * While `AUTH_ENABLED` is false the app never shows the sign-in screen: visitors
 * are signed in silently as an anonymous backend user, so all existing
 * row-level-security rules, trackers and expenses keep working unchanged.
 *
 * Flip this to `true` to re-enable the real login/signup flow (AuthScreen).
 * Nothing else needs to change.
 */
export const AUTH_ENABLED = false;
