import * as FileSystem from "expo-file-system/legacy";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { base, expired, HTTPError, type Session } from "./auth";
import type { Attachment } from "./model";

export type LocalFile = {
  uri: string;
  name: string;
  type: string;
  size: number;
  width?: number;
  height?: number;
};

export function checkFile(file: LocalFile): string | undefined {
  if (!["image/jpeg", "image/png", "application/pdf"].includes(file.type))
    return "Choose a JPEG, PNG or PDF file.";
  if (file.size > 10 * 1024 * 1024) return "Choose a file smaller than 10 MiB.";
  if (
    file.type.startsWith("image/") &&
    file.width &&
    file.height &&
    file.width * file.height > 24_000_000
  )
    return "Choose an image no larger than 24 megapixels.";
}

export async function prepareImage(file: LocalFile): Promise<LocalFile> {
  const image = await ImageManipulator.manipulate(file.uri, {
    maxWidth: 2048,
    maxHeight: 2048,
  }).renderAsync();
  const saved = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.85,
  });
  const info = await FileSystem.getInfoAsync(saved.uri);
  if (!info.exists || info.size == null)
    throw Error("Could not read the prepared image.");
  return {
    uri: saved.uri,
    name: file.name.replace(/\.[^.]*$/, "") + ".jpg",
    type: "image/jpeg",
    size: info.size,
    width: saved.width,
    height: saved.height,
  };
}

export async function upload(
  session: Session,
  peer: string,
  nonce: string,
  file: LocalFile,
  onExpired?: () => void,
): Promise<Attachment> {
  try {
    const token = await session.get();
    const name =
      Array.from(file.name.replace(/[\/\\\x00-\x1f\x7f-\x9f]/g, ""))
        .slice(0, 120)
        .join("") || "attachment";
    const result = await FileSystem.uploadAsync(
      base + "/attachments",
      file.uri,
      {
        httpMethod: "POST",
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: {
          Authorization: "Bearer " + token,
          "X-Chat-Peer": peer,
          "X-Upload-Nonce": nonce,
          "X-File-Name": encodeURIComponent(name),
          "Content-Type": file.type,
        },
      },
    );
    if (result.status === 401) throw expired;
    if (result.status < 200 || result.status >= 300)
      throw new HTTPError(
        result.status,
        "Could not upload the attachment. Please try again.",
      );
    return JSON.parse(result.body) as Attachment;
  } catch (error) {
    if (error === expired && !session.closed) onExpired?.();
    throw error;
  }
}
