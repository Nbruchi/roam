import {
  CalendarClock,
  CircleHelp,
  DollarSign,
  FileText,
  House,
  PawPrint,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import { View } from "react-native";

import { Icon, Tag, Text } from "@/components/ui";
import type { AnswerCard as Card, TopicKey } from "@/lib/ask";

const ICONS: Record<TopicKey, LucideIcon> = {
  checkIn: CalendarClock,
  cancellation: FileText,
  pets: PawPrint,
  houseRules: House,
  guests: Users,
  amenities: Sparkles,
  price: DollarSign,
};

/** One answer: the stay's own text or a Roam policy, word for word, with where it came from. Not pressable. */
export function AnswerCard({ card }: { card: Card }) {
  return (
    <View className="gap-3 rounded-xl bg-lavender-soft p-4">
      <View className="flex-row items-center gap-3">
        <View className="size-10 items-center justify-center rounded-lg bg-lavender/40">
          <Icon icon={card.kind === "policy" ? ShieldCheck : card.topic ? ICONS[card.topic] : CircleHelp} size={20} />
        </View>
        <Text variant="label" className="flex-1">
          {card.title}
        </Text>
      </View>

      {card.rows && (
        <View>
          {card.rows.map((row, i) => (
            <View
              key={row.label}
              className={`flex-row items-start justify-between gap-4 py-2.5 ${i > 0 ? "border-t border-line" : ""}`}
            >
              <Text variant="caption" className="flex-1 text-ink">
                {row.label}
              </Text>
              <Text variant="caption" className="flex-1 text-right">
                {row.value}
              </Text>
            </View>
          ))}
        </View>
      )}

      {card.paragraphs?.map((p, i) => (
        <Text key={i} variant="caption" className={i === 0 && !card.rows ? "text-ink" : undefined}>
          {p}
        </Text>
      ))}

      {card.tags && (
        <View className="flex-row flex-wrap gap-2">
          {card.tags.map((t) => (
            <Tag key={t} title={t} />
          ))}
        </View>
      )}

      {card.source && <Tag title={`Source: ${card.source}`} variant="info" icon={FileText} />}
    </View>
  );
}
