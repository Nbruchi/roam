import { useAuth } from "@clerk/expo";
import { Redirect, Stack } from "expo-router";

import { SavedStaysProvider } from "@/lib/saved/saved-provider";
import { SearchProvider } from "@/lib/search/search-context";

/** Signed-in screens. Signed-out guests go to sign in; nothing renders until Clerk restores the session. */
export default function AppLayout() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return null;
  if (!isSignedIn) return <Redirect href="/sign-in" />;
  return (
    <SavedStaysProvider>
      <SearchProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="stay/[id]/index" />
          <Stack.Screen name="stay/[id]/ask" />
          <Stack.Screen name="profile/personal-info" />
          <Stack.Screen name="profile/settings" />
          <Stack.Screen name="profile/saved" />
        </Stack>
      </SearchProvider>
    </SavedStaysProvider>
  );
}
