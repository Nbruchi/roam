import { useAuth } from "@clerk/expo";
import { randomUUID } from "expo-crypto";
import { CaptureMethod, PaymentSheetError, useStripe } from "@stripe/stripe-react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import Animated, { Easing, FadeIn, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BookedBadge, riseIn } from "@/components/booking/booked-success";
import { Calendar, takenNights } from "@/components/booking/calendar";
import { LoadError } from "@/components/home/load-states";
import { Alert, Button, IconButton, Stepper, Text } from "@/components/ui";
import { posthog } from "@/config/posthog";
import type { CheckoutBody, Quote, QuoteResponse } from "@/lib/booking/api";
import {
  BookingRouteError,
  bookingErrorCopy,
  checkoutWithRecovery,
  fetchQuote,
  isUnknownOutcome,
  waitForCheckout,
} from "@/lib/booking/client";
import { useAvailability, useBookings } from "@/lib/booking/hooks";
import { dayNumber } from "@/lib/booking/rules";
import { stripeReturnUrl } from "@/lib/booking/stripe-return-url";
import { formatCents } from "@/lib/booking/total";
import { lightImpact, successNotification } from "@/lib/haptics";
import { useStay } from "@/lib/sanity/hooks";
import { useCachedQuery } from "@/lib/sanity/use-sanity-query";
import { colors } from "@/theme";

const ENTER = FadeIn.duration(250).easing(Easing.bezier(0.23, 1, 0.32, 1)).reduceMotion(ReduceMotion.System);

/** idle → paying (sheet open) → confirming (server writes the booking) → confirmed. */
type Phase = "idle" | "paying" | "confirming" | "confirmed" | "slow";

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function PriceRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-center justify-between">
      <Text variant={strong ? "label" : "body"}>{label}</Text>
      <Text variant={strong ? "label" : "body"} className={strong ? undefined : "text-ink"}>
        {value}
      </Text>
    </View>
  );
}

/**
 * Book a stay: pick dates and guests, see the server's price, pay in Stripe's PaymentSheet. The
 * sheet opens with no PaymentIntent; tapping Pay sends a ConfirmationToken to /api/checkout, which
 * holds the nights and confirms a manual-capture payment. The booking is written by the server.
 */
