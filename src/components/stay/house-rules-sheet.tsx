import { View } from "react-native";

import { Sheet, Text } from "@/components/ui";
import { formatTime } from "@/lib/booking/total";
import type { StayDetail } from "@/lib/sanity/types";

/** One labelled line of a stay's house rules, shown as stored. */
function Rule({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-start justify-between gap-4 border-b border-line py-4">
      <Text variant="label" className="flex-1">
        {label}
      </Text>
      <Text variant="body" className="flex-1 text-right">
        {value}
      </Text>
    </View>
  );
}

/** This stay's house rules, word for word from Sanity. Opened from "Ask about policies". */
export function HouseRulesSheet({
  stay,
  isPresented,
  onDismiss,
}: {
  stay: StayDetail;
  isPresented: boolean;
  onDismiss: () => void;
}) {
  const rules = stay.houseRules;
  return (
    <Sheet isPresented={isPresented} onDismiss={onDismiss}>
      <Text variant="heading">House rules</Text>
      <Text variant="caption">{stay.title}</Text>
      {!rules ? (
        <Text className="mt-2">
          This stay hasn&apos;t shared its house rules yet. Contact Roam support if you need them.
        </Text>
      ) : (
        <View>
          {rules.checkInTime && <Rule label="Check-in" value={formatTime(rules.checkInTime)} />}
          {rules.checkOutTime && <Rule label="Check-out" value={formatTime(rules.checkOutTime)} />}
          {rules.quietHoursStart && rules.quietHoursEnd && (
            <Rule
              label="Quiet hours"
              value={`${formatTime(rules.quietHoursStart)} to ${formatTime(rules.quietHoursEnd)}`}
            />
          )}
          {rules.smokingAllowed !== undefined && (
            <Rule label="Smoking" value={rules.smokingAllowed ? "Allowed" : "Not allowed"} />
          )}
          {rules.partiesAllowed !== undefined && (
            <Rule label="Parties and events" value={rules.partiesAllowed ? "Allowed" : "Not allowed"} />
          )}
          <Rule label="Pets" value={stay.petsAllowed ? "Allowed" : "Not allowed"} />
          {rules.additionalRules && rules.additionalRules.length > 0 && (
            <View className="gap-3 pt-5">
              <Text variant="label">Additional rules</Text>
              {rules.additionalRules.map((rule, i) => (
                <Text key={i}>{rule}</Text>
              ))}
            </View>
          )}
        </View>
      )}
    </Sheet>
  );
}
