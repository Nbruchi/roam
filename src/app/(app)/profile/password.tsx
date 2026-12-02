import { useUser } from "@clerk/expo";
import { Lock } from "lucide-react-native";
import { useRef, useState } from "react";
import type { TextInputInstance } from "react-native";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SignOutOthersToggle } from "@/components/auth/sign-out-others-toggle";
import { ScreenHeader } from "@/components/profile/screen-header";
import { Alert, Button, Input, Text } from "@/components/ui";
import { posthog } from "@/config/posthog";
import { isReverificationCancelled, passwordErrorMessage } from "@/lib/auth/errors";
import { useSensitiveAction } from "@/lib/auth/reverify";
import {
  firstError,
  validateConfirmPassword,
  validateNewPassword,
  validatePassword,
  type FieldErrors,
} from "@/lib/auth/validate";
import { lightImpact } from "@/lib/haptics";

type Field = "current" | "password" | "confirm";
type Notice = { variant: "success" | "error"; message: string };
type UpdateParams = { currentPassword?: string; newPassword: string; signOutOfOtherSessions: boolean };

const EMPTY: Record<Field, string> = { current: "", password: "", confirm: "" };

/**
 * Change the password, or set one for accounts created with Google (no current password).
 * Clerk may ask for a fresh verification first; the reverify sheet handles it.
 */
export default function Password() {
  const insets = useSafeAreaInsets();
  const { isLoaded, user } = useUser();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [notice, setNotice] = useState<Notice>();
  const [saving, setSaving] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);
  const update = useSensitiveAction((params: UpdateParams) => user!.updatePassword(params));

  if (!isLoaded || !user) return <View className="flex-1 bg-surface" />;

  const hasPassword = user.passwordEnabled;
  const order: Field[] = hasPassword ? ["current", "password", "confirm"] : ["password", "confirm"];

  const set = (field: Field) => (text: string) => {
    setValues((v) => ({ ...v, [field]: text }));
    setErrors((e) => ({ ...e, [field]: undefined }));
    setNotice(undefined);
  };

  const save = async () => {
    const found: FieldErrors<Field> = {
      current: hasPassword ? validatePassword(values.current) : undefined,
      password:
        validateNewPassword(values.password) ??
        (hasPassword && values.password === values.current
          ? "Choose a password different from your current one."
          : undefined),
      confirm: validateConfirmPassword(values.password, values.confirm),
    };
    setErrors(found);
    const first = firstError(found, order);
    if (first) return setNotice({ variant: "error", message: first });

    setSaving(true);
    setNotice(undefined);
    try {
      await update.run({
        currentPassword: hasPassword ? values.current : undefined,
        newPassword: values.password,
        signOutOfOtherSessions: signOutOthers,
      });
      posthog?.capture("password_changed", { kind: hasPassword ? "change" : "set", signed_out_others: signOutOthers });
      // A first password flips passwordEnabled, so the screen switches to "Change password".
      await user.reload();
      lightImpact();
      setValues(EMPTY);
      setNotice({ variant: "success", message: hasPassword ? "Your password was updated." : "Your password is set. You can now sign in with your email and password." });
    } catch (e) {
      if (!isReverificationCancelled(e)) {
        setNotice({ variant: "error", message: passwordErrorMessage(e, "password: updatePassword()") });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-surface" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-6 px-5"
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }}
      >
        <ScreenHeader title={hasPassword ? "Change password" : "Set a password"} />
        {!hasPassword && (
          <Text variant="caption">
            You signed up with Google. Add a password to also sign in with your email. We&apos;ll email you a code to
            confirm it&apos;s you.
          </Text>
        )}

        <View className="gap-3.5">
          {hasPassword && (
            <Input
              showLabel
              icon={Lock}
              label="Current password"
              placeholder="Your current password"
              value={values.current}
              onChangeText={set("current")}
              invalid={!!errors.current}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordRef.current?.focus()}
            />
          )}
          <Input
            ref={passwordRef}
            showLabel
            icon={Lock}
            label="New password"
            placeholder="At least 8 characters"
            value={values.password}
            onChangeText={set("password")}
            invalid={!!errors.password}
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
            label="Confirm new password"
            placeholder="Type it again"
            value={values.confirm}
            onChangeText={set("confirm")}
            invalid={!!errors.confirm}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={save}
          />
        </View>

        <SignOutOthersToggle value={signOutOthers} onValueChange={setSignOutOthers} />

        {notice && <Alert variant={notice.variant} message={notice.message} onDismiss={() => setNotice(undefined)} />}

        <Button title={hasPassword ? "Update password" : "Set password"} loading={saving} onPress={save} />
      </ScrollView>
      {update.sheet}
    </KeyboardAvoidingView>
  );
}
