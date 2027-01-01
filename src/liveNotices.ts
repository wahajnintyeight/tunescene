import { useEffect } from "react";
import { AppState } from "react-native";
import { QueryObserver, useQueryClient } from "@tanstack/react-query";
import type { Request } from "./auth";
import { askingList, chatList } from "./lists";
import { matchText } from "./matches";
import type { Event, Profile, Talk } from "./model";
import type { Tap } from "./Push";

// The gateway hides a friend's pick from the chat list until both are in, so
// news of one can only come as a push.
export const pushOnly = (about: Tap) => about.kind === "pick";

// Worded like the gateway's own notifications.
function body(e: Event) {
  switch (e.Kind) {
    case "message": {
      if (!e.Attachment) return e.Body;
      const sent = e.Attachment.Type.startsWith("image/") ? "photo" : "file";
      return e.Body ? `Sent a ${sent}: ${e.Body}` : `Sent a ${sent}.`;
    }
    case "listen":
      return `Wants to listen to ${e.Body || "music"} with you.`;
    case "invite":
      return `Invited you to a ${e.Body} session.`;
    case "join":
      return "Joined your session.";
    case "finish":
      return "Ended your session.";
    case "recommend":
      return "Recommended: " + e.Body;
    case "react":
      return `Reacted ${e.Body} in your session.`;
    default:
      return "Sent you something new.";
  }
}
function wish(p: Profile) {
  const both = (p.Shared ?? []).slice(0, 2).join(" and ");
  return "Wants to connect with you." + (both ? ` You both like ${both}.` : "");
}

// Tells what is new in each list from what was in the one before. The first
// list, and the first after `rebase`, only sets what counts as already known.
export function watcher(show: (about: Tap) => void) {
  let chats: Map<string, number> | undefined,
    asking: Set<string> | undefined,
    // The gateway sends at most 100 requests, so answering one can bring an
    // old one into the list.
    full = false;
  const asked = new Set<string>();
  return {
    rebase() {
      chats = undefined;
      asking = undefined;
    },
    chats(talks: Talk[]) {
      const before = chats;
      chats = new Map(
        talks.map((t) => [
          t.Person.ID,
          Math.max(t.Last?.Seq ?? 0, before?.get(t.Person.ID) ?? 0),
        ]),
      );
      if (!before) return;
      // Newest first in the list, so the oldest news is told first.
      for (const { Person, Last, Unread } of [...talks].reverse()) {
        const about = { peer: Person.ID, title: Person.Name };
        const known = before.get(Person.ID);
        if (Last) {
          if (
            Last.Sender === Person.ID &&
            Last.Seq > (known ?? 0) &&
            Unread > 0 &&
            !Last.Deleted &&
            !pushOnly({ kind: Last.Kind })
          )
            show({ ...about, kind: Last.Kind, body: body(Last) });
        } else if (known === undefined && asking && !asked.has(Person.ID))
          // Not someone this member has just accepted.
          show({
            ...about,
            kind: "friends",
            body: matchText(Person),
          });
      }
    },
    asking(people: Profile[]) {
      const before = asking;
      asking = new Set(people.map((p) => p.ID));
      for (const p of people) {
        if (before && !full && !asked.has(p.ID))
          show({ kind: "request", peer: p.ID, title: p.Name, body: wish(p) });
        asked.add(p.ID);
      }
      full = people.length >= 100;
    },
  };
}

// Banners for what arrives while the app is open, from the lists the live
// connection keeps fresh. Needs no push. `show` and `chatting` must not change
// between renders.
export function useLiveNotices(
  request: Request,
  ready: boolean,
  show: (about: Tap) => void,
  // Whether a chat is open, when requests can wait to spare the gateway.
  chatting: () => boolean,
) {
  const cache = useQueryClient();
  useEffect(() => {
    if (!ready) return;
    const watch = watcher(show);
    let away = AppState.currentState === "background",
      since = 0;
    // Only lists loaded since the app was last opened. What came while it was
    // away was for the phone's own notifications to tell.
    const fresh = <T>(tell: (list: T) => void) => {
      let at = 0;
      return (r: { data?: T; dataUpdatedAt: number }) => {
        if (away || !r.data || r.dataUpdatedAt <= Math.max(at, since)) return;
        at = r.dataUpdatedAt;
        tell(r.data);
      };
    };
    const stops = [
      new QueryObserver(cache, {
        ...askingList(request),
        enabled: () => !chatting(),
      }).subscribe(fresh<Profile[]>(watch.asking)),
      new QueryObserver(cache, chatList(request)).subscribe(
        fresh<Talk[]>(watch.chats),
      ),
    ];
    const state = AppState.addEventListener("change", (now) => {
      if (now === "background") {
        away = true;
        watch.rebase();
      } else if (now === "active" && away) {
        away = false;
        since = Date.now();
      }
    });
    return () => {
      state.remove();
      stops.forEach((stop) => stop());
    };
  }, [ready]);
}
