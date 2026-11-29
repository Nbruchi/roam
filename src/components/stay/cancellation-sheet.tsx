import { Sheet, Text } from "@/components/ui";
import type { StayDetail } from "@/lib/sanity/types";

/** The stay's cancellation policy, terms word for word from Sanity. */
export function CancellationSheet({
  stay,
  isPresented,
  onDismiss,
}: {
  stay: StayDetail;
  isPresented: boolean;
  onDismiss: () => void;
}) {
  const policy = stay.cancellation;
  return (
    <Sheet isPresented={isPresented} onDismiss={onDismiss}>
      {!policy ? (
        <>
          <Text variant="heading">Cancellation policy</Text>
          <Text>This stay hasn&apos;t shared its cancellation policy yet. Contact Roam support if you need it.</Text>
        </>
      ) : (
        <>
          <Text variant="heading">{policy.headline}</Text>
          <Text variant="label">{policy.summary}</Text>
          <Text variant="caption">
            Full refund up to {policy.fullRefundDaysBefore} {policy.fullRefundDaysBefore === 1 ? "day" : "days"}{" "}
            before check-in.
          </Text>
          <Text className="pt-2">{policy.terms}</Text>
        </>
      )}
    </Sheet>
  );
}
