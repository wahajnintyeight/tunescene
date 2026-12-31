import React, { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Check, MessageCircle, Search, UserPlus } from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import type { Request } from "./auth";
import { findByUsername } from "./lists";
import { PersonRow } from "./People";
import type { Profile } from "./model";
import { Btn, Field, T } from "./ui";

// Finds one person, by their whole username. Nothing is suggested while typing.
export function FindByUsername({
  request,
  me,
  busy,
  open,
  connect,
  talk,
}: {
  request: Request;
  me: Profile;
  busy: boolean;
  open: (p: Profile) => void;
  connect: (p: Profile) => void;
  talk: (p: Profile) => void;
}) {
  const [text, type] = useState(""),
    [handle, look] = useState(""),
    [problem, explain] = useState("");
  const found = useQuery({
    ...findByUsername(request, handle),
    enabled: !!handle,
  });
  const p = found.data?.[0];
  function find() {
    const wanted = text.trim().replace(/^@/, "").toLowerCase();
    const wrong = !/^[a-z0-9_]{3,24}$/.test(wanted)
      ? "Enter their full username."
      : wanted === me.Handle
        ? "That’s your own username."
        : "";
    explain(wrong);
    look(wrong ? "" : wanted);
    if (!wrong && wanted === handle) void found.refetch();
  }
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field
            bare
            label="Add by username"
            placeholder="Add by exact username"
            value={text}
            onChangeText={(x) => {
              type(x);
              explain("");
              look("");
            }}
            onSubmitEditing={find}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={25}
          />
        </View>
        <Btn Icon={Search} disabled={!text.trim()} on={find}>
          Find
        </Btn>
      </View>
      {problem ? (
        <T size={14} tone="rose">
          {problem}
        </T>
      ) : !handle ? null : found.isLoading ? (
        <ActivityIndicator />
      ) : found.isError ? (
        <Btn small on={() => void found.refetch()}>
          Retry
        </Btn>
      ) : !p ? (
        <T size={14} tone="muted">
          {`No one has the username @${handle}.`}
        </T>
      ) : (
        <PersonRow
          p={p}
          at="search"
          quick={
            p.Relation === "friends"
              ? { text: "Message", Icon: MessageCircle, on: () => talk(p) }
              : p.Relation === "sent"
                ? undefined
                : {
                    text: p.Relation === "incoming" ? "Accept" : "Connect",
                    Icon: p.Relation === "incoming" ? Check : UserPlus,
                    disabled: busy,
                    on: () => connect(p),
                  }
          }
          on={() => open(p)}
        />
      )}
    </View>
  );
}
