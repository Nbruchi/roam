import { useUser } from "@clerk/expo";
import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, AppState } from "react-native";

import { posthog } from "@/config/posthog";
import { authErrorMessage } from "@/lib/auth/errors";
import { lightImpact } from "@/lib/haptics";

import { readSavedStays, SAVED_FULL_MESSAGE, toggleId } from "./saved-stays";

/** Rapid taps collapse into one write of the latest list. */
const DEBOUNCE_MS = 400;
/** A failed write is retried once after this; later retries wait for the next toggle or foreground. */
const RETRY_MS = 2_000;

type SavedStaysState = {
  /** Saved stay slugs, newest first. */
  ids: string[];
  saved: Set<string>;
  /** Saves or unsaves a stay: haptic on save, `saved_stay_updated`, then a debounced Clerk write. */
  toggleSaved: (id: string) => void;
  /** The last write failed twice; the list on screen is kept and retried. */
  unsynced: boolean;
};

const SavedStaysContext = createContext<SavedStaysState | null>(null);

/**
 * Saved stays persisted in Clerk `unsafeMetadata.savedStays` (private to the guest, synced across
 * devices). Taps update the screen at once; while a write is pending the local list wins, otherwise
 * the list follows the Clerk user. `updateMetadata` deep-merges objects but replaces arrays, so each
 * write sends the whole list and `homeCity` is kept.
 */
export function SavedStaysProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  const [local, setLocal] = useState<string[] | null>(null);
  const [unsynced, setUnsynced] = useState(false);

  const userRef = useRef(user);
  const pending = useRef<string[] | null>(null);
  const writing = useRef(false);
  const failures = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flushRef = useRef<() => Promise<void>>(async () => {});

  const ids = local ?? readSavedStays(user);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const schedule = (ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flushRef.current(), ms);
  };

  // Kept in a ref so timers and the AppState listener always run the latest version.
  useEffect(() => {
    flushRef.current = async () => {
      const target = userRef.current;
      const list = pending.current;
      if (!target || !list || writing.current) return;
      writing.current = true;
      try {
        await target.updateMetadata({ unsafeMetadata: { savedStays: list } });
        failures.current = 0;
        setUnsynced(false);
        // Only hand back to the Clerk user if nothing changed during the write.
        if (pending.current === list) {
          pending.current = null;
          setLocal(null);
        }
      } catch (error) {
        authErrorMessage(error, "saved: updateMetadata()");
        failures.current += 1;
        if (failures.current === 1) schedule(RETRY_MS);
        else setUnsynced(true);
        return;
      } finally {
        writing.current = false;
      }
      if (pending.current) schedule(0);
    };
  });

  // Foreground: send anything unsent, or pick up changes made on another device.
  // Background: send a write still waiting on its debounce.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (pending.current) {
        if (state === "active") failures.current = 0;
        if (state === "active" || state === "background") schedule(0);
        return;
      }
      if (state === "active") {
        userRef.current?.reload().catch((error: unknown) => authErrorMessage(error, "saved: user.reload()"));
      }
    });
    return () => {
      sub.remove();
      clearTimeout(timer.current);
    };
  }, []);

  const toggleSaved = (id: string) => {
    const result = toggleId(pending.current ?? ids, id);
    if (result.refused) {
      Alert.alert("Saved stays are full", SAVED_FULL_MESSAGE);
      return;
    }
    if (result.saved) lightImpact();
    posthog?.capture("saved_stay_updated", { action: result.saved ? "saved" : "removed", stay_id: id });
    pending.current = result.list;
    failures.current = 0;
    setLocal(result.list);
    schedule(DEBOUNCE_MS);
  };

  return (
    <SavedStaysContext value={{ ids, saved: new Set(ids), toggleSaved, unsynced }}>{children}</SavedStaysContext>
  );
}

export function useSavedStays() {
  const ctx = use(SavedStaysContext);
  if (!ctx) throw new Error("useSavedStays must be used inside SavedStaysProvider ((app)/_layout.tsx).");
  return ctx;
}
