import React, { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  BellOff,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Flag,
  MessageCircleOff,
  Undo2,
  type LucideIcon,
} from "lucide-react-native";
import Animated from "react-native-reanimated";
import {
  Bar,
  Btn,
  Empty,
  Field,
  PageView,
  T,
  confirm,
  failure,
  useBack,
  useColors,
} from "./ui";
import type { Request } from "./auth";
import type { Profile } from "./model";
import { Press, arrive } from "./motion";
import { Avatar } from "./People";
import { Sheet } from "./Sheet";

// The wording after the first line is what a reviewer reads, so each reason
// says what it covers. The first line is what is sent.
const reasons = [
  ["Harassment or hate", "Abuse, threats or targeting someone"],
  ["Spam or scam", "Ads, links or asking for money"],
  ["Fake profile", "Pretending to be someone else"],
  ["Under 18", "Looks or says they are younger than 18"],
  ["Something else", "Anything not listed here"],
] as const;
type Step = "menu" | "report" | "block";

// The person this is about, and what they can do about them.
function Header({
  title,
  note,
  back,
}: {
  title: string;
  note?: string;
  // Steps after the first can return to it.
  back?: () => void;
}) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {back && (
        <Press
          accessibilityRole="button"
          accessibilityLabel="Back to options"
          onPress={back}
          style={{
            width: 44,
            height: 44,
            marginLeft: -10,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ChevronLeft size={24} color={c.ink} />
        </Press>
      )}
      <View accessibilityRole="header" style={{ flex: 1, gap: 2 }}>
        <T size={20}>{title}</T>
        {!!note && (
          <T size={14} tone="muted">
            {note}
          </T>
        )}
      </View>
    </View>
  );
}
function Option({
  Icon,
  title,
  detail,
  danger,
  on,
}: {
  Icon: LucideIcon;
  title: string;
  detail: string;
  danger?: boolean;
  on: () => void;
}) {
  const c = useColors();
  const tint = danger ? c.rose : c.accent;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={detail}
      onPress={on}
      style={{
        minHeight: 72,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        padding: 14,
        borderRadius: 22,
        backgroundColor: c.panel,
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: tint + "26",
        }}
      >
        <Icon size={22} color={tint} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T bold tone={danger ? "rose" : "ink"}>
          {title}
        </T>
        <T size={13} tone="muted">
          {detail}
        </T>
      </View>
      <ChevronRight size={18} color={c.muted} />
    </Press>
  );
}
function Reason({
  title,
  detail,
  selected,
  on,
}: {
  title: string;
  detail: string;
  selected: boolean;
  on: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={title}
      accessibilityHint={detail}
      accessibilityState={{ selected }}
      onPress={on}
      style={({ pressed }) => ({
        minHeight: 60,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: selected ? c.accent + "1F" : c.panel,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          borderWidth: 2,
          borderColor: selected ? c.accent : c.muted,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {selected && (
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: c.accent,
            }}
          />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T bold={selected}>{title}</T>
        <T size={13} tone="muted">
          {detail}
        </T>
      </View>
    </Pressable>
  );
}
// One thing that happens when somebody is blocked.
function Fact({ Icon, children }: { Icon: LucideIcon; children: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 14 }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.soft,
        }}
      >
        <Icon size={18} color={c.ink} />
      </View>
      <View style={{ flex: 1, paddingTop: 6 }}>
        <T size={15}>{children}</T>
      </View>
    </View>
  );
}
// The full-width answer at the bottom of a step. Use accent for the main one,
// rose for one that cannot be undone.
function Big({
  children,
  on,
  label,
  tone = "soft",
  disabled,
  busy,
}: {
  children: string;
  on: () => void;
  // Read aloud when the words alone are too brief.
  label?: string;
  tone?: "soft" | "accent" | "rose";
  disabled?: boolean;
  busy?: boolean;
}) {
  const c = useColors();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled}
      dim={disabled ? 0.45 : 1}
      onPress={on}
      style={{
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        borderRadius: 26,
        backgroundColor: tone === "soft" ? c.soft : c[tone],
      }}
    >
      {busy && <ActivityIndicator color={c.on} />}
      <T bold tone={tone === "soft" ? "ink" : "on"}>
        {children}
      </T>
    </Press>
  );
}