export default function BookStay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { getToken } = useAuth();
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const { data: stay, isPending: stayPending, error: stayError, retry: retryStay } = useStay(id);
  const availability = useAvailability(id);
  const trips = useBookings();

  const [range, setRange] = useState<{ checkIn?: string; checkOut?: string }>({});
  const [guests, setGuests] = useState(1);
  const [message, setMessage] = useState<{ text: string; variant: "error" | "success" }>();
  const [phase, setPhase] = useState<Phase>("idle");
  const checkoutId = useRef<string>(undefined);
  const serverError = useRef<unknown>(undefined);
  /** The last Pay tap's body (with its attempt id), so "Check again" can ask about that same attempt. */
  const lastAttempt = useRef<CheckoutBody>(undefined);
  const [slowText, setSlowText] = useState("Payment received. We're still confirming your booking.");
  const back = () => (router.canGoBack() ? router.back() : router.replace(`/stay/${id}`));

  const taken = takenNights(availability.data?.unavailable ?? []);
  const nights =
    range.checkIn && range.checkOut ? (dayNumber(range.checkOut) ?? 0) - (dayNumber(range.checkIn) ?? 0) : 0;

  // Price every complete selection on the server; the app never computes the charge.
  const selected = !!id && !!range.checkIn && !!range.checkOut;
  const quoteQuery = useCachedQuery<QuoteResponse>(
    `booking:quote:${id}:${range.checkIn}:${range.checkOut}:${guests}`,
    (signal) => fetchQuote({ stay: id, checkIn: range.checkIn ?? "", checkOut: range.checkOut ?? "", guests }, getToken, signal),
    { enabled: selected },
  );
  const quote: Quote | undefined = selected ? quoteQuery.data?.quote : undefined;
  const quoting = selected && quoteQuery.isPending;
  const quoteError = selected && !quote ? quoteQuery.error : undefined;
  const quoteTaken = quoteError instanceof BookingRouteError && quoteError.reason === "unavailable";
  const quoteMine = quoteError instanceof BookingRouteError && quoteError.reason === "already_booked";

  // Top of the booking funnel: once per visit to this screen.
  useEffect(() => {
    if (id) posthog?.capture("booking_opened", { stay_id: id });
  }, [id]);

  // Each distinct price the guest sees, and each one the server refused.
  const lastQuoteEvent = useRef<string>(undefined);
  const quoteErrorReason = quoteError instanceof BookingRouteError ? (quoteError.reason ?? `http_${quoteError.status}`) : quoteError ? "error" : undefined;
  useEffect(() => {
    const key = quote
      ? `shown:${quote.checkIn}:${quote.checkOut}:${quote.guests}:${quote.totalCents}`
      : quoteErrorReason
        ? `failed:${range.checkIn}:${range.checkOut}:${guests}:${quoteErrorReason}`
        : undefined;
    if (!key || key === lastQuoteEvent.current) return;
    lastQuoteEvent.current = key;
    if (quote) {
      posthog?.capture("booking_quote_shown", {
        stay_id: id,
        nights: quote.nights,
        guests: quote.guests,
        total_cents: quote.totalCents,
        currency: quote.currency,
      });
    } else {
      posthog?.capture("booking_quote_failed", { stay_id: id, reason: quoteErrorReason ?? "error" });
    }
  }, [quote, quoteErrorReason, id, range.checkIn, range.checkOut, guests]);

  // Someone else took these nights since the calendar loaded: show them as taken.
  useEffect(() => {
    if (quoteTaken) availability.retry();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the quote says the nights are taken
  }, [quoteTaken]);

  const handleServerError = (error: unknown) => {
    setMessage({ text: bookingErrorCopy(error), variant: "error" });
    if (!(error instanceof BookingRouteError)) return;
    if (error.reason === "unavailable") {
      setRange({});
      availability.retry();
    } else if (error.reason === "already_booked") {
      setRange({});
      void trips.refresh();
    } else if (error.reason === "price_changed") {
      void quoteQuery.refresh();
    }
  };

  type FailReason = "declined" | "conflict" | "cancelled" | "timeout" | "error" | "price_changed" | "already_booked" | "unknown";
  const failed = (reason: FailReason) => posthog?.capture("checkout_failed", { stay_id: id, reason });
  const failReason = (error: unknown): FailReason => {
    const reason = error instanceof BookingRouteError ? error.reason : undefined;
    if (reason === "declined") return "declined";
    if (reason === "unavailable") return "conflict";
    if (reason === "price_changed" || reason === "already_booked") return reason;
    return "error";
  };
  /** Errors that aren't a guest or payment outcome go to PostHog error tracking. */
  const reportError = (error: unknown, step: string) => {
    if (error instanceof BookingRouteError && error.status > 0 && error.status < 500) return;
    posthog?.captureException(error instanceof Error ? error : new Error(String(error)), { stay_id: id, step });
  };

  const pay = async () => {
    if (!quote || phase !== "idle") return;
    lightImpact();
    setMessage(undefined);
    setPhase("paying");
    checkoutId.current = undefined;
    serverError.current = undefined;

    const { error: initError } = await initPaymentSheet({
      merchantDisplayName: "Roam",
      returnURL: stripeReturnUrl(),
      allowsDelayedPaymentMethods: false,
      intentConfiguration: {
        mode: { amount: quote.totalCents, currencyCode: "USD", captureMethod: CaptureMethod.Manual },
        confirmationTokenConfirmHandler: async (token, intentCreationCallback) => {
          // A fresh attempt id per Pay; a lost response is retried with the same one.
          const body: CheckoutBody = {
            stay: quote.stay,
            checkIn: quote.checkIn,
            checkOut: quote.checkOut,
            guests: quote.guests,
            expectedTotalCents: quote.totalCents,
            confirmationTokenId: token.id,
            attemptId: randomUUID(),
          };
          lastAttempt.current = body;
          try {
            const res = await checkoutWithRecovery(body, getToken);
            checkoutId.current = res.checkoutId;
            if (res.recovered) posthog?.capture("checkout_recovered", { stay_id: id, outcome: "recovered" });
            intentCreationCallback({ clientSecret: res.clientSecret });
          } catch (error) {
            serverError.current = error;
            if (isUnknownOutcome(error)) posthog?.capture("checkout_recovered", { stay_id: id, outcome: "unknown" });
            else reportError(error, "checkout");
            const copy = bookingErrorCopy(error);
            intentCreationCallback({ error: { code: PaymentSheetError.Failed, message: copy, localizedMessage: copy } });
          }
        },
      },
    });
    if (initError) {
      console.warn("[book] PaymentSheet init failed", initError.code, initError.message);
      reportError(new Error(`PaymentSheet init failed: ${initError.code}`), "sheet_init");
      setMessage({ text: "Payment couldn't start. Try again in a moment.", variant: "error" });
      failed("error");
      setPhase("idle");
      return;
    }

    posthog?.capture("checkout_started", { stay_id: id, nights: quote.nights, guests: quote.guests });
    const { error } = await presentPaymentSheet();
    if (error) {
      if (isUnknownOutcome(serverError.current)) {
        // Never call an unknown result a failure: the server may have taken the payment.
        setSlowText("We're checking whether your payment went through. Don't pay again until this finishes.");
        setPhase("slow");
        failed("unknown");
        return;
      }
      if (serverError.current) {
        handleServerError(serverError.current);
        failed(failReason(serverError.current));
      } else if (error.code === PaymentSheetError.Canceled) {
        failed("cancelled");
      } else {
        console.warn("[book] PaymentSheet failed", error.code, error.message);
        setMessage({ text: error.localizedMessage ?? "Payment didn't go through. Try again.", variant: "error" });
        failed("declined");
      }
      setPhase("idle");
      return;
    }

    // Paid in the sheet; the server writes the booking (usually already done) and captures.
    const cid = checkoutId.current;
    if (!cid) {
      setSlowText("Payment received. We're still confirming your booking.");
      setPhase("slow");
      return;
    }
    setPhase("confirming");
    const status = await waitForCheckout(cid, getToken);
    if (status.state === "confirmed") {
      setPhase("confirmed");
      successNotification(); // same moment the badge appears
      posthog?.capture("booking_confirmed", {
        stay_id: id,
        nights: quote.nights,
        guests: quote.guests,
        total_cents: quote.totalCents,
        currency: quote.currency,
      });
      void trips.refresh();
      availability.retry();
    } else if (status.state === "conflict") {
      setPhase("idle");
      setRange({});
      availability.retry();
      setMessage({ text: "Those dates were just booked. Your card wasn't charged.", variant: "error" });
      failed("conflict");
    } else if (status.state === "failed") {
      setPhase("idle");
      setMessage({ text: "The payment didn't complete, so nothing was booked. Your card wasn't charged.", variant: "error" });
      failed("error");
    } else {
      setSlowText("Payment received. We're still confirming your booking.");
      setPhase("slow");
      failed("timeout");
    }
  };

  const checkAgain = async () => {
    setPhase("confirming");
    let cid = checkoutId.current;
    if (!cid && lastAttempt.current) {
      // Ask about the same Pay tap: the server answers from what it already did.
      try {
        cid = (await checkoutWithRecovery(lastAttempt.current, getToken)).checkoutId;
        checkoutId.current = cid;
      } catch (error) {
        if (isUnknownOutcome(error)) return setPhase("slow");
        setPhase("idle");
        handleServerError(error);
        reportError(error, "check_again");
        return;
      }
    }
    if (!cid) return router.replace("/trips");
    const status = await waitForCheckout(cid, getToken, 10_000);
    if (status.state === "confirmed") {
      setPhase("confirmed");
      successNotification();
      if (quote) {
        posthog?.capture("booking_confirmed", {
          stay_id: id,
          nights: quote.nights,
          guests: quote.guests,
          total_cents: quote.totalCents,
          currency: quote.currency,
          via: "check_again",
        });
      }
      void trips.refresh();
      availability.retry();
    } else if (status.state === "conflict" || status.state === "failed") {
      setPhase("idle");
      setMessage({ text: "The payment didn't complete, so nothing was booked. Your card wasn't charged.", variant: "error" });
    } else {
      setSlowText("Payment received. We're still confirming your booking.");
      setPhase("slow");
    }
  };

  if (stayPending) {
    return (
      <View className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator color={colors.ink} />
      </View>
    );
  }
  if (stayError || !stay) {
    return (
      <View className="flex-1 justify-center bg-surface px-5" style={{ paddingTop: insets.top }}>
        <LoadError onRetry={retryStay} />
      </View>
    );
  }

  if (phase === "confirmed" && quote) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-surface px-5" style={{ paddingBottom: insets.bottom }}>
        <BookedBadge />
        <Animated.View entering={riseIn(0)}>
          <Text variant="heading" className="text-center" accessibilityRole="header">
            You&apos;re booked
          </Text>
        </Animated.View>
        <Animated.View entering={riseIn(1)}>
          <Text className="text-center">
            {stay.title} · {shortDate(quote.checkIn)} – {shortDate(quote.checkOut)} · {quote.guests}{" "}
            {quote.guests === 1 ? "guest" : "guests"}
          </Text>
        </Animated.View>
        <Animated.View entering={riseIn(2)}>
          <Text variant="label">{formatCents(quote.totalCents)} paid</Text>
        </Animated.View>
        <Animated.View entering={riseIn(3)} className="w-full gap-3 pt-4">
          <Button title="View trip" onPress={() => router.replace("/trips")} />
          <Button title="Back to stay" variant="secondary" onPress={back} />
        </Animated.View>
      </View>
    );
  }

  const busy = phase === "paying" || phase === "confirming";
  const summary =
    range.checkIn && range.checkOut
      ? `${shortDate(range.checkIn)} – ${shortDate(range.checkOut)} · ${nights} ${nights === 1 ? "night" : "nights"}`
      : range.checkIn
        ? `Check-in ${shortDate(range.checkIn)} · pick check-out`
        : "Pick check-in";

  return (
    <View className="flex-1 bg-surface">
      <View className="flex-row items-center gap-3 px-5 pb-3" style={{ paddingTop: insets.top + 8 }}>
        <IconButton icon={ChevronLeft} label="Back" size="nav" variant="outline" onPress={back} />
        <View className="flex-1">
          <Text variant="title">Book your stay</Text>
          <Text variant="caption" numberOfLines={1}>
            {stay.title}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerClassName="gap-6 px-5 pb-6" contentContainerStyle={{ paddingBottom: 140 + insets.bottom }}>
        <View className="gap-3">
          <View className="flex-row items-baseline justify-between">
            <Text variant="section">Dates</Text>
            <Text variant="caption">{summary}</Text>
          </View>
          {availability.error && !availability.data ? (
            <LoadError onRetry={availability.retry} />
          ) : availability.isPending ? (
            <View className="h-72 items-center justify-center">
              <ActivityIndicator color={colors.ink} />
            </View>
          ) : (
            <Calendar
              checkIn={range.checkIn}
              checkOut={range.checkOut}
              taken={taken}
              onChange={(next) => {
                setMessage(undefined);
                setRange(next);
              }}
            />
          )}
        </View>

        <View className="flex-row items-center justify-between">
          <View className="gap-0.5">
            <Text variant="section">Guests</Text>
            <Text variant="caption">Up to {stay.maxGuests ?? 1}</Text>
          </View>
          <Stepper label="guests" value={guests} min={1} max={stay.maxGuests ?? 1} onChange={setGuests} />
        </View>

        {quoting && (
          <View className="h-24 items-center justify-center">
            <ActivityIndicator color={colors.ink} />
          </View>
        )}
        {quote && !quoting && (
          <Animated.View entering={ENTER} className="gap-3 rounded-lg border border-line p-4">
            <PriceRow
              label={`${formatCents(quote.pricePerNightCents)} × ${quote.nights} ${quote.nights === 1 ? "night" : "nights"}`}
              value={formatCents(quote.nightlySubtotalCents)}
            />
            <PriceRow label="Cleaning fee" value={formatCents(quote.cleaningFeeCents)} />
            <PriceRow label={`Roam service fee (${quote.serviceFeePercent}%)`} value={formatCents(quote.serviceFeeCents)} />
            <View className="h-px bg-line" />
            <PriceRow label="Total (USD)" value={formatCents(quote.totalCents)} strong />
            <Text variant="caption">Final price confirmed by Roam. Your card is charged only once the booking is secured.</Text>
          </Animated.View>
        )}

        {quoteError && !message && (
          <View className="gap-3">
            <Alert message={bookingErrorCopy(quoteError)} variant="error" />
            {quoteMine ? (
              <Button title="View trips" variant="secondary" onPress={() => router.navigate("/trips")} />
            ) : (
              !quoteTaken && <Button title="Try again" variant="secondary" onPress={quoteQuery.retry} />
            )}
          </View>
        )}
        {message && <Alert message={message.text} variant={message.variant} onDismiss={() => setMessage(undefined)} />}
        {phase === "slow" && (
          <View className="gap-3">
            <Alert message={slowText} variant="success" />
            <Button title="Check again" variant="secondary" onPress={checkAgain} />
            <Button title="View trips" variant="secondary" onPress={() => router.navigate("/trips")} />
          </View>
        )}
      </ScrollView>

      <View
        className="absolute inset-x-0 bottom-0 gap-2 rounded-t-sheet border-t border-line bg-surface px-5 pt-5"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        {phase === "confirming" && (
          <Text variant="caption" className="text-center">
            Confirming your booking…
          </Text>
        )}
        <Button
          title={quote ? `Confirm and pay ${formatCents(quote.totalCents)}` : "Confirm and pay"}
          disabled={!quote || quoting || phase === "slow"}
          loading={busy}
          onPress={pay}
        />
      </View>
    </View>
  );
}
