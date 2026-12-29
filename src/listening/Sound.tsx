import { useEffect, useRef } from "react";
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioStatus,
} from "expo-audio";
import { credits, stream, type Music } from "./api";
import type { Trouble } from "./Player";
import { drift, shouldSeek } from "./sync";

// Plays Audius songs with no screen of its own, so it carries on in a chat, in
// other apps and with the phone locked. It keeps to the room's clock like the
// video player does.
export function Sound({
  track,
  entry,
  playing,
  position,
  target,
  nudge,
  onEnded,
  onTrouble,
  onHeld,
  onBeat,
}: {
  track: Music;
  entry: string;
  playing: boolean;
  // Changes whenever somebody moves the room.
  position: string;
  target: () => number;
  // Changes when the member wants to rejoin after pausing on this phone only.
  nudge: number;
  onEnded: (entry: string) => void;
  onTrouble: (trouble: Trouble | undefined) => void;
  onHeld: (held: "" | "paused" | "tap") => void;
  // About once a second while there is sound. Timers stop when the app is in
  // the background. This does not.
  onBeat: () => void;
}) {
  const now = useRef({
    entry,
    playing,
    target,
    onEnded,
    onTrouble,
    onHeld,
    onBeat,
  });
  now.current = {
    entry,
    playing,
    target,
    onEnded,
    onTrouble,
    onHeld,
    onBeat,
  };
  const self = useRef({
    player: undefined as AudioPlayer | undefined,
    loaded: "",
    // Loading, and not yet moved to where the room is.
    fresh: false,
    heard: false,
    ended: false,
    asked: 0,
    seeked: 0,
    held: "" as "" | "paused",
  }).current;
  function hold(held: "" | "paused") {
    if (self.held === held) return;
    self.held = held;
    now.current.onHeld(held);
  }
  function seek() {
    self.seeked = Date.now();
    void self.player?.seekTo(Math.max(0, now.current.target())).catch(() => {});
  }
  function play() {
    self.asked = Date.now();
    self.heard = self.ended = false;
    hold("");
    seek();
    self.player?.play();
  }
  function open() {
    self.loaded = entry;
    self.fresh = true;
    self.heard = self.ended = false;
    self.asked = self.seeked = Date.now();
    hold("");
    now.current.onTrouble(undefined);
    const about = {
      title: track.Title,
      artist: credits(track),
      artworkUrl: track.Artwork || undefined,
    };
    self.player?.replace({ uri: stream(track.ID) });
    self.player?.setActiveForLockScreen(true, about, {
      showSeekForward: false,
      showSeekBackward: false,
    });
    if (now.current.playing) self.player?.play();
    else self.player?.pause();
  }
  function hear(s: AudioStatus) {
    const { entry, playing, target, onEnded, onTrouble, onBeat } = now.current;
    onBeat();
    // Word of the song before.
    if (self.loaded !== entry) return;
    if (s.error)
      return onTrouble({ text: "This song couldn’t be played.", code: 0 });
    if (s.didJustFinish) {
      self.ended = true;
      return onEnded(entry);
    }
    if (!s.isLoaded || s.isBuffering) return;
    if (self.fresh) {
      self.fresh = false;
      if (target() > 1) seek();
      return;
    }
    if (!playing) return;
    if (s.playing) {
      onTrouble(undefined);
      self.heard = true;
      // Started again from the lock screen, or after a call.
      if (self.held) {
        hold("");
        return seek();
      }
      if (
        shouldSeek(
          drift(target(), s.currentTime),
          Date.now(),
          self.seeked,
          false,
        )
      )
        seek();
    } else if (!self.ended && (self.heard || Date.now() - self.asked > 4000))
      hold("paused");
  }
  useEffect(() => {
    void setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: "doNotMix",
    }).catch(() => {});
    const player = createAudioPlayer(null, {
      updateInterval: 1000,
      // Keeps the phone from putting the app to sleep between two songs.
      keepAudioSessionActive: true,
    });
    self.player = player;
    const listener = player.addListener("playbackStatusUpdate", hear);
    return () => {
      listener.remove();
      self.player = undefined;
      self.loaded = "";
      player.clearLockScreenControls();
      player.remove();
    };
  }, []);
  useEffect(() => {
    if (self.loaded !== entry) return open();
    if (playing) return play();
    self.asked = Date.now();
    hold("");
    self.player?.pause();
    seek();
  }, [entry, playing, position, nudge]);
  return null;
}
