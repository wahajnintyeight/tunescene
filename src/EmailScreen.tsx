import React, { useEffect, useRef, useState } from "react";
import { AppState, Pressable, TextInput, View } from "react-native";
import { Check, Eye, EyeOff, MailCheck } from "lucide-react-native";
import {
  Bar,
  Btn,
  Field,
  PageView,
  Segment,
  T,
  useBack,
  useColors,
} from "./ui";
import {
  EmailError,
  emailLogin,
  lookup,
  refreshConfirmed,
  resend,
  resetPassword,
} from "./email";
import { expired, type Session } from "./auth";

type Pending = { session: Session; email: string; sent: boolean };
type Problem = { at: "email" | "password" | "page"; text: string };
const CHECK = 4000,
  COOLDOWN = 60,
  LEAST = 8;
const plausible = (email: string) => /^\S+@\S+\.\S+$/.test(email.trim());

// Which field a refusal belongs under.
function place(e: unknown): Problem {
  const code = e instanceof EmailError ? e.code : "";
  return {
    at: ["EMAIL_EXISTS", "INVALID_EMAIL"].includes(code)
      ? "email"
      : [
            "INVALID_LOGIN_CREDENTIALS",
            "EMAIL_NOT_FOUND",
            "INVALID_PASSWORD",
            "WEAK_PASSWORD",
          ].includes(code)
        ? "password"
        : "page",
    text: (e as Error).message,
  };
}
function Quiet({ children, on }: { children: string; on: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={on}
      style={({ pressed }) => ({
        minHeight: 48,
        alignSelf: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <T bold size={15} tone="accent">
        {children}
      </T>
    </Pressable>
  );
}

export function EmailScreen({
  back,
  done,
  initial,
}: {
  back: () => void;
  done: (s: Session) => void;
  initial?: Pending;
}) {
  const [pending, hold] = useState(initial),
    [forgot, forget] = useState(false),
    [create, setCreate] = useState(true),
    [email, setEmail] = useState(initial?.email ?? "");
  // Signing out of the unconfirmed account frees the form for another address.
  function leave() {
    const old = pending;
    hold(undefined);
    void old?.session.logout().catch(() => {});
  }
  if (pending)
    return (
      <Confirm key="confirm" pending={pending} done={done} leave={leave} />
    );
  if (forgot)
    return (
      <Forgot
        key="forgot"
        email={email}
        setEmail={setEmail}
        back={() => {
          setCreate(false);
          forget(false);
        }}
      />
    );
  return (
    <Form
      key="form"
      back={back}
      create={create}
      setCreate={setCreate}
      email={email}
      setEmail={setEmail}
      forgot={() => forget(true)}
      done={done}
      confirm={hold}
    />
  );
}

// Runs one thing at a time, however often it is pressed.
function useOnce() {
  const lock = useRef(false),
    [busy, wait] = useState(false),
    [problem, setProblem] = useState<Problem>();
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    setProblem(undefined);
    try {
      await fn();
    } catch (e) {
      setProblem(place(e));
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return { busy, problem, setProblem, run };
}
const under = (p: Problem | undefined, at: Problem["at"]) =>
  p?.at === at ? p.text : undefined;
function PageProblem({ problem }: { problem?: Problem }) {
  const text = under(problem, "page");
  return text ? (
    <View accessibilityLiveRegion="polite">
      <T size={14} tone="rose">
        {text}
      </T>
    </View>
  ) : null;
}

function Form({
  back,
  create,
  setCreate,
  email,
  setEmail,
  forgot,
  done,
  confirm,
}: {
  back: () => void;
  create: boolean;
  setCreate: (x: boolean) => void;
  email: string;
  setEmail: (x: string) => void;
  forgot: () => void;
  done: (s: Session) => void;
  confirm: (p: Pending) => void;
}) {
  const c = useColors();
  const [password, setPassword] = useState(""),
    [show, setShow] = useState(false);
  const { busy, problem, setProblem, run } = useOnce();
  const pass = useRef<React.ComponentRef<typeof TextInput>>(null);
  const enough = password.length >= LEAST;
  useBack(() => {
    back();
    return true;
  });
  function submit() {
    if (!plausible(email))
      return setProblem({ at: "email", text: "Enter a valid email address." });
    if (!password)
      return setProblem({ at: "password", text: "Enter your password." });
    if (create && !enough)
      return setProblem({
        at: "password",
        text: `Use at least ${LEAST} characters.`,
      });
    void run(async () => {
      const result = await emailLogin(email, password, create);
      if (result.verified) done(result.session);
      else confirm(result);
    });
  }
  const Icon = show ? EyeOff : Eye;
  return (
    <PageView bar={<Bar title="" back={back} />}>
      <T size={30}>{create ? "Create your account" : "Welcome back"}</T>
      <Segment
        options={[{ text: "Create account" }, { text: "Sign in" }]}
        at={create ? 0 : 1}
        on={(i) => {
          setCreate(i === 0);
          setProblem(undefined);
        }}
      />
      <Field
        label="Email"
        value={email}
        onChangeText={(x) => {
          setEmail(x);
          if (problem) setProblem(undefined);
        }}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete={create ? "email" : "username"}
        textContentType="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => pass.current?.focus()}
        error={under(problem, "email")}
      />
      <View style={{ gap: 6 }}>
        <View>
          <Field
            ref={pass}
            label="Password"
            value={password}
            onChangeText={(x) => {
              setPassword(x);
              if (problem) setProblem(undefined);
            }}
            secureTextEntry={!show}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={create ? "new-password" : "current-password"}
            textContentType={create ? "newPassword" : "password"}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={show ? "Hide password" : "Show password"}
            onPress={() => setShow(!show)}
            style={{
              position: "absolute",
              right: 2,
              bottom: 1,
              width: 48,
              height: 48,
              alignItems: "center",
              justifyContent: "center",
              // Long passwords pass beneath it, not through it.
              backgroundColor: c.panel,
              borderRadius: 16,
            }}
          >
            <Icon size={20} color={c.muted} />
          </Pressable>
        </View>
        {under(problem, "password") ? (
          <View accessibilityLiveRegion="polite">
            <T size={13} tone="rose">
              {problem!.text}
            </T>
          </View>
        ) : (
          create && (
            <View
              accessible
              accessibilityLabel={`At least ${LEAST} characters${enough ? ", done" : ""}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              {enough && <Check size={14} color={c.mint} />}
              <T size={13} tone={enough ? "mint" : "muted"}>
                {`At least ${LEAST} characters`}
              </T>
            </View>
          )
        )}
      </View>
      <PageProblem problem={problem} />
      <Btn primary disabled={busy} on={submit}>
        {busy
          ? create
            ? "Creating account…"
            : "Signing in…"
          : create
            ? "Create account"
            : "Sign in"}
      </Btn>
      {!create && <Quiet on={forgot}>Forgot password?</Quiet>}
    </PageView>
  );
}

function Forgot({
  email,
  setEmail,
  back,
}: {
  email: string;
  setEmail: (x: string) => void;
  back: () => void;
}) {
  const [sent, setSent] = useState(false);
  const { busy, problem, setProblem, run } = useOnce();
  useBack(() => {
    back();
    return true;
  });
  function send() {
    if (!plausible(email))
      return setProblem({ at: "email", text: "Enter a valid email address." });
    void run(async () => {
      await resetPassword(email);
      setSent(true);
    });
  }
  return (
    <PageView bar={<Bar title="" back={back} />}>
      <T size={30}>Reset your password</T>
      {sent ? (
        <>
          <T>If that address has an account, we’ve sent a link.</T>
          <T tone="muted">
            Open it to choose a new password, then sign in here. Check your spam
            folder too.
          </T>
          <Btn primary on={back}>
            Back to sign in
          </Btn>
        </>
      ) : (
        <>
          <T tone="muted">We’ll email you a link to choose a new one.</T>
          <Field
            label="Email"
            value={email}
            onChangeText={(x) => {
              setEmail(x);
              if (problem) setProblem(undefined);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="username"
            textContentType="username"
            returnKeyType="send"
            onSubmitEditing={send}
            error={under(problem, "email")}
          />
          <PageProblem problem={problem} />
          <Btn primary disabled={busy} on={send}>
            {busy ? "Sending…" : "Send link"}
          </Btn>
        </>
      )}
    </PageView>
  );
}

function Confirm({
  pending: { session, email, sent },
  done,
  leave,
}: {
  pending: Pending;
  done: (s: Session) => void;
  leave: () => void;
}) {
  const c = useColors();
  const [until, setUntil] = useState(sent ? Date.now() + COOLDOWN * 1000 : 0),
    [now, tick] = useState(Date.now()),
    [note, setNote] = useState("");
  const { busy, problem, setProblem, run } = useOnce();
  const gone = useRef(false),
    asking = useRef<Promise<boolean>>(undefined);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  useBack(() => {
    leave();
    return true;
  });
  // One question at a time: a press joins a check that is already under way.
  function check() {
    return (asking.current ??= (async () => {
      const user = await lookup(session);
      if (!user.emailVerified) return false;
      await refreshConfirmed(session);
      if (!gone.current && !session.closed) done(session);
      return true;
    })().finally(() => {
      asking.current = undefined;
    }));
  }
  // Nobody pressed anything, so a failed check waits for the next one. Only an
  // ended session needs the member.
  const quietly = () =>
    void check().catch((e) => {
      if (e === expired && !gone.current) leave();
    });
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const start = () => {
      stop();
      timer = setInterval(quietly, CHECK);
    };
    if (AppState.currentState !== "background") start();
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return stop();
      quietly();
      start();
    });
    return () => {
      gone.current = true;
      stop();
      sub.remove();
    };
  }, []);
  // Counted from the clock, so time spent in the mail app counts too.
  useEffect(() => {
    if (!left) return;
    const timer = setTimeout(() => tick(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [left, now]);
  return (
    <PageView bar={<Bar title="" back={leave} />}>
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.accent + "26",
        }}
      >
        <MailCheck size={30} color={c.accent} />
      </View>
      <T size={30}>Confirm your email</T>
      <T bold>{email}</T>
      <T tone="muted">
        {sent
          ? "Open the link we sent, then come back. We’ll notice by ourselves."
          : "Open the link in our email, then come back. If you don’t have one, press Resend."}
      </T>
      <T size={14} tone="muted">
        Nothing there? Check your spam folder.
      </T>
      <PageProblem problem={problem} />
      {!!note && !problem && (
        <View accessibilityLiveRegion="polite">
          <T size={14} tone="mint">
            {note}
          </T>
        </View>
      )}
      <Btn
        primary
        disabled={busy}
        on={() => {
          setNote("");
          void run(async () => {
            const ok = await check().catch((e) => {
              if (e === expired) leave();
              throw e;
            });
            if (!ok && !gone.current)
              setProblem({
                at: "page",
                text: "Not confirmed yet. Open the link in the email first.",
              });
          });
        }}
      >
        {busy ? "One moment…" : "I’ve confirmed"}
      </Btn>
      <Btn
        disabled={busy || left > 0}
        on={() =>
          run(async () => {
            await resend(session);
            setNote("Sent. It can take a minute to arrive.");
            tick(Date.now());
            setUntil(Date.now() + COOLDOWN * 1000);
          })
        }
      >
        {left ? `Resend in ${left}s` : "Resend"}
      </Btn>
      <Quiet on={leave}>Use a different email</Quiet>
    </PageView>
  );
}
