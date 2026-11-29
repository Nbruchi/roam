import { Sheet, Text } from "@/components/ui";
import type { RoamPolicy } from "@/lib/sanity/types";

/** Rows the design shows before their feature exists (payment methods, notifications). */
export function ComingSoonSheet({ title, onDismiss }: { title: string | undefined; onDismiss: () => void }) {
  return (
    <Sheet isPresented={!!title} onDismiss={onDismiss}>
      <Text variant="heading">{title}</Text>
      <Text>This is coming soon. You&apos;ll be able to manage it here once it&apos;s ready.</Text>
    </Sheet>
  );
}

/** A Roam policy from Sanity, word for word. */
export function PolicySheet({
  policy,
  isPresented,
  onDismiss,
}: {
  policy: RoamPolicy | undefined;
  isPresented: boolean;
  onDismiss: () => void;
}) {
  return (
    <Sheet isPresented={isPresented} onDismiss={onDismiss}>
      {policy ? (
        <>
          <Text variant="heading">{policy.title}</Text>
          <Text variant="caption">Source: Roam policy · {policy.title}</Text>
          <Text className="pt-2">{policy.body}</Text>
        </>
      ) : (
        <>
          <Text variant="heading">Not available</Text>
          <Text>We couldn&apos;t load this right now. Check your connection and try again.</Text>
        </>
      )}
    </Sheet>
  );
}
