import { fixedColors } from "../theme";
import React, { useEffect, useRef, useState } from "react";
import { AppState, Linking, useWindowDimensions, View } from "react-native";
import { WebView } from "react-native-webview";
import type {
  AndroidWebViewProps,
  IOSWebViewProps,
} from "react-native-webview/lib/WebViewTypes";
import { hear, html, inside, ours, page, problem } from "./page";
import { drift, shouldSeek } from "./sync";

type Handle = { injectJavaScript: (script: string) => void };
// The package joins its platforms' props into a type nothing can satisfy.
const Web = WebView as unknown as React.ComponentType<
  AndroidWebViewProps &
    Omit<IOSWebViewProps, keyof AndroidWebViewProps> & {
      ref?: React.Ref<Handle>;
    }
>;

// What YouTube calls its player states.
const ENDED = 0,
  PLAYING = 1,
  PAUSED = 2,
  BUFFERING = 3;

export type Trouble = { text: string; code?: number };

// YouTube's own player, always in view with its own controls and name. Each
// listener has one. Nothing may be drawn over it.
export function Player({
  video,
  entry,
  playing,
  position,
  target,
  onEnded,
  onTrouble,
  onHeld,
  small,
}: {
  // Away from the room: as small as YouTube allows, but still in sight.
  small?: boolean;
  video: string;
  // The same song can be queued twice, so the entry says when it changes.
  entry: string;
  playing: boolean;
  // The room's position and when it was true. A change means someone moved it.
  position: string;
  // Where the room is now, in seconds.
  target: () => number;
  onEnded: (entry: string) => void;
  onTrouble: (trouble: Trouble | undefined) => void;
  // The room plays but this phone does not: paused in the player itself, or
  // the phone wants a tap first.
  onHeld: (held: "" | "paused" | "tap") => void;
}) {
  const view = useRef<Handle>(null);
  const window = useWindowDimensions();
  // Touches never reach the player: the room's own controls move the song. The
  // one exception is a phone that blocked autoplay, which needs a tap to start.
  const [tappable, allowTap] = useState(false);
  // The page is made once, for the song playing when it opens.
  const [source, load] = useState(() => ({
    html: html(video, target(), playing),
    baseUrl: page,
  }));
  const now = useRef({
    video,
    entry,
    playing,
    target,
    onEnded,
    onTrouble,
    onHeld,
  });
  now.current = { video, entry, playing, target, onEnded, onTrouble, onHeld };
  const self = useRef({
    ready: false,
    state: -1,
    seeked: 0,
    // When this phone was last told to play, to notice that it did not.
    asked: Date.now(),
    held: "" as "" | "paused" | "tap",
    loaded: entry,
    loadedVideo: video,
    away: false,
  }).current;
  function tell(name: string, id = "", at = 0) {
    view.current?.injectJavaScript(
      `window.room(${JSON.stringify(name)},${JSON.stringify(id)},${Math.max(0, at) || 0});true;`,
    );
  }
  function hold(held: "" | "paused" | "tap") {
    if (self.held === held) return;
    self.held = held;
    allowTap(held === "tap");
    now.current.onHeld(held);
  }
  function seek() {
    self.seeked = Date.now();
    tell("seek", "", now.current.target());
  }
  function play() {
    self.asked = Date.now();
    seek();
    tell("play");
  }
  function open() {
    const { video, entry, playing, target } = now.current;
    self.loaded = entry;
    self.loadedVideo = video;
    self.asked = self.seeked = Date.now();
    self.state = -1;
    hold("");
    now.current.onTrouble(undefined);
    tell(playing ? "load" : "cue", video, target());
  }
  useEffect(() => {
    if (!self.ready || self.away) return;
    if (self.loaded !== entry) {
      // The gateway has assigned a real ID to the song we already started.
      if (!self.loaded.includes(":") || self.loadedVideo !== video)
        return open();
      self.loaded = entry;
    }
    hold("");
    if (playing) return play();
    tell("pause");
    // Moving a finished video would start it again.
    if (self.state !== ENDED) seek();
  }, [entry, playing, position]);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      // YouTube does not allow playing out of view.
      if (state === "background") {
        self.away = true;
        tell("pause");
      } else if (state === "active" && self.away) {
        self.away = false;
        // A paused video comes back black, so show its cover again.
        if (
          self.ready &&
          (self.loaded !== now.current.entry || !now.current.playing)
        )
          open();
        else if (now.current.playing && self.held !== "paused") play();
      }
    });
    return () => listener.remove();
  }, []);
  function listen(data: string) {
    const m = hear(data);
    const { playing, entry, target, onEnded, onTrouble } = now.current;
    if (!m || self.away) return;
    switch (m.type) {
      case "offline":
        return onTrouble({
          text: "The player couldn’t load. Check your connection.",
        });
      case "error":
        return onTrouble({ text: problem(m.code), code: m.code });
      case "blocked":
        return hold("tap");
      case "ready":
        self.ready = true;
        self.asked = Date.now();
        onTrouble(undefined);
        // The room may have moved on while the page loaded.
        if (self.loaded !== entry) open();
        else if (playing) play();
        // It paused meanwhile, and the page was made to start by itself.
        else open();
        return;
      case "state":
        self.state = m.state;
        if (m.state === PLAYING) {
          onTrouble(undefined);
          // Pressing play in the player rejoins the room where it is.
          if (self.held && playing) seek();
          hold("");
        } else if (m.state === PAUSED && playing) hold("paused");
        else if (m.state === ENDED && self.loaded === entry) onEnded(entry);
        return;
      case "time":
        self.state = m.state;
        if (!playing || self.held || self.loaded !== entry) return;
        if (
          m.state === PLAYING &&
          shouldSeek(drift(target(), m.at), Date.now(), self.seeked, false)
        )
          return seek();
        if (
          m.state !== PLAYING &&
          m.state !== BUFFERING &&
          m.state !== ENDED &&
          Date.now() - self.asked > 4000
        )
          hold("tap");
    }
  }
  return (
    <View
      testID="player-frame"
      pointerEvents={tappable ? "auto" : "none"}
      style={
        // 200 is the smallest YouTube allows.
        small
          ? { width: 200, height: 200, backgroundColor: fixedColors.hex000 }
          : {
              width: "100%",
              // On its side the phone still needs room for the controls.
              height: Math.max(
                200,
                Math.min((window.width * 9) / 16, window.height * 0.45),
              ),
              minWidth: 200,
              backgroundColor: fixedColors.hex000,
            }
      }
    >
      <Web
        ref={view}
        testID="player"
        accessibilityLabel="YouTube player"
        source={source}
        originWhitelist={["https://*", "about:blank"]}
        javaScriptEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        scrollEnabled={false}
        onMessage={(e) => {
          if (ours(e.nativeEvent.url)) listen(e.nativeEvent.data);
        }}
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={(r) => {
          if (r.isTopFrame === false || inside(r.url)) return true;
          if (r.url.startsWith("https://"))
            void Linking.openURL(r.url).catch(() => {});
          return false;
        }}
        // Phones short of memory may stop the page. Start again where the room is.
        onRenderProcessGone={reload}
        onContentProcessDidTerminate={reload}
        style={{ flex: 1, backgroundColor: fixedColors.hex000 }}
      />
    </View>
  );
  function reload() {
    self.ready = false;
    self.loaded = now.current.entry;
    self.loadedVideo = now.current.video;
    load({
      html: html(now.current.video, now.current.target(), now.current.playing),
      baseUrl: page,
    });
  }
}
