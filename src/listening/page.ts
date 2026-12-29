// YouTube asks apps to name themselves by their ID in this form.
// The page inside the player's WebView. It holds YouTube's official embedded
// player and nothing else: no stream is read, saved or passed on.
// YouTube asks an app to name itself by its store ID in this form.
export const origin = "https://com.tunescene";
export const page = origin + "/";

export const validVideo = (id: string) => /^[A-Za-z0-9_-]{11}$/.test(id);

// The first song and place are filled in once. After that the app sends
// commands, so changing song never reloads the page.
export const html = (id: string, start: number, playing: boolean) => {
  if (!validVideo(id)) throw Error("Not a video ID");
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body,#player{margin:0;width:100%;height:100%;background:#000;overflow:hidden}</style>
</head><body><div id="player"></div><script>
var player, ready = false;
function tell(type, more) {
  window.ReactNativeWebView.postMessage(JSON.stringify(Object.assign({ type: type }, more)));
}
function onYouTubeIframeAPIReady() {
  player = new YT.Player("player", {
    width: "100%", height: "100%", videoId: "${id}",
    playerVars: { playsinline: 1, autoplay: ${playing ? 1 : 0}, start: ${Math.max(0, Math.floor(start) || 0)}, rel: 0, origin: "${origin}" },
    events: {
      onReady: function () { ready = true; tell("ready"); },
      onStateChange: function (e) { tell("state", { state: e.data, at: player.getCurrentTime() }); },
      onError: function (e) { tell("error", { code: e.data }); },
      onAutoplayBlocked: function () { tell("blocked"); }
    }
  });
}
setInterval(function () {
  if (ready) tell("time", { at: player.getCurrentTime(), state: player.getPlayerState() });
}, 1000);
window.room = function (name, id, at) {
  if (!ready) return;
  if (name === "load") player.loadVideoById({ videoId: id, startSeconds: at });
  else if (name === "cue") player.cueVideoById({ videoId: id, startSeconds: at });
  else if (name === "seek") player.seekTo(at, true);
  else if (name === "play") player.playVideo();
  else if (name === "pause") player.pauseVideo();
};
var api = document.createElement("script");
api.src = "https://www.youtube.com/iframe_api";
api.onerror = function () { tell("offline"); };
document.body.appendChild(api);
</script></body></html>`;
};

// Android names the page without the slash at the end, iOS with it.
export const ours = (url: string) => url === origin || url.startsWith(page);

// Pages the frame itself may show. Anything else opens in the browser.
export const inside = (url: string) =>
  url === "about:blank" ||
  ours(url) ||
  /^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//.test(url);

export type Heard =
  | { type: "ready" | "offline" | "blocked" }
  | { type: "time" | "state"; at: number; state: number }
  | { type: "error"; code: number };
const real = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n);
export function hear(data: string): Heard | undefined {
  try {
    const m = JSON.parse(data);
    switch (m?.type) {
      case "ready":
      case "offline":
      case "blocked":
        return { type: m.type };
      case "error":
        return real(m.code) ? { type: "error", code: m.code } : undefined;
      case "time":
      case "state":
        return real(m.state)
          ? { type: m.type, state: m.state, at: real(m.at) ? m.at : 0 }
          : undefined;
    }
  } catch {}
}
export function problem(code: number) {
  if (code === 101 || code === 150)
    return "Its owner doesn’t allow this video to play in other apps.";
  if (code === 100) return "This video was removed or made private.";
  if (code === 153) return "YouTube couldn’t confirm this app. Try again.";
  return "YouTube couldn’t play this video.";
}
