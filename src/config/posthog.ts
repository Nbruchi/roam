import Constants from "expo-constants";
import PostHog from "posthog-react-native";

const projectToken = Constants.expoConfig?.extra?.posthogProjectToken as string | undefined;
const host = Constants.expoConfig?.extra?.posthogHost as string | undefined;

if (__DEV__ && !projectToken) {
  console.error(
    new Error(
      "POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_PROJECT_TOKEN is configured",
    ),
  );
}

if (__DEV__ && !host) {
  console.error(
    new Error(
      "POSTHOG_HOST variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_HOST is configured",
    ),
  );
}

/** Shared PostHog client for the Expo app. */
export const posthog =
  projectToken && host
    ? new PostHog(projectToken, {
        host,
        captureAppLifecycleEvents: true,
        errorTracking: {
          autocapture: {
            uncaughtExceptions: true,
            unhandledRejections: true,
            // PostHogErrorBoundary captures render errors; avoid duplicate console reports.
            console: [],
          },
        },
        logs: {
          serviceName: "roam-mobile",
          serviceVersion: Constants.expoConfig?.version,
          environment: __DEV__ ? "development" : "production",
        },
      })
    : undefined;

/** Dedicated structured logger; only explicit calls to it are exported to PostHog Logs. */
export const posthogLogger = posthog?.logger;
