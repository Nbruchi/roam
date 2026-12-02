import { isClerkAPIResponseError, useSignIn } from "@clerk/expo";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowRight, Lock, Mail } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import type { TextInputInstance } from "react-native";
import { View } from "react-native";

import { AuthFooter } from "@/components/auth/auth-footer";
import { AuthScreen } from "@/components/auth/auth-screen";
import { CodeInput } from "@/components/auth/code-input";
import { SignOutOthersToggle } from "@/components/auth/sign-out-others-toggle";
import { Alert, Button, Input } from "@/components/ui";
import { posthog } from "@/config/posthog";
import { authErrorMessage, logAuthIssue } from "@/lib/auth/errors";
import { afterFinalize } from "@/lib/auth/finish";
import {
  firstError,
  validateCode,
  validateConfirmPassword,
  validateEmail,
  validateNewPassword,
  type FieldErrors,
} from "@/lib/auth/validate";

type Step = "email" | "code" | "password";
type PasswordField = "password" | "confirm";

const RESEND_SECONDS = 30;
const FALLBACK = authErrorMessage(null);
const NOT_FOUND = "We couldn't find an account with that email.";
const GOOGLE_ONLY = "This account signs in with Google. Use Continue with Google on the sign-in screen.";

/** Is this Clerk error "no account with that email"? Shown plainly here (sign-in keeps its generic copy). */
function isNotFound(error: unknown) {
  return isClerkAPIResponseError(error) && error.errors[0]?.code === "form_identifier_not_found";
}

/**
 * Forgot password: email → emailed code → new password, then signed in.
 * One screen with local steps so the in-progress sign-in is never lost to navigation.
 */
