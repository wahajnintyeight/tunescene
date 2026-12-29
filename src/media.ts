import { Linking, Platform } from "react-native";
import { ask } from "./ask";
import { requireOptionalNativeModule } from "expo";
import type { Rect, Size } from "./crop";
import * as FileSystem from "expo-file-system/legacy";
import type { LocalFile } from "./attach";
// Metro reports a failed lazy require as fatal, so look for the native half
// first. Development clients built before these modules were added still open.
function native(name: string) {
  if (!requireOptionalNativeModule(name))
    throw Error("Update the app to add photos.");
}
const picker = () => {
  native("ExponentImagePicker");
  return require("expo-image-picker") as typeof import("expo-image-picker");
};
const manipulator = () => {
  native("ExpoImageManipulator");
  return require("expo-image-manipulator") as typeof import("expo-image-manipulator");
};
// Null on older clients, which fall back to the system camera.
export const camera = () =>
  requireOptionalNativeModule("ExpoCamera")
    ? (require("expo-camera") as typeof import("expo-camera"))
    : null;

export type Draft = {
  uri: string;
  // Missing after a draft is restored; encoded again from uri when needed.
  JPEG?: string;
  // Photo IDs on the server just before the last upload attempt.
  known?: string[];
};
export type Source = Size & { uri: string };
const side = 1440;
// Well under the gateway's 1 MiB limit to keep mobile uploads quick.
const target = 700_000;
const limit = 1_048_576;
const bytes = (base64: string) =>
  (base64.length * 3) / 4 - (base64.match(/=+$/)?.[0].length ?? 0);

// An upright copy whose pixels match what is shown, so crop coordinates agree
// with it whatever orientation tag the original carried.
export async function upright(
  uri: string,
  turns = 0,
  flipped = false,
): Promise<Source> {
  const { ImageManipulator, SaveFormat } = manipulator();
  const work = ImageManipulator.manipulate(uri, {
    maxWidth: 2400,
    maxHeight: 2400,
  });
  if (turns) work.rotate(turns * 90);
  if (flipped) work.flip("horizontal");
  const image = await work.renderAsync();
  const saved = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.94,
  });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}
// Re-encoding also strips location and other camera metadata.
export async function encode(uri: string, crop?: Rect): Promise<Draft> {
  const { ImageManipulator, SaveFormat } = manipulator();
  let image = crop
    ? await ImageManipulator.manipulate(uri).crop(crop).renderAsync()
    : await ImageManipulator.manipulate(uri, {
        maxWidth: side,
        maxHeight: side,
      }).renderAsync();
  if (Math.max(image.width, image.height) > side)
    image = await ImageManipulator.manipulate(image)
      .resize(image.width >= image.height ? { width: side } : { height: side })
      .renderAsync();
  let smallest: Draft | undefined;
  for (const compress of [0.78, 0.6, 0.42]) {
    const saved = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress,
      base64: true,
    });
    if (!saved.base64) continue;
    const JPEG = saved.base64.replace(/\s/g, "");
    if (bytes(JPEG) <= limit) smallest = { uri: saved.uri, JPEG };
    if (bytes(JPEG) <= target) break;
  }
  if (!smallest) throw Error("That photo is too detailed to upload.");
  return smallest;
}
export async function browse(room: number): Promise<string[]> {
  const result = await picker().launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 1,
    allowsMultipleSelection: room > 1,
    selectionLimit: room,
    orderedSelection: true,
  });
  return result.canceled
    ? []
    : result.assets.slice(0, room).map((asset) => asset.uri);
}
export async function systemCamera(): Promise<string[]> {
  const images = picker();
  const access = await images.requestCameraPermissionsAsync();
  if (!access.granted) {
    ask(
      "Camera access is off",
      "Allow camera access to take photos for your profile or messages.",
      access.canAskAgain
        ? undefined
        : [
            { text: "Not now", style: "cancel" },
            {
              text: "Open settings",
              onPress: () => void Linking.openSettings(),
            },
          ],
    );
    return [];
  }
  const result = await images.launchCameraAsync({
    mediaTypes: ["images"],
    quality: 1,
  });
  return result.canceled ? [] : result.assets.map((asset) => asset.uri);
}
// Android can close the app while another one is choosing a photo. Collect the
// choice on return.
export async function recover(room: number): Promise<string[]> {
  if (Platform.OS !== "android" || room < 1) return [];
  try {
    const result = await picker().getPendingResultAsync();
    return result && "assets" in result && result.assets
      ? result.assets.slice(0, room).map((asset) => asset.uri)
      : [];
  } catch {
    return [];
  }
}

// Cache a document before handing it to the background upload queue.
export async function pickPDF(): Promise<LocalFile | undefined> {
  native("ExpoDocumentPicker");
  const documents =
    require("expo-document-picker") as typeof import("expo-document-picker");
  const result = await documents.getDocumentAsync({
    type: "application/pdf",
    copyToCacheDirectory: true,
  });
  if (result.canceled) return;
  const asset = result.assets[0];
  const info = await FileSystem.getInfoAsync(asset.uri);
  if (!info.exists || info.size == null)
    throw Error("Could not read the selected file.");
  return {
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType ?? "application/pdf",
    size: info.size,
  };
}
