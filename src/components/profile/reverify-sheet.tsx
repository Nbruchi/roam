import { useSession } from "@clerk/expo";
import type { SessionVerificationLevel, SessionVerificationResource } from "@clerk/expo/types";
import { Lock } from "lucide-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { CodeInput } from "@/components/auth/code-input";
import { Alert, Button, Input, Sheet, Text } from "@/components/ui";
import { authErrorMessage, logAuthIssue } from "@/lib/auth/errors";
import { validateCode, validatePassword } from "@/lib/auth/validate";

export type ReverifyRequest = {
  /** New per request, so the form restarts. */
  id: number;
  level: SessionVerificationLevel | undefined;
  complete: () => void;
  cancel: () => void;
};

type Mode = "loading" | "password" | "code" | "unsupported";

const RESEND_SECONDS = 30;

/**
 * Confirms it's really the guest before a sensitive action (revoking a device, deleting the account).
 * Expo has no prebuilt reverification UI, so this drives the session verification directly:
 * password when the account has one, otherwise (or on request) a code emailed to the primary address.
 */
export function ReverifySheet({ request, onClose }: { request: ReverifyRequest | undefined; onClose: () => void }) {
  return (
    <Sheet isPresented={!!request} onDismiss={() => {
      request?.cancel();
      onClose();
    }} size="full">
      {request && <ReverifyForm key={request.id} request={request} onClose={onClose} />}
    </Sheet>
  );
}

function ReverifyForm({ request, onClose }: { request: ReverifyRequest; onClose: () => void }) {
  const { session } = useSession();
  const [mode, setMode] = useState<Mode>("loading");
  const [verification, setVerification] = useState<SessionVerificationResource>();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const [wait, setWait] = useState(0);

  const emailFactor = verification?.supportedFirstFactors?.find((f) => f.strategy === "email_code");
  const hasPassword = !!verification?.supportedFirstFactors?.some((f) => f.strategy === "password");

  const sendCode = async (v: SessionVerificationResource | undefined = verification) => {
    const factor = v?.supportedFirstFactors?.find((f) => f.strategy === "email_code");
    if (!session || !factor || factor.strategy !== "email_code") {
      logAuthIssue("reverify: no email_code factor", v?.supportedFirstFactors?.map((f) => f.strategy));
      return setMode("unsupported");
    }
    setError(undefined);
    try {
      await session.prepareFirstFactorVerification({ strategy: "email_code", emailAddressId: factor.emailAddressId });
      setMode("code");
      setCode("");
      setWait(RESEND_SECONDS);
    } catch (e) {
      setError(authErrorMessage(e, "reverify: prepareFirstFactorVerification(email_code)"));
      setMode("code");
    }
  };

  // Start once per request: the level comes from the server's reverification error.
  useEffect(() => {
    if (!session) return;
    let live = true;
    (async () => {
      try {
        const v = await session.startVerification({ level: request.level ?? "first_factor" });
        if (!live) return;
        setVerification(v);
        if (v.status === "complete") return finish();
        if (v.status === "needs_second_factor") {
          // MFA is off for this instance; a second factor here means a setting changed.
          logAuthIssue("reverify: second factor required", v.supportedSecondFactors?.map((f) => f.strategy));
          return setMode("unsupported");
        }
        if (v.supportedFirstFactors?.some((f) => f.strategy === "password")) setMode("password");
        else await sendCode(v);
      } catch (e) {
        if (!live) return;
        setError(authErrorMessage(e, "reverify: startVerification()"));
        setMode("unsupported");
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, request]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  function finish() {
    request.complete();
    onClose();
  }

  const submit = async () => {
    if (!session) return;
    const problem = mode === "password" ? validatePassword(password) : validateCode(code);
    if (problem) return setError(problem);
    setSubmitting(true);
    setError(undefined);
    try {
      const v =
        mode === "password"
          ? await session.attemptFirstFactorVerification({ strategy: "password", password })
          : await session.attemptFirstFactorVerification({ strategy: "email_code", code });
      if (v.status === "complete") return finish();
      logAuthIssue("reverify: attempt not complete", { status: v.status });
      setError("We couldn't confirm it's you. Please try again.");
    } catch (e) {
      setError(authErrorMessage(e, `reverify: attemptFirstFactorVerification(${mode})`));
    } finally {
      setSubmitting(false);
    }
  };

  const email = emailFactor && "safeIdentifier" in emailFactor ? emailFactor.safeIdentifier : undefined;

  return (
    <View className="gap-4">
      <Text variant="heading">Confirm it&apos;s you</Text>
      {mode === "loading" && <Text>One moment…</Text>}
      {mode === "password" && (
        <>
          <Text>Enter your password to continue.</Text>
          <Input
            label="Password"
            icon={Lock}
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoFocus
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="done"
            onSubmitEditing={submit}
          />
        </>
      )}
      {mode === "code" && (
        <>
          <Text>{email ? `Enter the 6-digit code we sent to ${email}.` : "Enter the 6-digit code we emailed you."}</Text>
          <CodeInput value={code} onChange={setCode} editable={!submitting} />
        </>
      )}
      {mode === "unsupported" && (
        <Text>We can&apos;t confirm it&apos;s you from the app right now. Sign out and back in, then try again, or contact Roam support.</Text>
      )}
      {error && <Alert variant="error" message={error} />}
      {(mode === "password" || mode === "code") && (
        <Button title="Confirm" loading={submitting} onPress={submit} />
      )}
      {mode === "password" && emailFactor && (
        <Button title="Email me a code instead" variant="secondary" disabled={submitting} onPress={() => sendCode()} />
      )}
      {mode === "code" && (
        <Button
          title={wait > 0 ? `Resend in 0:${String(wait).padStart(2, "0")}` : "Resend code"}
          variant="secondary"
          disabled={wait > 0 || submitting}
          onPress={() => sendCode()}
        />
      )}
      {mode === "code" && hasPassword && (
        <Button title="Use my password instead" variant="secondary" disabled={submitting} onPress={() => setMode("password")} />
      )}
    </View>
  );
}
