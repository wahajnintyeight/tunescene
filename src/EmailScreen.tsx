import React, { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Check, Eye, EyeOff } from "lucide-react-native";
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
import { EmailError, emailLogin, openSession } from "./email";
import type { Session } from "./auth";
import * as Secure from "expo-secure-store";
import { adult, blank } from "./model";
import { DateField, DatePicker } from "./DatePicker";

type Problem = {
  at: "email" | "password" | "confirm" | "username" | "dob" | "page";
  text: string;
};
const LEAST = 8;
const plausible = (email: string) => /^\S+@\S+\.\S+$/.test(email.trim());

// Which field a refusal belongs under.
function place(e: unknown): Problem {
  const why = e instanceof EmailError ? e.why : "other";
  return {
    at:
      why === "taken" || why === "address"
        ? "email"
        : why === "wrong" || why === "weak"
          ? "password"
          : "page",
    text: (e as Error).message,
  };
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

export function EmailScreen({
  back,
  done,
}: {
  back: () => void;
  done: (s: Session) => void;
}) {
  const c = useColors();
  const [create, setCreate] = useState(true),
    [email, setEmail] = useState("");
  const [password, setPassword] = useState(""),
    [show, setShow] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [username, setUsername] = useState("");
  const [dob, setDob] = useState("");
  const [picking, setPicking] = useState(false);
  const { busy, problem, setProblem, run } = useOnce();
  const pass = useRef<React.ComponentRef<typeof TextInput>>(null);
  const enough = password.length >= LEAST;
  useEffect(() => void openSession().catch(() => {}), []);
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
    if (create && password !== confirmPassword)
      return setProblem({ at: "confirm", text: "Passwords do not match." });
    if (create && !/^\w{3,24}$/.test(username.trim()))
      return setProblem({
        at: "username",
        text: "Use 3–24 letters, numbers or underscores.",
      });
    if (create && !adult(dob))
      return setProblem({
        at: "dob",
        text: "Enter a valid birth date. You must be 18 or older.",
      });
    void run(async () => {
      const session = await emailLogin(email, password, create);
      if (create) {
        const key = "onboarding." + session.uid;
        const existing = await Secure.getItemAsync(key);
        if (!existing)
          await Secure.setItemAsync(
            key,
            JSON.stringify({
              p: { ...blank, Handle: username.trim(), DOB: dob },
              values: {},
              step: 0,
              photos: [],
            }),
          );
      }
      done(session);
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
            returnKeyType={create ? "next" : "go"}
            onSubmitEditing={create ? undefined : submit}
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
      {create && (
        <>
          <Field
            label="Confirm password"
            value={confirmPassword}
            onChangeText={(x) => {
              setConfirmPassword(x);
              setProblem(undefined);
            }}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            error={under(problem, "confirm")}
          />
          <Field
            label="Username"
            value={username}
            onChangeText={(x) => {
              setUsername(x);
              setProblem(undefined);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            error={under(problem, "username")}
          />
          <DateField
            label="Birth date"
            value={dob}
            error={under(problem, "dob")}
            on={() => setPicking(true)}
          />
          <T size={13} tone="muted">
            You must be 18 or older. Your birth date is private and cannot be
            changed after your profile is saved.
          </T>
        </>
      )}
      {picking && (
        <DatePicker
          title="Your birth date"
          value={dob}
          pick={(date) => {
            setDob(date);
            setProblem(undefined);
            setPicking(false);
          }}
          close={() => setPicking(false)}
        />
      )}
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
    </PageView>
  );
}
