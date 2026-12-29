import React, { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Flag } from "lucide-react-native";
import {
  Bar,
  Btn,
  Dialog,
  Empty,
  Field,
  Group,
  Item,
  PageView,
  Row,
  T,
  actions,
  confirm,
  failure,
  useBack,
  useColors,
} from "./ui";
import type { Request } from "./auth";
import type { Profile } from "./model";

const reasons = [
  "Harassment or hate",
  "Spam or scam",
  "Fake profile",
  "Under 18",
  "Something else",
];
// Report and block, each saying what it does before it does it.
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
  const [step, go] = useState<"menu" | "report" | "block">("menu"),
    [reason, choose] = useState(""),
    [details, set] = useState("");
  if (step === "menu")
    return (
      <Dialog onClose={close}>
        <Group title={p.Name}>
          <Item
            Icon={Flag}
            title="Report"
            detail="Tell us what is wrong"
            on={() => go("report")}
          />
          <Item
            Icon={Ban}
            danger
            title="Block"
            detail="Stop all contact"
            on={() => go("block")}
          />
        </Group>
        <View style={actions}>
          <Btn small on={close}>
            Cancel
          </Btn>
        </View>
      </Dialog>
    );
  if (step === "block")
    return (
      <Dialog onClose={close}>
        <T size={20}>{`Block ${p.Name}?`}</T>
        <T tone="muted">
          You won’t see each other or be able to message, and your chat
          disappears for both of you. We don’t tell them. You can unblock them
          in Settings, but you’d have to connect again.
        </T>
        <View style={actions}>
          <Btn small on={close}>
            Cancel
          </Btn>
          <Btn small danger disabled={busy} label="Confirm block" on={block}>
            Block
          </Btn>
        </View>
      </Dialog>
    );
  return (
    <Dialog onClose={close}>
      <T size={20}>{`Report ${p.Name}`}</T>
      <T tone="muted">They won’t know you reported them.</T>
      <Row>
        {reasons.map((x) => (
          <Btn small key={x} primary={x === reason} on={() => choose(x)}>
            {x}
          </Btn>
        ))}
      </Row>
      <Field
        label="Details (optional)"
        value={details}
        onChangeText={set}
        maxLength={400}
        multiline
      />
      <View style={actions}>
        <Btn small on={close}>
          Cancel
        </Btn>
        <Btn
          small
          primary
          disabled={!reason || busy}
          on={() => report([reason, details.trim()].filter(Boolean).join(": "))}
        >
          Submit report
        </Btn>
      </View>
    </Dialog>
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
