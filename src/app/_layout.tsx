import { ClerkProvider, useUser } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import "../../global.css";

import { useFonts } from "expo-font";
import { Stack, useGlobalSearchParams, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { Text, View } from "react-native";
import { PostHogErrorBoundary, PostHogProvider } from "posthog-react-native";

import { posthog, posthogLogger } from "@/config/posthog";
import { fonts } from "@/theme";

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";

if (!publishableKey) {
  throw new Error("Missing EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY. Add your key to .env.local.\nRun: 1) clerk auth login  2) clerk link  3) clerk env pull — then restart the dev server.");
}

SplashScreen.preventAutoHideAsync();

function PostHogErrorFallback() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
      <Text>Something went wrong. Please restart the app.</Text>
    </View>
  );
}

/**
 * Bridges Clerk's persisted session to PostHog once per account transition.
 * The Clerk user ID is stable; contact details stay on the person record.
 */
function PostHogIdentity() {
  const { isLoaded, user } = useUser();
  const identifiedUserId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!isLoaded) return;

    if (!user) {
      if (identifiedUserId.current) {
        posthog?.reset();
        identifiedUserId.current = undefined;
      }
      return;
    }

    if (identifiedUserId.current === user.id) return;

    // Reset before an account switch so the new account cannot inherit the prior user's state.
    if (identifiedUserId.current) posthog?.reset();

    const email = user.primaryEmailAddress?.emailAddress;
    posthog?.identify(user.id, {
      $set: {
        ...(email ? { $email: email } : {}),
        ...(user.fullName ? { $name: user.fullName } : {}),
      },
    });
    identifiedUserId.current = user.id;
  }, [isLoaded, user]);

  return null;
}

export default function RootLayout() {
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const previousPathname = useRef<string | undefined>(undefined);

  // Font files live in assets/fonts; the keys (fonts.*) must match the family names in global.css.
  const [loaded, error] = useFonts({
    [fonts.regular]: require("../../assets/fonts/PlusJakartaSans-Regular.ttf"),
    [fonts.medium]: require("../../assets/fonts/PlusJakartaSans-Medium.ttf"),
    [fonts.semibold]: require("../../assets/fonts/PlusJakartaSans-SemiBold.ttf"),
    [fonts.bold]: require("../../assets/fonts/PlusJakartaSans-Bold.ttf"),
  });

  useEffect(() => {
    if (error) {
      console.warn("Plus Jakarta Sans failed to load; falling back to the system font.", error);
      posthogLogger?.warn("font_loading_failed", {
        event: "font_loading_failed",
        fallback: "system_font",
      });
    }
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  useEffect(() => {
    if (posthog && previousPathname.current !== pathname) {
      const screenParams = Object.fromEntries(
        Object.entries(params).filter(
          (entry): entry is [string, string | string[]] => entry[0] !== "email" && entry[1] !== undefined,
        ),
      );
      posthog.screen(pathname, screenParams);
      posthogLogger?.info("screen_navigation_completed", {
        event: "screen_navigation_completed",
        navigation_type: previousPathname.current ? "in_app" : "initial",
      });
      previousPathname.current = pathname;
    }
  }, [pathname, params]);

  if (!loaded && !error) return null;

  const navigation = <Stack screenOptions={{ headerShown: false }} />;

  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <PostHogIdentity />
      <StatusBar style="dark" />
      {posthog ? (
        <PostHogProvider client={posthog} autocapture={{ captureScreens: false }}>
          <PostHogErrorBoundary fallback={PostHogErrorFallback}>
            {navigation}
          </PostHogErrorBoundary>
        </PostHogProvider>
      ) : (
        navigation
      )}
    </ClerkProvider>
  );
}