import { fixedColors } from "./theme";
import React, { useEffect, useRef, useState } from "react";
import {
  AppState,
  Linking,
  Pressable,
  View,
  useWindowDimensions,
} from "react-native";
import { Text } from "./text";
import type { CameraView as CameraHandle } from "expo-camera";
import { Images, SwitchCamera, Zap, ZapOff } from "lucide-react-native";
import { Action, Tool } from "./Cropper";
import { failure } from "./ui";

const flashes = ["off", "auto", "on"] as const;
// Pass the loaded expo-camera module; see camera() in media.ts.
export function Camera({
  lens,
  taken,
  browse,
}: {
  lens: typeof import("expo-camera");
  taken: (uri: string) => void;
  browse: () => void;
}) {
  const { CameraView, useCameraPermissions } = lens;
  const [access, ask, check] = useCameraPermissions();
  const window = useWindowDimensions();
  const view = useRef<CameraHandle>(null);
  const [front, face] = useState(true),
    [flash, light] = useState<(typeof flashes)[number]>("off"),
    [ready, start] = useState(false),
    [busy, wait] = useState(false),
    [broken, fail] = useState(false);
  const undecided = !!access && !access.granted && access.canAskAgain;
  useEffect(() => {
    if (undecided) void ask().catch(() => {});
  }, [undecided]);
  // Pick up a change made in system settings.
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void check().catch(() => {});
    });
    return () => listener.remove();
  }, []);
  async function shoot() {
    if (!view.current || !ready || busy) return;
    wait(true);
    try {
      const photo = await view.current.takePictureAsync({ quality: 0.95 });
      if (!photo?.uri) throw Error("The photo wasn’t saved. Try again.");
      taken(photo.uri);
    } catch (e) {
      failure(e);
      wait(false);
    }
  }
  // Matches the 4:3 capture, so the preview shows the whole photo.
  const width = Math.max(
    160,
    Math.min(window.width - 32, (window.height - 280) * 0.75),
  );
  const frame = {
    width,
    height: (width * 4) / 3,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: fixedColors.hex191C27,
  } as const;
  if (!access?.granted || broken)
    return (
      <View style={{ alignItems: "center", gap: 18 }}>
        <View
          style={{ ...frame, justifyContent: "center", padding: 24, gap: 16 }}
        >
          {(broken || access) && (
            <Text
              style={{
                color: fixedColors.hexFFFFFF,
                fontSize: 18,
                textAlign: "center",
              }}
            >
              {broken
                ? "The camera isn’t available right now."
                : "Allow camera access to take a profile photo."}
            </Text>
          )}
          {!broken && access && (
            <Action
              on={() => {
                const open: Promise<unknown> = access.canAskAgain
                  ? ask()
                  : Linking.openSettings();
                open.catch(failure);
              }}
            >
              {access.canAskAgain ? "Allow camera" : "Open settings"}
            </Action>
          )}
        </View>
        <Action quiet on={browse}>
          Choose from library
        </Action>
      </View>
    );
  return (
    <View style={{ alignItems: "center", gap: 24 }}>
      <View style={frame}>
        <CameraView
          ref={view}
          style={{ flex: 1 }}
          facing={front ? "front" : "back"}
          // Save selfies the way the preview showed them.
          mirror={front}
          flash={front ? "off" : flash}
          ratio="4:3"
          mode="picture"
          onCameraReady={() => start(true)}
          onMountError={() => fail(true)}
        />
        {!front && (
          <View style={{ position: "absolute", top: 12, right: 12, gap: 4 }}>
            <Tool
              icon={flash === "off" ? ZapOff : Zap}
              label={"Flash " + flash}
              on={() =>
                light(flashes[(flashes.indexOf(flash) + 1) % flashes.length])
              }
            />
            {flash === "auto" && (
              <Text
                style={{
                  color: fixedColors.hexFFFFFF,
                  fontSize: 13,
                  textAlign: "center",
                }}
              >
                Auto
              </Text>
            )}
          </View>
        )}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 40 }}>
        <Tool
          icon={Images}
          label="Choose from library"
          disabled={busy}
          on={browse}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Shutter"
          accessibilityState={{ busy }}
          disabled={!ready || busy}
          onPress={shoot}
          style={({ pressed }) => ({
            width: 80,
            height: 80,
            borderRadius: 40,
            borderWidth: 5,
            borderColor: fixedColors.hexB9A1FF,
            backgroundColor: fixedColors.hexFFFFFF,
            opacity: !ready || busy ? 0.45 : 1,
            transform: [{ scale: pressed ? 0.93 : 1 }],
          })}
        />
        <Tool
          icon={SwitchCamera}
          label={front ? "Use back camera" : "Use front camera"}
          disabled={busy}
          on={() => face(!front)}
        />
      </View>
    </View>
  );
}
