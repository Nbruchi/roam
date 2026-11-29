import { useReverification } from "@clerk/expo";
import { useRef, useState } from "react";

import { ReverifySheet, type ReverifyRequest } from "@/components/profile/reverify-sheet";

/**
 * Wraps a Clerk call that may need a fresh verification (revoking a session, deleting the account).
 * When Clerk asks, `sheet` opens and the call retries after the guest confirms; closing the sheet
 * rejects `run` with a `reverification_cancelled` error (check with `isReverificationCancelled`).
 * Render `sheet` once in the screen.
 */
export function useSensitiveAction<Args extends unknown[], Result>(fn: (...args: Args) => Promise<Result>) {
  const [request, setRequest] = useState<ReverifyRequest>();
  const nextId = useRef(0);
  const run = useReverification(fn, {
    onNeedsReverification: ({ level, complete, cancel }) => {
      nextId.current += 1;
      setRequest({ id: nextId.current, level, complete: () => complete(), cancel });
    },
  });
  const sheet = <ReverifySheet request={request} onClose={() => setRequest(undefined)} />;
  return { run, sheet };
}
