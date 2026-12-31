import { fixedColors } from "./theme";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Crop,
  Images,
  Star,
  Trash2,
} from "lucide-react-native";
import { Text } from "./text";
import { useQueryClient } from "@tanstack/react-query";
import { captionLimit, photoLimit, shift, type Profile } from "./model";
import { encode, recover, type Draft } from "./media";
import { PhotoStudio, type Start } from "./PhotoStudio";
import { Photo, useRequest, type Picture } from "./images";
import {
  Bar,
  Btn,
  Field,
  PageView,
  Row,
  T,
  confirm,
  failure,
  useBack,
  useColors,
} from "./ui";

type Tile = Picture & { key: string; uploading?: boolean };
// Gives a saved photo something specific for friends to ask about.
function StoryEditor({
  saved,
  busy,
  save,
}: {
  saved: string;
  busy: boolean;
  save: (text: string) => void;
}) {
  const [text, edit] = useState(saved);
  return (
    <View style={{ gap: 8 }}>
      <Field
        label="Photo story"
        placeholder="Where was this? What's the story?"
        value={text}
        onChangeText={edit}
        maxLength={captionLimit}
        multiline
      />
      <Row>
        <T size={13} tone="muted">
          {text.length}/{captionLimit}
        </T>
        <Btn
          small
          primary
          label="Save story"
          disabled={busy || text.trim() === saved}
          on={() => save(text)}
        >
          Save
        </Btn>
      </Row>
    </View>
  );
}
function PhotoGrid({
  tiles,
  busy,
  add,
  move,
  remove,
  crop,
  stories,
  story,
}: {
  tiles: Tile[];
  busy: boolean;
  add: (camera: boolean) => void;
  move: (key: string, step: number | "first") => void;
  remove: (key: string) => void;
  crop?: (key: string) => void;
  stories?: Record<string, string>;
  story?: (key: string, text: string) => void;
}) {
  const c = useColors();
  // Explicit dimensions keep wrapped rows stable on Android Fabric.
  const [width, measure] = useState(0);
  const tileSize = Math.max(1, Math.floor((width - 16) / 3));
  const [key, select] = useState("");
  const index = tiles.findIndex((t) => t.key === key),
    chosen = tiles[index];
  // Photos still uploading always sit after the saved ones.
  const last = tiles.filter((t) => !t.uploading).length - 1;
  const full = tiles.length >= photoLimit;
  return (
    <View style={{ gap: 12 }}>
      <View
        onLayout={(event) => measure(event.nativeEvent.layout.width)}
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
      >
        {tiles.map((t, i) => (
          <Pressable
            key={t.key}
            accessibilityRole="button"
            accessibilityLabel={
              `Photo ${i + 1}` +
              (t.uploading ? ", not uploaded" : i ? "" : ", main photo")
            }
            accessibilityState={{ selected: t.key === key }}
            onPress={() => select(t.key === key ? "" : t.key)}
            style={{
              width: tileSize,
              height: Math.round((tileSize * 4) / 3),
              borderRadius: 16,
              overflow: "hidden",
              backgroundColor: c.panel,
              borderWidth: 3,
              borderColor: t.key === key ? c.accent : c.panel,
            }}
          >
            <Photo id={t.id} uri={t.uri} />
            {(t.uploading || i === 0) && (
              <View
                style={{
                  position: "absolute",
                  left: 6,
                  bottom: 6,
                  borderRadius: 8,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  backgroundColor: fixedColors.hex0B0D12CC,
                }}
              >
                <Text style={{ color: fixedColors.hexFFFFFF, fontSize: 12 }}>
                  {t.uploading ? (busy ? "Uploading" : "Waiting") : "Main"}
                </Text>
              </View>
            )}
          </Pressable>
        ))}
        {Array.from({ length: photoLimit - tiles.length }, (_, i) => (
          <Pressable
            key={"empty" + i}
            accessibilityRole="button"
            accessibilityLabel={"Add photo " + (tiles.length + i + 1)}
            disabled={busy}
            onPress={() => add(false)}
            style={{
              width: tileSize,
              height: Math.round((tileSize * 4) / 3),
              borderRadius: 16,
              borderWidth: 1.5,
              borderStyle: "dashed",
              borderColor: c.line,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <T size={28} tone="muted">
              +
            </T>
          </Pressable>
        ))}
      </View>
      {chosen && (
        <Row>
          {!chosen.uploading && index > 0 && (
            <>
              <Btn Icon={Star} disabled={busy} on={() => move(key, "first")}>
                Make main
              </Btn>
              <Btn Icon={ArrowLeft} disabled={busy} on={() => move(key, -1)}>
                Move earlier
              </Btn>
            </>
          )}
          {!chosen.uploading && index < last && (
            <Btn Icon={ArrowRight} disabled={busy} on={() => move(key, 1)}>
              Move later
            </Btn>
          )}
          {crop && (
            <Btn Icon={Crop} disabled={busy} on={() => crop(key)}>
              Crop
            </Btn>
          )}
          <Btn danger Icon={Trash2} disabled={busy} on={() => remove(key)}>
            Remove photo
          </Btn>
        </Row>
      )}
      {chosen && !chosen.uploading && story && (
        <StoryEditor
          key={chosen.key + (stories?.[chosen.key] ?? "")}
          saved={stories?.[chosen.key] ?? ""}
          busy={busy}
          save={(text) => story(chosen.key, text)}
        />
      )}
      <Row>
        <Btn Icon={Images} disabled={busy || full} on={() => add(false)}>
          Choose photos
        </Btn>
        <Btn Icon={Camera} disabled={busy || full} on={() => add(true)}>
          Take photo
        </Btn>
        {busy && <ActivityIndicator color={c.accent} />}
      </Row>
    </View>
  );
}
function usePicker(
  room: number,
  add: (found: Draft[], replaced?: string) => void,
  before?: () => Promise<void>,
  resume = true,
) {
  const [session, open] = useState<{ start: Start; replaces?: string }>();
  useEffect(() => {
    if (!resume) return;
    void recover(room).then((found) => {
      if (found.length) open({ start: found });
    });
  }, []);
  async function begin(start: Start, replaces?: string) {
    if (session || (room < 1 && !replaces)) return;
    try {
      await before?.();
      open({ start, replaces });
    } catch (e) {
      failure(e);
    }
  }
  return {
    picking: !!session,
    open: (camera: boolean) => void begin(camera ? "camera" : "library"),
    crop: (uri: string) => void begin([uri], uri),
    studio: session && (
      <PhotoStudio
        start={session.start}
        room={room}
        done={(found) => add(found, session.replaces)}
        close={() => open(undefined)}
      />
    ),
  };
}
function place<R>(list: R[], index: number, step: number | "first") {
  return shift(list, index, step === "first" ? 0 : index + step);
}

// Before a profile exists, photos stay on the device.
export function DraftPhotos({
  drafts,
  set,
  before,
  google,
}: {
  drafts: Draft[];
  set: React.Dispatch<React.SetStateAction<Draft[]>>;
  before: () => Promise<void>;
  // The member's Google photo. Only added when they ask for it.
  google?: string;
}) {
  const [adding, wait] = useState(false),
    [added, mark] = useState(false);
  async function addGoogle() {
    wait(true);
    try {
      const photo = await encode(google!);
      set((old) => [...old, photo].slice(0, photoLimit));
      mark(true);
    } catch {
      failure(Error("Your Google photo couldn’t be loaded. Try again."));
    } finally {
      wait(false);
    }
  }
  const { picking, open, crop, studio } = usePicker(
    photoLimit - drafts.length,
    (found, replaced) =>
      set((old) =>
        replaced
          ? old.map((d) => (d.uri === replaced ? found[0] : d))
          : [...old, ...found].slice(0, photoLimit),
      ),
    before,
  );
  return (
    <View style={{ gap: 10 }}>
      <T bold>Your photos</T>
      <T tone="muted" size={14}>
        Add up to {photoLimit}. Your main photo appears on matches. Tap one to
        crop, reorder or remove it.
      </T>
      <PhotoGrid
        tiles={drafts.map((d) => ({ key: d.uri, uri: d.uri }))}
        busy={picking || adding}
        add={open}
        move={(key, step) =>
          set((old) =>
            place(
              old,
              old.findIndex((d) => d.uri === key),
              step,
            ),
          )
        }
        remove={(key) => set((old) => old.filter((d) => d.uri !== key))}
        crop={crop}
      />
      {!!google && drafts.length < photoLimit && (!added || !drafts.length) && (
        <Btn disabled={picking || adding} on={addGoogle}>
          {adding ? "Adding…" : "Use my Google photo"}
        </Btn>
      )}
      {studio}
    </View>
  );
}

function Progress({ total, done }: { total: number; done: number }) {
  const c = useColors();
  const current = Math.min(total, done + 1);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Uploading photo ${current} of ${total}`}
      accessibilityValue={{ min: 0, max: total, now: done }}
      accessibilityLiveRegion="polite"
      style={{ gap: 8 }}
    >
      <T bold>
        Uploading photo {current} of {total}
      </T>
      <View
        style={{
          height: 8,
          borderRadius: 4,
          backgroundColor: c.panel,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: 8,
            borderRadius: 4,
            width: `${Math.max(4, Math.round((done / total) * 100))}%`,
            backgroundColor: c.accent,
          }}
        />
      </View>
    </View>
  );
}

export function PhotoManager({
  me,
  initial = [],
  back,
}: {
  me: Profile;
  // Photos picked during onboarding. They upload at once, then the screen closes.
  initial?: Draft[];
  back: () => void;
}) {
  const cache = useQueryClient(),
    request = useRequest();
  const onboarding = initial.length > 0;
  const [queue, setQueue] = useState(initial),
    [busy, wait] = useState(false),
    [problem, explain] = useState(""),
    [batch, count] = useState(0);
  const active = useRef(false);
  const ids = me.Photos ?? [];
  async function latest() {
    const p = await request<Profile | null>("/me");
    if (!p) throw Error("Your profile is no longer available.");
    return p;
  }
  // Stop an older /me response from replacing the new photo list.
  async function commit(p: Profile) {
    await cache.cancelQueries({ queryKey: ["me"] });
    cache.setQueryData(["me"], p);
  }
  async function exclusive(task: () => Promise<void>) {
    if (active.current) return;
    active.current = true;
    wait(true);
    explain("");
    try {
      await task();
    } catch (e: any) {
      explain(
        e?.message && e.message.length < 100
          ? e.message
          : "Check your connection and try again.",
      );
    } finally {
      count(0);
      active.current = false;
      wait(false);
    }
  }
  const upload = (list: Draft[]) =>
    exclusive(async () => {
      let left = list;
      count(list.length);
      setQueue(left);
      while (left.length) {
        const [item, ...rest] = left;
        const now = await latest(),
          have = now.Photos ?? [];
        // A new ID since the last attempt means its response was lost, not the
        // photo. Uploading again would duplicate it.
        if (item.known && have.some((id) => !item.known!.includes(id)))
          await commit(now);
        else {
          if (have.length >= photoLimit) {
            await commit(now);
            throw Error("You already have " + photoLimit + " photos.");
          }
          const JPEG =
            item.JPEG ??
            (
              await encode(item.uri).catch(() => {
                throw Error("A photo is no longer available. Choose it again.");
              })
            ).JPEG;
          left = [{ ...item, JPEG, known: have }, ...rest];
          setQueue(left);
          await commit(await request<Profile>("/photos", "POST", { JPEG }));
        }
        left = rest;
        setQueue(left);
      }
      if (onboarding) back();
    });
  // Apply edits to the server's current list so that photos added on another
  // device are not dropped by a stale order.
  const arrange = (edit: (now: string[]) => string[]) =>
    exclusive(async () => {
      const now = (await latest()).Photos ?? [];
      await commit(
        await request<Profile>("/photos", "PUT", { Photos: edit(now) }),
      );
    });
  // Merge into the server's current stories so another device's are kept.
  const saveStory = (key: string, text: string) =>
    exclusive(async () => {
      const now = await latest();
      await commit(
        await request<Profile>("/photos", "PUT", {
          Photos: now.Photos ?? [],
          Captions: { ...(now.Captions ?? {}), [key]: text.trim() },
        }),
      );
    });
  useEffect(() => {
    if (onboarding) void upload(initial);
  }, []);
  const { picking, open, studio } = usePicker(
    photoLimit - ids.length - queue.length,
    (found) => void upload([...queue, ...found]),
    undefined,
    !onboarding,
  );
  function leave() {
    if (busy || picking) return;
    if (queue.length)
      confirm("Leave without adding the remaining photos?", back);
    else back();
  }
  useBack(() => {
    leave();
    return true;
  });
  return (
    <PageView
      bar={
        onboarding ? (
          <Bar
            title="Adding your photos"
            action={{
              text: "Continue",
              label: "Continue to app",
              disabled: busy || picking,
              on: leave,
            }}
          />
        ) : (
          <Bar title="Your photos" back={leave} />
        )
      }
    >
      <T tone="muted">
        {onboarding
          ? "Your profile is saved. Keep the app open while your photos upload."
          : "Your main photo appears on matches and chats. Tap a photo to reorder, remove it or add a story friends can ask about."}
      </T>
      {!!problem && (
        <View accessibilityLiveRegion="polite">
          <T tone="rose">{problem}</T>
        </View>
      )}
      {batch > 0 && <Progress total={batch} done={batch - queue.length} />}
      {queue.length > 0 && !busy && (
        <Btn primary on={() => upload(queue)}>
          Retry upload
        </Btn>
      )}
      <PhotoGrid
        tiles={[
          ...ids.map((id) => ({ key: id, id })),
          ...queue.map((d) => ({ key: d.uri, uri: d.uri, uploading: true })),
        ].slice(0, Math.max(photoLimit, ids.length))}
        busy={busy || picking}
        add={open}
        stories={me.Captions ?? {}}
        story={saveStory}
        move={(key, step) =>
          arrange((now) => place(now, now.indexOf(key), step))
        }
        remove={(key) => {
          if (queue.some((d) => d.uri === key))
            setQueue(queue.filter((d) => d.uri !== key));
          else
            confirm("Remove this photo from your profile?", () =>
              arrange((now) => now.filter((id) => id !== key)),
            );
        }}
      />
      {studio}
    </PageView>
  );
}
