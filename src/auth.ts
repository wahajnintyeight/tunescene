import * as Secure from "expo-secure-store";
import * as Apple from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
const signInModule = () =>
  require("@react-native-google-signin/google-signin") as typeof import("@react-native-google-signin/google-signin");
import { Platform } from "react-native";
import Constants from "expo-constants";
const key = process.env.EXPO_PUBLIC_FIREBASE_KEY;
const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_ID;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_ID;
export const base = process.env.EXPO_PUBLIC_GATEWAY?.replace(/\/$/, "") ?? "";
export const deviceQA =
  __DEV__ &&
  process.env.EXPO_PUBLIC_DEVICE_QA === "1" &&
  base === "http://127.0.0.1:56975";
export const configured = base.startsWith("https://");
export const expoGo = String(Constants?.executionEnvironment) === "storeClient";
export const googleAvailable = Boolean(
  !expoGo && key && webClientId && (Platform.OS !== "ios" || iosClientId),
);
export const appleAvailable = Boolean(key && Platform.OS === "ios" && !expoGo);
const storage = "social.refresh";
// A login from the API itself. It has no refresh token: using it renews it.
const own = "social.login";
export const expired = new Error("Session expired. Please sign in again.");
async function exchange(url: string, body: string, json = false) {
  const res = await fetch(url + "?key=" + key, {
    method: "POST",
    headers: {
      "Content-Type": json
        ? "application/json"
        : "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!json && res.status === 400) throw expired;
  if (!res.ok)
    throw Error(
      "Unable to authenticate. Check your sign-in settings and try again.",
    );
  return res.json();
}
export class Session {
  token: string;
  uid: string;
  until: number;
  pending?: Promise<string>;
  closed = false;
  own = false;
  constructor(data: any) {
    this.token = data.idToken ?? data.id_token;
    this.uid = data.localId ?? data.user_id;
    this.until = Date.now() + 3000000;
  }
  async get() {
    if (this.closed) throw expired;
    if (this.own || Date.now() < this.until) return this.token;
    return (this.pending ??= restore(this)
      .then((s) => {
        if (!s || s.uid !== this.uid) throw expired;
        this.token = s.token;
        this.until = s.until;
        return s.token;
      })
      .finally(() => {
        this.pending = undefined;
      }));
  }
  async logout() {
    this.closed = true;
    await this.pending?.catch(() => {});
    if (deviceQA) return;
    await Secure.deleteItemAsync(own);
    await Secure.deleteItemAsync(storage);
    await Secure.deleteItemAsync("social.device");
    if (this.own) {
      // Signed out here already. Telling the server can happen behind it.
      void fetch(base + "/logout", {
        method: "POST",
        headers: { Authorization: "Bearer " + this.token },
      }).catch(() => {});
      return;
    }
    if (googleAvailable) {
      try {
        const { GoogleSignin } = signInModule();
        GoogleSignin.configure({ webClientId, iosClientId });
        await GoogleSignin.signOut().catch(() => {});
      } catch {}
    }
  }
}
async function persist(data: any, owner?: Session) {
  const s = new Session(data);
  if (
    owner?.closed ||
    !s.uid ||
    !s.token ||
    data.needConfirmation ||
    (owner && owner.uid !== s.uid)
  )
    throw expired;
  await Secure.setItemAsync(storage, data.refreshToken ?? data.refresh_token);
  return s;
}
function ownSession(token: string, id: string) {
  const s = new Session({ idToken: token, localId: "phoenix-" + id });
  s.own = true;
  return s;
}
export async function keep(token: string, id: string) {
  await Secure.setItemAsync(own, JSON.stringify({ token, id }));
  return ownSession(token, id);
}
export async function restore(owner?: Session) {
  const saved = await Secure.getItemAsync(own);
  if (saved) {
    const { token, id } = JSON.parse(saved);
    return ownSession(token, id);
  }
  const token = await Secure.getItemAsync(storage);
  if (!token) return null;
  if (!configured)
    throw Error("Configure the gateway and Firebase before signing in.");
  return persist(
    await exchange(
      "https://securetoken.googleapis.com/v1/token",
      "grant_type=refresh_token&refresh_token=" + encodeURIComponent(token),
    ),
    owner,
  );
}
// Google Play services reports numeric status codes with messages such as
// INTERNAL_ERROR, which mean nothing to members.
export function signInError(e: any) {
  const code = String(e?.code ?? "");
  if (code === "7") return Error("Check your connection and try again.");
  if (code === "10")
    return Error("Google sign-in isn’t set up correctly in this build.");
  return Error("Sign-in was interrupted. Please try again.");
}
export type Identity = { name?: string; photo?: string };
// Asks Firebase for the name and Google photo of the signed-in account. Nothing
// is stored, and a failure only means the setup form starts blank.
export async function identity(s: Session): Promise<Identity> {
  if (s.own || !configured || deviceQA) return {};
  const { users } = await exchange(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup",
    JSON.stringify({ idToken: await s.get() }),
    true,
  );
  const google = users?.[0]?.providerUserInfo?.find(
    (p: any) => p.providerId === "google.com",
  );
  return {
    name: users?.[0]?.displayName ?? google?.displayName,
    // Google returns a 96 pixel thumbnail unless a larger size is requested.
    photo: google?.photoUrl?.replace(/=s\d+(-c)?$/, "=s1024-c"),
  };
}
export async function login(apple: boolean) {
  if (!configured || (!apple && !googleAvailable) || (apple && !appleAvailable))
    throw Error("Sign-in isn’t set up in this build yet.");
  let idToken,
    nonce = "";
  if (apple) {
    nonce = Crypto.randomUUID();
    const result = await Apple.signInAsync({
      nonce: await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        nonce,
      ),
    });
    idToken = result.identityToken;
  } else {
    const { GoogleSignin } = signInModule();
    GoogleSignin.configure({ webClientId, iosClientId });
    await GoogleSignin.hasPlayServices();
    const result = await GoogleSignin.signIn().catch((e) => {
      throw signInError(e);
    });
    if (result.type === "cancelled") return null;
    idToken = result.data.idToken;
  }
  if (!idToken) throw expired;
  const postBody =
    "id_token=" +
    encodeURIComponent(idToken) +
    "&providerId=" +
    (apple ? "apple.com&nonce=" + nonce : "google.com");
  return persist(
    await exchange(
      "https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp",
      JSON.stringify({
        postBody,
        requestUri: "http://localhost",
        returnSecureToken: true,
        returnIdpCredential: true,
      }),
      true,
    ),
  );
}
export class HTTPError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function client(s: Session, onExpired: () => void) {
  return async function request<T>(
    path: string,
    method = "GET",
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    try {
      const token = await s.get();
      const ctrl = new AbortController();
      const abort = () => ctrl.abort();
      if (signal?.aborted) abort();
      else signal?.addEventListener("abort", abort, { once: true });
      const photo = path.startsWith("/photos");
      const spotify = path.startsWith("/spotify");
      const timer = setTimeout(
        () => ctrl.abort(),
        photo && method === "POST" ? 60000 : 18000,
      );
      const res = await fetch(base + path, {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      }).finally(() => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
      });
      if (res.headers.get("x-social-api") !== "1")
        throw Error(
          "The social gateway is unavailable. Please try again later.",
        );
      if (res.status === 401) throw expired;
      if (!res.ok)
        throw new HTTPError(
          res.status,
          (
            {
              400: photo
                ? "That photo couldn’t be used. Try a different one."
                : spotify
                  ? "Spotify sign-in didn’t finish. Please try again."
                  : "Check the fields and date of birth.",
              403: spotify
                ? "Spotify doesn’t allow this account to connect yet."
                : "Access denied. For deletion, sign in again first.",
              409: "That name or action is already in use.",
              429: "Please wait a minute and retry.",
              ...(spotify && {
                502: "Spotify isn’t responding. Try again later.",
                503: "Connecting Spotify isn’t available right now.",
              }),
            } as Record<number, string>
          )[res.status] ?? "Service unavailable. Try again.",
        );
      return res.json();
    } catch (e) {
      if (e === expired && !s.closed) onExpired();
      throw e;
    }
  };
}
export type Request = ReturnType<typeof client>;
