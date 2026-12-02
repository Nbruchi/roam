import { useAuth } from "@clerk/expo";
import { StripeProvider } from "@stripe/stripe-react-native";
import { Redirect, Stack } from "expo-router";

import { stripeReturnUrl } from "@/lib/booking/stripe-return-url";
import { SavedStaysProvider } from "@/lib/saved/saved-provider";
import { SearchProvider } from "@/lib/search/search-context";

const STRIPE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

/** Signed-in screens. Signed-out guests go to sign in; nothing renders until Clerk restores the session. */
export default function AppLayout() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return null;
  if (!isSignedIn) return <Redirect href="/sign-in" />;
  return (
    <StripeProvider publishableKey={STRIPE_PUBLISHABLE_KEY} urlScheme={stripeReturnUrl()}>
      <SavedStaysProvider>
        <SearchProvider>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="stay/[id]/index" />
            <Stack.Screen name="stay/[id]/ask" />
            <Stack.Screen name="stay/[id]/book" />
            <Stack.Screen name="profile/personal-info" />
            <Stack.Screen name="profile/settings" />
            <Stack.Screen name="profile/password" />
            <Stack.Screen name="profile/saved" />
          </Stack>
        </SearchProvider>
      </SavedStaysProvider>
    </StripeProvider>
  );
}
