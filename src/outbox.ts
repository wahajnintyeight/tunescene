import { useMemo, useRef, useState } from "react";
import * as Crypto from "expo-crypto";
import type { Request } from "./auth";

// A message shown at once and sent in the background.
export type Pending = {
  Nonce: string;
  Peer: string;
  Body: string;
  Created: string;
  state: "sending" | "sent" | "failed";
};
export type Outbox = {
  items: Pending[];
  add: (peer: string, body: string) => void;
  retry: (m: Pending) => void;
  drop: (nonces: string[]) => void;
  // Unsent text for each chat, kept while the member looks elsewhere.
  drafts: Record<string, string>;
};
// Lives above the screens, so leaving a chat does not lose what is on its way.
// It does not outlive the app.
export function useOutbox(request: Request, sent: () => void): Outbox {
  const [items, set] = useState<Pending[]>([]);
  const queues = useRef<Record<string, Promise<void>>>({});
  const drafts = useRef<Record<string, string>>({}).current;
  const actions = useMemo(() => {
    const mark = (nonce: string, state: Pending["state"]) =>
      set((all) => all.map((x) => (x.Nonce === nonce ? { ...x, state } : x)));
    function post({ Nonce, Peer, Body }: Pending) {
      // One at a time for each chat, so messages arrive in the order written.
      queues.current[Peer] = (queues.current[Peer] ?? Promise.resolve()).then(
        async () => {
          try {
            // The gateway ignores a repeat of the same nonce, so trying again
            // never sends a message twice.
            await request("/action", "POST", {
              Peer,
              Kind: "message",
              Body,
              Room: "",
              Nonce,
            });
            mark(Nonce, "sent");
            sent();
          } catch {
            mark(Nonce, "failed");
          }
        },
      );
    }
    return {
      add(Peer: string, Body: string) {
        const m: Pending = {
          Nonce: Crypto.randomUUID(),
          Peer,
          Body,
          Created: new Date().toISOString(),
          state: "sending",
        };
        set((all) => [...all, m]);
        post(m);
      },
      retry(m: Pending) {
        mark(m.Nonce, "sending");
        post(m);
      },
      drop: (nonces: string[]) =>
        set((all) => all.filter((x) => !nonces.includes(x.Nonce))),
    };
  }, [request]);
  return { items, drafts, ...actions };
}
