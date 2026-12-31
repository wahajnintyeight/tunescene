import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { Compass } from "lucide-react-native";
import type { Request } from "./auth";
import { Deck, type Swipe } from "./Deck";
import { usePeople } from "./lists";
import { steady, type Profile } from "./model";
import { Btn, Empty, Segment, failure } from "./ui";

// Who to show next. A swipe counts at once and is sent in the background, so
// nobody waits for the network between two cards.
export function useDiscover(
  request: Request,
  country: string | undefined,
  // People asking to connect. They refresh more often than this list.
  asking: Profile[] | undefined,
  showing: boolean,
) {
  const cache = useQueryClient();
  const [region, local] = useState(false),
    // Decided here. The server may not have heard yet when the list reloads.
    [decided, decide] = useState<ReadonlySet<string>>(new Set()),
    // Back in front after an undo, or after a swipe that did not go through.
    [returned, bring] = useState<Profile>(),
    [undo, remember] = useState<Profile>();
  const list = usePeople(
    request,
    "/people?country=" + encodeURIComponent((region && country) || ""),
    showing,
  );
  const shown = useRef<string[]>([]);
  const people = useMemo(() => {
    const all = (list.data?.pages.flatMap((x) => x.People) ?? []).map((p) =>
      p.Relation === "new" ? (asking?.find((x) => x.ID === p.ID) ?? p) : p,
    );
    // A reload must not swap the card under someone's thumb.
    const rest = steady(
      shown.current,
      all.filter((p) => !decided.has(p.ID) && p.ID !== returned?.ID),
    );
    return returned ? [returned, ...rest] : rest;
  }, [list.data, asking, decided, returned]);
  useEffect(() => {
    shown.current = people.slice(0, 2).map((p) => p.ID);
  }, [people]);
  // The next page arrives well before the last card.
  const { hasNextPage, isFetching, isError, fetchNextPage } = list;
  useEffect(() => {
    if (showing && people.length < 8 && hasNextPage && !isFetching && !isError)
      void fetchNextPage();
  }, [showing, people.length, hasNextPage, isFetching, isError]);

  // In order, so an undo never overtakes its pass.
  const line = useRef(Promise.resolve());
  function send(p: Profile, Kind: string, failed: () => void) {
    line.current = line.current.then(async () => {
      try {
        await request("/action", "POST", {
          Peer: p.ID,
          Kind,
          Body: "",
          Room: "",
          Nonce: Crypto.randomUUID(),
        });
        if (Kind !== "connect" && p.Relation !== "incoming") return;
        void cache.invalidateQueries({ queryKey: ["people", "/connections?"] });
        void cache.invalidateQueries({ queryKey: ["people", "/requests"] });
        void cache.invalidateQueries({ queryKey: ["chats"] });
      } catch (e) {
        failed();
        failure(e);
      }
    });
  }
  const mark = (id: string, done: boolean) =>
    decide((old) => {
      const now = new Set(old);
      if (done) now.add(id);
      else now.delete(id);
      return now;
    });
  const drop = (p: Profile) => {
    mark(p.ID, true);
    bring((x) => (x?.ID === p.ID ? undefined : x));
  };
  const restore = (p: Profile) => {
    mark(p.ID, false);
    bring(p);
    remember((x) => (x?.ID === p.ID ? undefined : x));
  };
  return {
    list,
    people,
    region,
    local,
    undo,
    swipe(p: Profile, kind: Swipe) {
      drop(p);
      if (kind === "pass") remember(p);
      send(p, kind, () => restore(p));
    },
    // Decided somewhere else, such as on the open profile.
    settled(p: Profile, kind: string) {
      drop(p);
      if (kind === "pass") remember(p);
    },
    takeBack(p: Profile) {
      restore(p);
      send(p, "undo", () => {
        drop(p);
        remember(p);
      });
    },
  };
}
export function Discover({
  deck,
  country,
  tasted,
  open,
  addTaste,
}: {
  deck: ReturnType<typeof useDiscover>;
  country?: string;
  tasted: boolean;
  open: (p: Profile) => void;
  addTaste: () => void;
}) {
  const { list, people, region, local, undo } = deck;
  return (
    <>
      {!!country && (
        <Segment
          options={[{ text: "Worldwide" }, { text: country }]}
          at={region ? 1 : 0}
          on={(i) => local(i === 1)}
        />
      )}
      {people.length ? (
        <Deck
          people={people}
          open={open}
          swipe={deck.swipe}
          undo={undo && (() => deck.takeBack(undo))}
        />
      ) : list.isError ? (
        <Btn on={() => void list.refetch()}>Retry loading</Btn>
      ) : list.isLoading || list.hasNextPage ? (
        <ActivityIndicator />
      ) : (
        <Empty
          Icon={Compass}
          title={region ? `You’re caught up in ${country}` : "You’re caught up"}
          detail={
            region
              ? "There may be more people elsewhere."
              : tasted
                ? "New people show up here as they join. More picks help us place you."
                : "Add what you love, so we can show who shares it."
          }
          action={
            region
              ? { text: "Look worldwide", on: () => local(false) }
              : {
                  text: tasted ? "Add more taste" : "Add your taste",
                  on: addTaste,
                }
          }
        />
      )}
      {undo && !people.length && (
        <Btn on={() => deck.takeBack(undo)}>Undo pass</Btn>
      )}
    </>
  );
}
