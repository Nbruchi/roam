import { ArrowUpRight, Sparkles } from "lucide-react-native";
import { useState } from "react";
import { TextInput, View } from "react-native";

import { Icon, PressableScale } from "@/components/ui";
import { colors } from "@/theme";

export const EXAMPLE_PROMPT = "quiet pet friendly cabin with hot tub";

/** Lavender one-sentence search on Home. An empty submit searches the example sentence. */
export function PromptBar({ onSubmit }: { onSubmit: (text: string) => void }) {
  const [text, setText] = useState("");
  const submit = () => {
    onSubmit(text.trim() || EXAMPLE_PROMPT);
    setText("");
  };
  return (
    <View className="h-[60px] flex-row items-center gap-3 rounded-full bg-lavender pl-5 pr-2">
      <Icon icon={Sparkles} size={22} />
      <TextInput
        accessibilityLabel="Describe your stay"
        value={text}
        onChangeText={setText}
        placeholder={EXAMPLE_PROMPT}
        placeholderTextColor={colors.ink}
        returnKeyType="search"
        submitBehavior="blurAndSubmit"
        onSubmitEditing={submit}
        className="flex-1 font-jakarta-medium text-body text-ink"
        style={{ paddingVertical: 0, includeFontPadding: false }}
      />
      <PressableScale
        accessibilityLabel="Search stays"
        onPress={submit}
        hitSlop={4}
        innerClassName="size-12 items-center justify-center rounded-full bg-surface"
      >
        <Icon icon={ArrowUpRight} size={24} />
      </PressableScale>
    </View>
  );
}
