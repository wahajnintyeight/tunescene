import { useMemo, useRef, useState } from "react";
import * as Crypto from "expo-crypto";
import { HTTPError, type Request, type Session } from "./auth";
import { upload, type LocalFile } from "./attach";

// A message shown at once and sent in the background.
export type Pending = {
  Nonce: string;
  Peer: string;
  Body: string;
  Created: string;
  ReplyTo?: number;
  File?: LocalFile;
  UploadNonce?: string;
  AttachmentID?: string;
  state: "sending" | "sent" | "failed";
};
export type Outbox = {
  items: Pending[];
  add: (peer: string, body: string, replyTo?: number, file?: LocalFile) => void;
  retry: (m: Pending) => void;
  drop: (nonces: string[]) => void;
  // Unsent text for each chat, kept while the member looks elsewhere.
  drafts: Record<string, string>;
};
// Lives above the screens, so leaving a chat does not lose what is on its way.
// It does not outlive the app.
export function useOutbox(
  request: Request,
  sent: () => void,
  session?: Session,
  onExpired?: () => void,
): Outbox {
  const [items, set] = useState<Pending[]>([]);
  const queues = useRef<Record<string, Promise<void>>>({});
  const drafts = useRef<Record<string, string>>({}).current;
  const actions = useMemo(() => {
    const mark = (nonce: string, state: Pending["state"]) =>
      set((all) => all.map((x) => (x.Nonce === nonce ? { ...x, state } : x)));
    function post(m: Pending) {
      const { Nonce, Peer, Body, ReplyTo } = m;
      const remember = () =>
        set((all) =>
          all.map((x) =>
            x.Nonce === Nonce
              ? {
                  ...x,
                  UploadNonce: m.UploadNonce,
                  AttachmentID: m.AttachmentID,
                }
              : x,
          ),
        );
      const stage = async () => {
        if (!session || !m.File)
          throw Error("Attachment upload is unavailable.");
        m.UploadNonce ??= Crypto.randomUUID();
        remember();
        let result;
        try {
          result = await upload(
            session,
            Peer,
            m.UploadNonce,
            m.File,
            onExpired,
          );
        } catch (error) {
          if (!(error instanceof HTTPError) || error.status !== 409)
            throw error;
          m.UploadNonce = Crypto.randomUUID();
          remember();
          result = await upload(
            session,
            Peer,
            m.UploadNonce,
            m.File,
            onExpired,
          );
        }
        m.AttachmentID = result.ID;
        remember();
      };
      const send = () =>
        request("/action", "POST", {
          Peer,
          Kind: "message",
          Body,
          Room: "",
          Nonce,
          ...(ReplyTo ? { ReplyTo } : {}),
          ...(m.AttachmentID ? { Attachment: m.AttachmentID } : {}),
        });
      queues.current[Peer] = (queues.current[Peer] ?? Promise.resolve()).then(
        async () => {
          try {
            if (m.File && !m.AttachmentID) await stage();
            try {
              await send();
            } catch (error) {
              if (
                !m.File ||
                !m.AttachmentID ||
                !(error instanceof HTTPError) ||
                error.status !== 404
              )
                throw error;
              m.AttachmentID = undefined;
              m.UploadNonce = Crypto.randomUUID();
              remember();
              await stage();
              await send();
            }
            mark(Nonce, "sent");
            sent();
          } catch {
            mark(Nonce, "failed");
          }
        },
      );
    }
    return {
      add(Peer: string, Body: string, ReplyTo?: number, File?: LocalFile) {
        const m: Pending = {
          Nonce: Crypto.randomUUID(),
          Peer,
          Body,
          ...(ReplyTo ? { ReplyTo } : {}),
          ...(File ? { File } : {}),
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
  }, [request, session, onExpired]);
  return { items, drafts, ...actions };
}
