import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowUp, ChevronLeft, MessageCircle } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewInstance } from "react-native";
import Animated, { Easing, FadeInDown, LinearTransition, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AnswerCard } from "@/components/ask/answer-card";
import { Bubble } from "@/components/ask/message";
import { TopicChips } from "@/components/ask/topic-chips";
import { LoadError } from "@/components/home/load-states";
import { Button, IconButton, Input, Text } from "@/components/ui";
import { posthog } from "@/config/posthog";
import { answerCards, matchTopics, NO_ANSWER, TOPICS, type AnswerCard as Card, type TopicKey } from "@/lib/ask";
import { lightImpact } from "@/lib/haptics";
import { useStay } from "@/lib/sanity/hooks";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const ENTER = FadeInDown.duration(250).easing(EASE_OUT).reduceMotion(ReduceMotion.System);
const REFLOW = LinearTransition.duration(200).easing(EASE_OUT).reduceMotion(ReduceMotion.System);
const MAX_QUESTION = 300;

const INTRO =
  "Ask about check-in, pets, cancellation and more. Answers come word for word from this stay's details.";

type Exchange = { id: number; question: string; cards: Card[] };

/** "Ask about this stay": static answers from the loaded stay, one card per topic. No backend. */
export default function AskAboutStay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data: stay, isPending, error, retry } = useStay(id);
  const [text, setText] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const nextId = useRef(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const tracked = useRef<string>(undefined);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));

  useEffect(() => {
    if (error) console.warn("[ask] failed to load stay", id, error);
  }, [error, id]);

  useEffect(() => {
    if (!stay || tracked.current === stay.id) return;
    tracked.current = stay.id;
    posthog?.capture("stay_ask_opened", { stay_id: stay.id });
  }, [stay]);

  const ask = (question: string, topics: TopicKey[], from: "chip" | "typed") => {
    if (!stay) return;
    const cards = answerCards(stay, topics, question);
    lightImpact();
    setExchanges((prev) => [...prev, { id: nextId.current++, question, cards }]);
    // Topics and whether anything answered; never the question itself.
    posthog?.capture("stay_ask_sent", {
      stay_id: stay.id,
      from,
      topics,
      answered: !cards.includes(NO_ANSWER),
    });
  };

  const send = () => {
    const question = text.trim();
    if (!question) return;
    setText("");
    ask(question, matchTopics(question), "typed");
  };

  const onChip = (key: TopicKey) => {
    const topic = TOPICS.find((t) => t.key === key);
    if (topic) ask(topic.question, [key], "chip");
  };

  const canSend = text.trim().length > 0;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      className="bg-surface"
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View
        className="flex-row items-center gap-4 border-b border-line px-5 pb-3"
        style={{ paddingTop: insets.top + 8 }}
      >
        <IconButton icon={ChevronLeft} label="Back" size="nav" variant="outline" onPress={back} />
        <View className="flex-1">
          <Text variant="title" accessibilityRole="header">
            Ask about this stay
          </Text>
          {stay && (
            <Text variant="caption" numberOfLines={1}>
              {stay.title}
            </Text>
          )}
        </View>
      </View>

      {isPending ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text>Loading this stay…</Text>
        </View>
      ) : error ? (
        <View className="flex-1 justify-center px-8">
          <LoadError onRetry={retry} />
        </View>
      ) : !stay ? (
        <View className="flex-1 items-center justify-center gap-4 px-8">
          <Text variant="title" className="text-center">
            This stay isn&apos;t available
          </Text>
          <Button title="Go back" variant="secondary" onPress={back} />
        </View>
      ) : (
        <>
          <ScrollView
            ref={scroll}
            className="flex-1"
            contentContainerClassName="gap-4 px-5 py-5"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
          >
            <Bubble from="roam" text={INTRO} />
            {exchanges.map((ex) => (
              <Animated.View key={ex.id} entering={ENTER} layout={REFLOW} className="gap-3">
                <Bubble from="guest" text={ex.question} />
                {ex.cards.map((card) => (
                  <AnswerCard key={card.key} card={card} />
                ))}
              </Animated.View>
            ))}
          </ScrollView>

          <View className="gap-3 border-t border-line pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
            <TopicChips onAsk={onChip} />
            <View className="px-5">
              <Input
                icon={MessageCircle}
                label="Ask about this stay"
                placeholder="Ask about this stay"
                value={text}
                onChangeText={setText}
                maxLength={MAX_QUESTION}
                returnKeyType="send"
                submitBehavior="submit"
                onSubmitEditing={send}
                className="rounded-full pr-1.5"
                trailing={
                  <IconButton
                    icon={ArrowUp}
                    label="Send"
                    size="sm"
                    variant="primary"
                    bordered={false}
                    disabled={!canSend}
                    accessibilityState={{ disabled: !canSend }}
                    onPress={send}
                    className={canSend ? undefined : "opacity-40"}
                  />
                }
              />
            </View>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
