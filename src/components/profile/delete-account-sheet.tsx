import { useState } from "react";
import { View } from "react-native";

import { Button, Input, Sheet, Text } from "@/components/ui";

const CONFIRM_WORD = "DELETE";

/**
 * Last step before deleting the account: says what's lost and asks the guest to type DELETE.
 * `onConfirm` closes this sheet and runs the deletion (and any reverification) from the screen.
 */
export function DeleteAccountSheet({
  isPresented,
  onDismiss,
  onConfirm,
}: {
  isPresented: boolean;
  onDismiss: () => void;
  onConfirm: () => void;
}) {
  const [typed, setTyped] = useState("");
  const ready = typed.trim().toUpperCase() === CONFIRM_WORD;
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={() => {
        setTyped("");
        onDismiss();
      }}
      size="full"
    >
      <Text variant="heading">Delete your account?</Text>
      <Text>
        This permanently deletes your Roam account, your profile, and your sign-in on every device. It can&apos;t be
        undone.
      </Text>
      <View className="gap-2 pt-2">
        <Text variant="fieldLabel">Type {CONFIRM_WORD} to confirm</Text>
        <Input
          label={`Type ${CONFIRM_WORD} to confirm`}
          placeholder={CONFIRM_WORD}
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="characters"
          autoCorrect={false}
        />
      </View>
      <Button
        title="Delete account"
        disabled={!ready}
        onPress={() => {
          setTyped("");
          onConfirm();
        }}
        variant="danger"
      />
    </Sheet>
  );
}
