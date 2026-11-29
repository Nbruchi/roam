import { useAuth } from "@clerk/expo";
import { Redirect, Stack } from "expo-router";

import { SearchProvider } from "@/lib/search/search-context";

/** Signed-in screens. Signed-out guests go to sign in; nothing renders until Clerk restores the session. */
export default function AppLayout() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return null;
  if (!isSignedIn) return <Redirect href="/sign-in" />;
  return (
    <SearchProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="stay/[id]" />
        <Stack.Screen
          name="filters"
          options={{
            presentation: "formSheet",
            sheetAllowedDetents: [0.85],
            sheetGrabberVisible: true,
            sheetCornerRadius: 40,
          }}
        />
      </Stack>
    </SearchProvider>
  );
}