export default function ForgotPassword() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { signIn } = useSignIn();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(params.email ?? "");
  const [emailError, setEmailError] = useState(false);
  const [code, setCode] = useState("");
  const [values, setValues] = useState<Record<PasswordField, string>>({ password: "", confirm: "" });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<PasswordField>>({});
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [wait, setWait] = useState(0);
  const confirmRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const startOver = () => {
    signIn.reset();
    setStep("email");
    setCode("");
    setValues({ password: "", confirm: "" });
    setFieldErrors({});
    setError(undefined);
    setResent(false);
  };

  const sendCode = async () => {
    const found = validateEmail(email);
    setEmailError(!!found);
    setError(found);
    if (found) return;

    setSubmitting(true);
    try {
      const created = await signIn.create({ identifier: email.trim() });
      if (created.error) {
        return setError(isNotFound(created.error) ? NOT_FOUND : authErrorMessage(created.error, "forgot: create()"));
      }
      // Accounts without a password (Google sign-up) have no reset factor.
      const canReset = signIn.supportedFirstFactors?.some((f) => f.strategy === "reset_password_email_code");
      if (!canReset) {
        logAuthIssue("forgot: no reset_password_email_code factor", signIn.supportedFirstFactors?.map((f) => f.strategy));
        return setError(GOOGLE_ONLY);
      }
      const sent = await signIn.resetPasswordEmailCode.sendCode();
      if (sent.error) return setError(authErrorMessage(sent.error, "forgot: sendCode()"));
      posthog?.capture("password_reset_requested");
      setStep("code");
      setWait(RESEND_SECONDS);
    } catch (e) {
      setError(authErrorMessage(e, "forgot: send unexpected"));
    } finally {
      setSubmitting(false);
    }
  };

  const verifyCode = async (value = code) => {
    const found = validateCode(value);
    setError(found);
    setResent(false);
    if (found) return;

    setSubmitting(true);
    try {
      const verified = await signIn.resetPasswordEmailCode.verifyCode({ code: value });
      if (verified.error) return setError(authErrorMessage(verified.error, "forgot: verifyCode()"));
      if (signIn.status !== "needs_new_password") {
        logAuthIssue("forgot: code accepted but status is not needs_new_password", { status: signIn.status });
        return setError(FALLBACK);
      }
      setStep("password");
    } catch (e) {
      setError(authErrorMessage(e, "forgot: verify unexpected"));
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setError(undefined);
    try {
      const sent = await signIn.resetPasswordEmailCode.sendCode();
      if (sent.error) return setError(authErrorMessage(sent.error, "forgot: resend"));
      setResent(true);
      setWait(RESEND_SECONDS);
    } catch (e) {
      setError(authErrorMessage(e, "forgot: resend unexpected"));
    } finally {
      setResending(false);
    }
  };

  const submitPassword = async () => {
    const found: FieldErrors<PasswordField> = {
      password: validateNewPassword(values.password),
      confirm: validateConfirmPassword(values.password, values.confirm),
    };
    setFieldErrors(found);
    const first = firstError(found, ["password", "confirm"]);
    setError(first);
    if (first) return;

    setSubmitting(true);
    try {
      const submitted = await signIn.resetPasswordEmailCode.submitPassword({
        password: values.password,
        signOutOfOtherSessions: signOutOthers,
      });
      if (submitted.error) return setError(authErrorMessage(submitted.error, "forgot: submitPassword()"));
      posthog?.capture("password_reset_completed", { signed_out_others: signOutOthers });

      if (signIn.status === "complete") {
        const done = await signIn.finalize({
          navigate: afterFinalize(router, () => {
            logAuthIssue("forgot: session has a pending task", {});
            setError(FALLBACK);
          }),
        });
        if (done.error) return setError(authErrorMessage(done.error, "forgot: finalize()"));
        return;
      }

      // The password is reset, but this device still needs its emailed check before signing in.
      const emailFactor = signIn.supportedSecondFactors?.some((f) => f.strategy === "email_code");
      if ((signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") && emailFactor) {
        const sent = await signIn.mfa.sendEmailCode();
        if (sent.error) return setError(authErrorMessage(sent.error, "forgot: send device code"));
        router.replace({ pathname: "/verify", params: { email: email.trim(), flow: "sign-in" } });
        return;
      }

      logAuthIssue("forgot: unhandled status after submitPassword", {
        status: signIn.status,
        secondFactors: signIn.supportedSecondFactors?.map((f) => f.strategy),
      });
      setError(FALLBACK);
    } catch (e) {
      setError(authErrorMessage(e, "forgot: submit unexpected"));
    } finally {
      setSubmitting(false);
    }
  };

  const setPasswordField = (field: PasswordField) => (text: string) => {
    setValues((v) => ({ ...v, [field]: text }));
    setFieldErrors((e) => ({ ...e, [field]: undefined }));
    setError(undefined);
  };

  const signInFooter = (
    <AuthFooter prompt="Remembered it?" action="Sign in" onPress={() => router.replace("/sign-in")} />
  );

  if (step === "code") {
    return (
      <AuthScreen
        title={"Check your\nemail"}
        body={`We sent a 6-digit code to ${email.trim()}. Enter it below to reset your password.`}
        onBack={startOver}
        footer={
          <AuthFooter
            prompt="Didn't get a code?"
            action={wait > 0 ? `Resend in 0:${String(wait).padStart(2, "0")}` : "Resend"}
            disabled={wait > 0 || resending || submitting}
            onPress={resend}
          />
        }
      >
        <CodeInput
          value={code}
          onChange={(next) => {
            setCode(next);
            setError(undefined);
            if (next.length === 6) verifyCode(next);
          }}
          invalid={!!error}
          editable={!submitting}
        />
        {resent && !error && <Alert variant="success" message={`We sent a new code to ${email.trim()}.`} className="mt-6" />}
        {error && <Alert variant="error" message={error} className="mt-6" />}
        <Button title="Continue" trailingIcon={ArrowRight} loading={submitting} onPress={() => verifyCode()} className="mt-6" />
      </AuthScreen>
    );
  }

  if (step === "password") {
    return (
      <AuthScreen title={"Choose a new\npassword"} body="Use at least 8 characters." onBack={startOver} footer={signInFooter}>
        <View className="gap-3.5">
          <Input
            showLabel
            icon={Lock}
            label="New password"
            placeholder="At least 8 characters"
            value={values.password}
            onChangeText={setPasswordField("password")}
            invalid={!!fieldErrors.password}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => confirmRef.current?.focus()}
          />
          <Input
            ref={confirmRef}
            showLabel
            icon={Lock}
            label="Confirm password"
            placeholder="Type it again"
            value={values.confirm}
            onChangeText={setPasswordField("confirm")}
            invalid={!!fieldErrors.confirm}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={submitPassword}
          />
        </View>
        <SignOutOthersToggle value={signOutOthers} onValueChange={setSignOutOthers} className="mt-6" />
        {error && <Alert variant="error" message={error} className="mt-6" />}
        <Button title="Reset password" trailingIcon={ArrowRight} loading={submitting} onPress={submitPassword} className="mt-6" />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title={"Forgot\npassword?"} body="Enter your email and we'll send you a code to reset it." footer={signInFooter}>
      <Input
        showLabel
        icon={Mail}
        label="Email address"
        placeholder="you@example.com"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          setEmailError(false);
          setError(undefined);
        }}
        invalid={emailError}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="go"
        onSubmitEditing={sendCode}
      />
      {error && <Alert variant="error" message={error} className="mt-6" />}
      <Button title="Send code" trailingIcon={ArrowRight} loading={submitting} onPress={sendCode} className="mt-6" />
    </AuthScreen>
  );
}
