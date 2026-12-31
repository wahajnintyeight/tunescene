import {
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
} from "@tanstack/react-query";
import type { Request } from "./auth";
import { keepPhotos } from "./images";
import type { Page, Profile, Talk } from "./model";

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
export function usePeople(
  request: Request,
  path: string,
  enabled: boolean,
  // Leaves the last results up while the next search loads.
  keep = false,
) {
  return useInfiniteQuery({
    enabled,
    placeholderData: keep ? keepPreviousData : undefined,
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