// Report and block, each saying what it does before it does it. A sheet from
// the bottom with one step at a time, so a tap on the wrong thing is never one
// tap from done.
export function Safety({
  p,
  busy,
  close,
  report,
  block,
}: {
  p: Profile;
  busy: boolean;
  close: () => void;
  report: (reason: string) => void;
  block: () => void;
}) {
  const c = useColors();
  const [step, go] = useState<Step>("menu"),
    [reason, choose] = useState(""),
    [details, set] = useState("");
  const back = () => go("menu");
  return (
    <Sheet onClose={close} onBack={step === "menu" ? undefined : back}>
      <Animated.View key={step} entering={arrive.fade} style={{ gap: 16 }}>
        {step === "menu" && (
          <>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
            >
              <Avatar p={p} size={52} />
              <View accessibilityRole="header" style={{ flex: 1, gap: 2 }}>
                <T size={20}>{p.Name}</T>
                {!!p.Handle && (
                  <T size={14} tone="muted">
                    {"@" + p.Handle}
                  </T>
                )}
              </View>
            </View>
            <View style={{ gap: 10 }}>
              <Option
                Icon={Flag}
                title="Report"
                detail="Tell us what is wrong. They won’t know."
                on={() => go("report")}
              />
              <Option
                Icon={Ban}
                danger
                title="Block"
                detail="Stop all contact"
                on={() => go("block")}
              />
            </View>
            <Big on={close}>Cancel</Big>
          </>
        )}
        {step === "report" && (
          <>
            <Header
              title={`Report ${p.Name}`}
              note="They won’t know you reported them."
              back={back}
            />
            <T size={14} tone="muted" bold>
              What is the problem?
            </T>
            <View
              accessibilityRole="radiogroup"
              style={{
                borderRadius: 22,
                overflow: "hidden",
                gap: 1,
                backgroundColor: c.line,
              }}
            >
              {reasons.map(([title, detail]) => (
                <Reason
                  key={title}
                  title={title}
                  detail={detail}
                  selected={title === reason}
                  on={() => choose(title)}
                />
              ))}
            </View>
            <Field
              label="Details (optional)"
              hint={`${details.length}/400`}
              value={details}
              onChangeText={set}
              maxLength={400}
              multiline
            />
            <Big
              tone="accent"
              disabled={!reason || busy}
              busy={busy}
              on={() =>
                report([reason, details.trim()].filter(Boolean).join(": "))
              }
            >
              Submit report
            </Big>
          </>
        )}
        {step === "block" && (
          <>
            <Header
              title={`Block ${p.Name}?`}
              note="Here is what happens."
              back={back}
            />
            <View
              style={{
                gap: 16,
                padding: 16,
                borderRadius: 22,
                backgroundColor: c.panel,
              }}
            >
              <Fact Icon={EyeOff}>
                You won’t see each other anywhere in the app.
              </Fact>
              <Fact Icon={MessageCircleOff}>
                You can’t message, and your chat disappears for both of you.
              </Fact>
              <Fact Icon={BellOff}>We don’t tell them.</Fact>
              <Fact Icon={Undo2}>
                You can unblock them in Settings, but you’d have to connect
                again.
              </Fact>
            </View>
            <Big
              tone="rose"
              label="Confirm block"
              disabled={busy}
              busy={busy}
              on={block}
            >
              Block
            </Big>
            <Big on={close}>Cancel</Big>
          </>
        )}
      </Animated.View>
    </Sheet>
  );
}
// Everyone this member has blocked, each with a way back.
export function Blocked({
  request,
  back,
}: {
  request: Request;
  back: () => void;
}) {
  const c = useColors(),
    cache = useQueryClient();
  const [busy, wait] = useState(false);
  const list = useQuery({
    queryKey: ["blocked"],
    queryFn: () => request<Profile[]>("/blocked"),
  });
  useBack(() => {
    back();
    return true;
  });
  async function unblock(p: Profile) {
    if (busy) return;
    wait(true);
    try {
      await request("/action", "POST", { Peer: p.ID, Kind: "unblock" });
      await cache.invalidateQueries({
        predicate: (q) => q.queryKey[0] !== "me",
      });
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  return (
    <PageView
      bar={<Bar title="Blocked people" back={back} />}
      refresh={() => list.refetch()}
    >
      {list.data?.map((p) => (
        <View
          key={p.ID}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            padding: 16,
            borderRadius: 20,
            backgroundColor: c.panel,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <T bold>{p.Name}</T>
            <T size={14} tone="muted">
              {"@" + p.Handle}
            </T>
          </View>
          <Btn
            small
            disabled={busy}
            label={"Unblock " + p.Name}
            on={() =>
              confirm(
                `Unblock ${p.Name}?`,
                () => void unblock(p),
                "You can find each other again. To message, one of you has to ask to connect.",
                "Unblock",
              )
            }
          >
            Unblock
          </Btn>
        </View>
      ))}
      {list.isLoading ? (
        <ActivityIndicator color={c.accent} />
      ) : list.isError && !list.data ? (
        <Btn on={() => void list.refetch()}>Retry loading</Btn>
      ) : (
        !list.data?.length && (
          <Empty
            Icon={Ban}
            title="No one is blocked"
            detail="Block someone from the menu on their profile."
          />
        )
      )}
    </PageView>
  );
}
