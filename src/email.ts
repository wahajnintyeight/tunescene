import { configured, expired, persist, restore, Session } from "./auth";

const key = process.env.EXPO_PUBLIC_FIREBASE_KEY;
const endpoint = "https://identitytoolkit.googleapis.com/v1/accounts:";
export function emailError(code: string) {
  const c = code.split(" : ")[0];
  if (c === "EMAIL_EXISTS")
    return "That email is already in use. Try signing in or continue with Google.";
  if (
    [
      "INVALID_LOGIN_CREDENTIALS",
      "EMAIL_NOT_FOUND",
      "INVALID_PASSWORD",
    ].includes(c)
  )
    return "Email or password is incorrect.";
  if (c === "INVALID_EMAIL") return "Enter a valid email address.";
  if (c === "WEAK_PASSWORD")
    return "Use a password with at least 8 characters.";
  if (c === "TOO_MANY_ATTEMPTS_TRY_LATER")
    return "Too many attempts. Please try again later.";
  if (c === "USER_DISABLED") return "This account is disabled.";
  if (["OPERATION_NOT_ALLOWED", "PASSWORD_LOGIN_DISABLED"].includes(c))
    return "Email sign-in isn’t available yet.";
  if (c === "NETWORK") return "Check your connection and try again.";
  return "Something went wrong. Please try again.";
}
export class EmailError extends Error {
  code: string;
  constructor(code: string) {
    super(emailError(code));
    this.code = code.split(" : ")[0];
  }
}
// A slow network must end in an answer, not an endless spinner.
const patience = 18000;
async function call(action: string, body: object) {
  if (!configured) throw Error("Email sign-in isn’t available yet.");
  const ctrl = new AbortController(),
    timer = setTimeout(() => ctrl.abort(), patience);
  let res: Response, data: any;
  try {
    res = await fetch(endpoint + action + "?key=" + key, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    data = await res.json();
  } catch {
    throw new EmailError("NETWORK");
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new EmailError(String(data?.error?.message ?? ""));
  return data;
}
export async function emailLogin(
  email: string,
  password: string,
  create: boolean,
) {
  const data = await call(create ? "signUp" : "signInWithPassword", {
    email: email.trim(),
    password,
    returnSecureToken: true,
  });
  const session = await persist(data);
  if (create) {
    let sent = true;
    try {
      await resend(session);
    } catch {
      sent = false;
    }
    return { session, email: email.trim(), verified: false, sent };
  }
  const user = await lookup(session);
  // Confirmed a moment ago: the gateway only trusts a token that says so.
  if (user.emailVerified && !tokenClaims(session).email_verified)
    await refreshConfirmed(session);
  return {
    session,
    email: user.email || email.trim(),
    verified: !!user.emailVerified,
    sent: false,
  };
}
export async function lookup(session: Session) {
  const data = await call("lookup", { idToken: await session.get() }).catch(
    (e) => {
      if (
        ["INVALID_ID_TOKEN", "USER_NOT_FOUND", "TOKEN_EXPIRED"].includes(e.code)
      )
        throw expired;
      throw e;
    },
  );
  if (!data.users?.[0]) throw Error("Something went wrong. Please try again.");
  return data.users[0];
}
export async function refreshConfirmed(session: Session) {
  const next = await restore(session);
  if (!next) throw expired;
  session.token = next.token;
  session.until = next.until;
}
export async function resend(session: Session) {
  await call("sendOobCode", {
    requestType: "VERIFY_EMAIL",
    idToken: await session.get(),
  });
}
export async function resetPassword(email: string) {
  try {
    await call("sendOobCode", {
      requestType: "PASSWORD_RESET",
      email: email.trim(),
    });
  } catch (e) {
    if (!(e instanceof EmailError) || e.code !== "EMAIL_NOT_FOUND") throw e;
  }
}
export function tokenClaims(session: Session): {
  firebase?: { sign_in_provider?: string };
  email_verified?: boolean;
  email?: string;
} {
  try {
    const part = session.token
      .split(".")[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    return JSON.parse(globalThis.atob(part));
  } catch {
    return {};
  }
}
