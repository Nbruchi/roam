import Constants from "expo-constants";

/**
 * Where Stripe sends the guest back after a bank or 3-D Secure page. Same reasoning as
 * `ssoRedirectUrl`: Expo Go on SDK 58 is reached at `exp://<hostUri>/--/…`, release builds at the
 * app scheme.
 */
export function stripeReturnUrl() {
  const hostUri = Constants.expoConfig?.hostUri;
  if (__DEV__ && hostUri) return `exp://${hostUri}/--/stripe-redirect`;
  return "roam://stripe-redirect";
}
