import { fixedColors } from "./theme";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StatusBar,
  View,
} from "react-native";
import { Text } from "./text";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ArrowLeft, X } from "lucide-react-native";
import { browse, camera, systemCamera, type Draft } from "./media";
import { Camera } from "./Camera";
import { Cropper, Tool } from "./Cropper";
import { confirm, failure } from "./ui";
import { Prompts } from "./Prompt";

// A list of image files goes straight to cropping.
export type Start = "camera" | "library" | string[];
// Take or choose photos, then crop each one. Hands back files ready to upload.
export function PhotoStudio({
  start,
  room,
  done,
  close,
}: {
  start: Start;
  room: number;
  done: (photos: Draft[]) => void;
  close: () => void;
}) {
  const [lens] = useState(() => (start === "camera" ? camera() : null));
  const [files, open] = useState<string[]>(Array.isArray(start) ? start : []),
    [at, step] = useState(0);
  const made = useRef<Draft[]>([]);
  const opening = useRef(false);
  const shutter = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      if (shutter.current) clearTimeout(shutter.current);
    },
    [],
  );
  async function load(from: () => Promise<string[]>) {
    if (opening.current) return;
    opening.current = true;
    try {
      const found = await from();
      if (found.length) {
        made.current = [];
        step(0);
        open(found);
      } else if (!lens) close();
    } catch (e) {
      failure(e);
      if (!lens) close();
    } finally {
      opening.current = false;
    }
  }
  function next(photo?: Draft) {
    if (photo) made.current.push(photo);
    if (at + 1 < files.length) return step(at + 1);
    if (made.current.length) done(made.current);
    close();
  }
  function back() {
    const leave = () => {
      if (!files.length || !lens) return close();
      made.current = [];
      step(0);
      open([]);
    };
    if (made.current.length) confirm("Discard the photos you cropped?", leave);
    else leave();
  }
  const cropping = files.length > 0,
    many = files.length > 1;
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={back}
      // iOS can only present the system picker once this screen has appeared.
      onShow={() => {
        if (start === "library") void load(() => browse(room));
        else if (start === "camera" && !lens) void load(systemCamera);
      }}
    >
      <StatusBar barStyle="light-content" />
      {/* Android modals sit outside the app's own gesture root. */}
      <GestureHandlerRootView
        style={{ flex: 1, backgroundColor: fixedColors.hex0B0D12 }}
      >
        <SafeAreaProvider>
          <SafeAreaView style={{ flex: 1 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 14,
                paddingHorizontal: 16,
                paddingVertical: 10,
              }}
            >
              <Tool
                icon={cropping && lens ? ArrowLeft : X}
                label={cropping && lens ? "Back to camera" : "Close"}
                on={back}
              />
              <Text
                accessibilityRole="header"
                style={{
                  color: fixedColors.hexFFFFFF,
                  fontSize: 20,
                  fontWeight: "700",
                }}
              >
                {many
                  ? `Crop photo ${at + 1} of ${files.length}`
                  : cropping
                    ? "Crop photo"
                    : lens
                      ? "Take a photo"
                      : "Add photos"}
              </Text>
            </View>
            {cropping ? (
              <ScrollView
                contentContainerStyle={{
                  flexGrow: 1,
                  justifyContent: "center",
                  padding: 16,
                }}
              >
                <Cropper
                  key={at + files[at]}
                  uri={files[at]}
                  action={at + 1 < files.length ? "Next photo" : "Use photo"}
                  done={next}
                  skip={many ? () => next() : undefined}
                />
              </ScrollView>
            ) : (
              <View style={{ flex: 1, justifyContent: "center", padding: 16 }}>
                {lens ? (
                  <Camera
                    lens={lens}
                    taken={(uri) => {
                      // Keep the shutter's touch from landing on the crop
                      // screen's action button at the same screen position.
                      shutter.current = setTimeout(() => open([uri]), 350);
                    }}
                    browse={() => load(() => browse(room))}
                  />
                ) : (
                  <ActivityIndicator color={fixedColors.hexB9A1FF} />
                )}
              </View>
            )}
          </SafeAreaView>
          <Prompts />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}
