import { base, keep, type Session } from "./auth";

// The API's own accounts: create a session, register, then log in.
const root = base.replace(/\/social$/, "");
const patience = 18000;
const codes = {
  1001: "in",
  1007: "session",
  1013: "wrong",
  1014: "weak",
  1015: "registered",
  1016: "taken",
  1019: "wrong",
  1096: "wait",
  1097: "address",
} as const;
export type Refusal = (typeof codes)[keyof typeof codes] | "offline" | "other";
const words: Partial<Record<Refusal, string>> = {
  // The same words whether or not the account exists.
  wrong: "Email or password is incorrect.",
  weak: "Use 8 to 72 characters.",
  taken: "That email already has an account. Try signing in.",
  wait: "Too many attempts. Wait a minute and try again.",
  address: "Enter a valid email address.",
  offline: "Check your connection and try again.",
};
export class EmailError extends Error {
  why: Refusal;
  constructor(why: Refusal) {
    super(words[why] ?? "Something went wrong. Please try again.");
    this.why = why;
  }
}
async function call(
  method: string,
  path: string,
  body?: object,
  session?: string,
): Promise<{ why: Refusal; result: any }> {
  const ctrl = new AbortController(),
    timer = setTimeout(() => ctrl.abort(), patience);
  try {
    const res = await fetch(root + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "project-type": "tunescene",
        ...(session && { sessionId: session }),
      },
      body: body && JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) return { why: "other", result: null };
    const reply = await res.json();
    return {
      why: codes[reply.code as keyof typeof codes] ?? "other",
      result: reply.result,
    };
  } catch {
    throw new EmailError("offline");
  } finally {
    clearTimeout(timer);
  }
}
// Opened while the member types, so the press has less to wait for.
let ready: { at: number; id: Promise<string> } | undefined;
const fresh = 30 * 60000;
export function openSession() {
  if (ready && Date.now() - ready.at < fresh) return ready.id;
  const mine = {
    at: Date.now(),
    id: call("PUT", "/createSession").then(({ why, result }) => {
      if (why !== "session" || !result) throw new EmailError("other");
      return result as string;
    }),
  };
  ready = mine;
  mine.id.catch(() => {
    if (ready === mine) ready = undefined;
  });
  return mine.id;
}
export async function emailLogin(
  typed: string,
  password: string,
  create: boolean,
): Promise<Session> {
  const email = typed.trim().toLowerCase();
  const session = await openSession();
  let taken = false;
  if (create) {
    const { why } = await call(
      "POST",
      "/register",
      { email, name: "", password, confirmPassword: password },
      session,
    );
    taken = why === "taken";
    if (why !== "registered" && !taken) throw new EmailError(why);
  }
  // An address that is taken may be this member's own, when the first reply got
  // lost. The right password settles it.
  const { why, result } = await call(
    "POST",
    "/login",
    { email, password },
    session,
  );
  if (why !== "in" || !result?.token || !result.id)
    throw new EmailError(
      taken && why === "wrong" ? "taken" : why === "in" ? "other" : why,
    );
  // The next member to sign in here gets a session of their own.
  ready = undefined;
  return keep(result.token, result.id);
}
