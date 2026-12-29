import { infiniteQueryOptions } from "@tanstack/react-query";
import type { Request } from "./auth";
import type { Event } from "./model";

export const chatHistory = (request: Request, peer: string) =>
  infiniteQueryOptions({
    queryKey: ["events", peer],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      request<Event[]>(
        "/events?peer=" + peer + "&before=" + pageParam,
        "GET",
        undefined,
        signal,
      ),
    getNextPageParam: (p) => (p.length === 100 ? String(p[99].Seq) : undefined),
  });
