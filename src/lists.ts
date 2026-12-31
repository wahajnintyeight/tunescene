import { queryOptions, useInfiniteQuery } from "@tanstack/react-query";
import type { Request } from "./auth";
import { keepPhotos } from "./images";
import type { Page, Profile, Talk, Undos } from "./model";

export const chatList = (request: Request) =>
  queryOptions({
    queryKey: ["chats"],
    queryFn: async ({ client }) => {
      const talks = await request<Talk[]>("/chats");
      keepPhotos(
        client,
        talks.map((t) => t.Person),
      );
      return talks;
    },
  });
// How many passes this member can still take back.
export const undoList = (request: Request) =>
  queryOptions({
    queryKey: ["undos"],
    queryFn: () => request<Undos>("/undos"),
  });
// People waiting for this member to accept.
export const askingList = (request: Request) =>
  queryOptions({
    queryKey: ["people", "/requests"],
    queryFn: async ({ client }) => {
      const people = await request<Profile[]>("/requests");
      keepPhotos(client, people);
      return people;
    },
  });
export function usePeople(request: Request, path: string, enabled: boolean) {
  return useInfiniteQuery({
    enabled,
    queryKey: ["people", path],
    initialPageParam: "",
    queryFn: async ({ pageParam, client }) => {
      const page = await request<Page>(path + "&after=" + pageParam);
      keepPhotos(client, page.People);
      return page;
    },
    getNextPageParam: (last) => last.Next || undefined,
  });
}
// The one person with this username, if any. Gateways before this change match
// parts of names and tastes too, so everyone else is left out here as well.
export const findByUsername = (request: Request, handle: string) =>
  queryOptions({
    queryKey: ["people", "/people?country=&q=" + handle],
    queryFn: async ({ client }) => {
      let after = "";
      for (let pages = 0; pages < 5; pages++) {
        const page = await request<Page>(
          "/people?country=&q=" + handle + "&after=" + after,
        );
        const people = page.People.filter((p) => p.Handle === handle);
        if (people.length || !page.Next) {
          keepPhotos(client, people);
          return people;
        }
        after = page.Next;
      }
      return [];
    },
  });
