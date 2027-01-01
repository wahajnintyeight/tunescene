import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { Compass, Globe, MapPin } from "lucide-react-native";
import type { Request } from "./auth";
import { ask } from "./ask";
import { Buttons, Deck, UndoBtn, type Swipe } from "./Deck";
import { countryNamed, discoverPath, flag } from "./countries";
import { undoList, usePeople } from "./lists";
import { liking } from "./matches";
import {
  steady,
  undosLeft,
  untilNext,
  type Profile,
  type Undos,
} from "./model";
import { Btn, Empty, IconBtn, failure } from "./ui";

// The gateway takes 150 requests a minute. Someone swiping faster than that
// waits in line here, rather than having cards come back.
const pause = 5000,
  tries = 14;
async function patiently<T>(run: () => Promise<T>) {
  for (let left = tries; ; left--)
    try {
      return await run();
    } catch (e: any) {
      if (e?.status !== 429 || !left) throw e;
      await new Promise((done) => setTimeout(done, pause));
    }
}
function spent(next?: string) {
  ask(
    "No undos left",
    "You get 2 every 24 hours. " +
      (next
        ? `The next one is back in ${untilNext(next)}.`
        : "Please try again later."),
  );
}
// Who to show next. A swipe counts at once and is sent in the background, so
// nobody waits for the network between two cards.
export function useDiscover(
  request: Request,
  me: Pick<Profile, "Country" | "Preferences"> | undefined,
  // People asking to connect. They refresh more often than this list.
  asking: Profile[] | undefined,
  showing: boolean,
) {
  const cache = useQueryClient();
  // The preferred country, or else the member’s own as an option.
  const preferred = me?.Preferences?.Country;
  const country = preferred || me?.Country;
  const [chosen, local] = useState<boolean>(),
    // Decided here. The server may not have heard yet when the list reloads.
    [decided, decide] = useState<ReadonlySet<string>>(new Set()),
    // Back in front after an undo, or after a swipe that did not go through.
    [returned, bring] = useState<Profile>(),
    [undo, remember] = useState<Profile>();
  // The preference applies until the member looks worldwide.
  const region = !!country && (chosen ?? !!preferred);
  const list = usePeople(request, discoverPath(region ? country : ""), showing);
  // The server keeps count. This copy is only what the button shows.
  const undos = useQuery({ ...undoList(request), enabled: showing });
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
    if (showing && people.length < 15 && hasNextPage && !isFetching && !isError)
      void fetchNextPage();
  }, [showing, people.length, hasNextPage, isFetching, isError]);

  // In order, so an undo never overtakes its pass.
  const line = useRef(Promise.resolve()),
    queued = useRef(0),
    stale = useRef(false);
  function refresh() {
    stale.current = false;
    void cache.invalidateQueries({ queryKey: ["people", "/connections?"] });
    void cache.invalidateQueries({ queryKey: ["people", "/requests"] });
    void cache.invalidateQueries({ queryKey: ["chats"] });
  }
  function send(p: Profile, Kind: string, failed: (e: any) => void) {
    queued.current++;
    line.current = line.current.then(async () => {
      try {
        const act = () =>
          request<unknown>("/action", "POST", {
            Peer: p.ID,
            Kind,
            Body: "",
            Room: "",
            Nonce: Crypto.randomUUID(),
          });
        // For an undo the same answer means that none are left.
        const reply = await (Kind === "undo" ? act() : patiently(act));
        // Gateways without a limit answer true.
        if (Kind === "undo" && typeof reply === "object")
          cache.setQueryData(undoList(request).queryKey, reply as Undos);
        if (Kind !== "connect" && p.Relation !== "incoming") return;
        if (Kind === "connect") liking(p.ID);
        stale.current = true;
        // A likely match shows at once. The rest is read after the last swipe.
        if (p.Relation === "incoming") refresh();
      } catch (e) {
        failed(e);
      } finally {
        if (!--queued.current && stale.current) refresh();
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
    country,
    region,
    local,
    undo,
    swipe(p: Profile, kind: Swipe) {
      drop(p);
      if (kind === "pass") remember(p);
      send(p, kind, (e) => {
        restore(p);
        failure(e);
      });
    },
    // Decided somewhere else, such as on the open profile.
    settled(p: Profile, kind: string) {
      drop(p);
      if (kind === "pass") remember(p);
    },
    undosLeft: undosLeft(undos.data),
    takeBack(p: Profile) {
      const left = undosLeft(undos.data);
      if (left === 0) return spent(undos.data?.Next);
      const { queryKey } = undoList(request);
      if (left) cache.setQueryData(queryKey, { ...undos.data, Left: left - 1 });
      restore(p);
      send(p, "undo", async (e) => {
        drop(p);
        remember(p);
        await cache.invalidateQueries({ queryKey });
        // Used up on another phone, perhaps.
        const now = cache.getQueryData(queryKey);
        if (e?.status === 429 && undosLeft(now) === 0) spent(now?.Next);
        else failure(e);
      });
    },
  };
}
// Switches between the chosen country and everywhere. Its icon shows which.
export function ScopeBtn({ deck }: { deck: ReturnType<typeof useDiscover> }) {
  const { country, region, local } = deck;
  if (!country) return null;
  const known = countryNamed(country);
  return (
    <IconBtn
      Icon={region ? MapPin : Globe}
      emoji={region && known ? flag(known.ID) : undefined}
      label={region ? "Look worldwide" : "Look in " + country}
      on={() => local(!region)}
    />
  );
}
export function Discover({
  deck,
  tasted,
  open,
  addTaste,
}: {
  deck: ReturnType<typeof useDiscover>;
  tasted: boolean;
  open: (p: Profile) => void;
  addTaste: () => void;
}) {
  const { list, people, country, region, local } = deck;
  const passed = deck.undo;
  const undo = passed && {
    left: deck.undosLeft,
    on: () => deck.takeBack(passed),
  };
  return (
    <>
      {people.length ? (
        <Deck people={people} open={open} swipe={deck.swipe} undo={undo} />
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
        <Buttons>
          <UndoBtn undo={undo} />
        </Buttons>
      )}
    </>
  );
}
