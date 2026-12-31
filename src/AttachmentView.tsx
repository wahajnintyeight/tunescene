import { fixedColors } from "./theme";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  View,
} from "react-native";
import { FileText, X } from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import type { Request } from "./auth";
import type { Event } from "./model";
import type { LocalFile } from "./attach";
import { Text } from "./text";
import { T, failure, useColors } from "./ui";

const key = (seq: number) => ["attachment", seq];
const fetchLink = (request: Request, seq: number) =>
  request<{ URL: string }>("/attachments/" + seq).then((result) => result.URL);
// Links work for 15 minutes. "static" also ignores the refresh that every live
// update triggers.
const useLink = (request: Request, seq: number, enabled = true) =>
  useQuery({
    queryKey: key(seq),
    enabled,
    queryFn: () => fetchLink(request, seq),
    staleTime: ({ state }) =>
      Date.now() - state.dataUpdatedAt < 600_000 ? "static" : 0,
    gcTime: 120_000,
  });

export async function openAttachment(
  request: Request,
  e: Event,
  show: (e: Event) => void,
) {
  if (e.Attachment?.Type.startsWith("image/")) return show(e);
  try {
    const url = await fetchLink(request, e.Seq);
    await Linking.openURL(url);
  } catch (error) {
    failure(error);
  }
}

export function AttachmentView({
  event,
  request,
  name,
  ink,
  quiet,
  open,
  hold,
}: {
  event: Event;
  request: Request;
  name: string;
  // The colours of the bubble it sits in.
  ink: string;
  quiet: string;
  open: () => void;
  hold: () => void;
}) {
  const c = useColors();
  const image = event.Attachment!.Type.startsWith("image/");
  const [failed, setFailed] = useState(false);
  const [retried, setRetried] = useState(false);
  const q = useLink(request, event.Seq, image);
  useEffect(() => {
    setFailed(false);
    setRetried(false);
  }, [event.Seq]);
  function retry() {
    setFailed(false);
    setRetried(false);
    void q.refetch();
  }
  function imageError() {
    if (!retried) {
      setRetried(true);
      void q.refetch().then((r) => {
        if (r.isError) setFailed(true);
      });
    } else setFailed(true);
  }
  const size = event.Attachment!.Size;
  const readable =
    size >= 1_000_000
      ? (size / 1_000_000).toFixed(1) + " MB"
      : size >= 1000
        ? (size / 1000).toFixed(1) + " KB"
        : size + " B";
  return image ? (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={
        failed || q.isError ? "Retry photo from " + name : "Photo from " + name
      }
      onPress={failed || q.isError ? retry : open}
      onLongPress={hold}
      style={{
        width: 220,
        height: 180,
        borderRadius: 14,
        overflow: "hidden",
        backgroundColor: c.soft,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      {q.data && !failed ? (
        <Image
          source={{ uri: q.data }}
          onError={imageError}
          resizeMode="cover"
          fadeDuration={0}
          style={{ width: "100%", height: "100%" }}
        />
      ) : (
        <T>
          {failed || q.isError
            ? "Photo unavailable · Tap to retry"
            : "Loading photo…"}
        </T>
      )}
    </Pressable>
  ) : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={event.Attachment!.Name + ", " + readable}
      onPress={open}
      onLongPress={hold}
      style={{
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
      }}
    >
      <FileText color={ink} size={24} />
      <View style={{ flexShrink: 1 }}>
        <Text style={{ fontSize: 16, color: ink }}>
          {event.Attachment!.Name}
        </Text>
        <Text style={{ fontSize: 13, color: quiet }}>{readable}</Text>
      </View>
    </Pressable>
  );
}

export function AttachmentViewer({
  event,
  request,
  close,
}: {
  event: Event;
  request: Request;
  close: () => void;
}) {
  const q = useLink(request, event.Seq);
  const [failed, setFailed] = useState(false);
  const broken = failed || q.isError;
  return (
    <Modal visible animationType="fade" onRequestClose={close}>
      <View
        accessibilityViewIsModal
        style={{ flex: 1, backgroundColor: fixedColors.hex000 }}
      >
        {broken ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void q.refetch().then((r) => setFailed(r.isError));
            }}
            style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ color: fixedColors.hexfff, fontSize: 16 }}>
              Photo unavailable · Tap to retry
            </Text>
          </Pressable>
        ) : q.data ? (
          <Image
            accessibilityLabel="Full photo"
            source={{ uri: q.data }}
            onError={() => setFailed(true)}
            resizeMode="contain"
            fadeDuration={0}
            style={{ flex: 1 }}
          />
        ) : (
          <ActivityIndicator style={{ flex: 1 }} color={fixedColors.hexfff} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close photo"
          onPress={close}
          style={{
            position: "absolute",
            top: 40,
            left: 12,
            width: 48,
            height: 48,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: fixedColors.hex222,
            borderRadius: 24,
          }}
        >
          <X color={fixedColors.hexfff} size={22} />
        </Pressable>
      </View>
    </Modal>
  );
}

export function LocalAttachment({
  file,
  compact = false,
  ink,
}: {
  file: LocalFile;
  compact?: boolean;
  // Set inside a filled bubble, where the page colours would not show.
  ink?: string;
}) {
  const c = useColors();
  const readable =
    file.size >= 1_000_000
      ? (file.size / 1_000_000).toFixed(1) + " MB"
      : file.size >= 1000
        ? (file.size / 1000).toFixed(1) + " KB"
        : file.size + " B";
  return file.type.startsWith("image/") ? (
    <Image
      accessibilityLabel="Selected photo"
      source={{ uri: file.uri }}
      resizeMode="cover"
      fadeDuration={0}
      style={{
        width: compact ? 64 : 220,
        height: compact ? 64 : 180,
        borderRadius: 14,
      }}
    />
  ) : (
    <View
      style={{
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        flexShrink: 1,
      }}
    >
      <FileText color={ink ?? c.accent} size={24} />
      <View style={{ flexShrink: 1 }}>
        <Text style={{ fontSize: 16, color: ink ?? c.ink }}>{file.name}</Text>
        <Text style={{ fontSize: 13, color: ink ?? c.muted }}>{readable}</Text>
      </View>
    </View>
  );
}
