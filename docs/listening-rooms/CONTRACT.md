# Listening rooms: shared contract

Two builders work from this at the same time: one on the Go gateway and the
Python catalogue service, one on the app. Change it only through the lead.

## Decisions

- **Catalogue**: a small Python service wraps `ytmusicapi` with no account or
  cookies. It returns search, album, artist and track data only. It never
  returns, fetches or proxies stream URLs.
- **Playback**: YouTube's official IFrame player, visible, at least 200x200,
  nothing drawn over it, controls and branding left alone. Each listener has
  their own player. No audio extraction, no background or audio-only playback,
  no lock-screen playback: YouTube's rules forbid them. The room stops playing
  on a phone whose app is hidden and catches up when it returns. Away from the
  room, but inside the app, the video stays at the top at 200x200.
- **Audius** is the second source. Its Open Music License lets music players
  stream full songs, so these use the app's own player (`expo-audio`), with no
  video, and carry on in other apps and with the screen off. Credit the artist,
  link the song, name the licence, offer Audius's terms and privacy policy, and
  never store the audio. Songs that are gated, limited to certain apps, or
  marked all rights reserved or non-commercial are left out.
- `ytmusicapi` is unofficial. It sits behind a provider interface in Python and
  in Go so it can be replaced without touching rooms or the app.
- The yt-dlp code elsewhere in the gateway repo must not be used for this.
- Rooms work without the WebSocket, which does not open in production. The app
  polls every 2 s while a room is open. `/live` only makes it faster.

## Python service (internal only, port 8890, never published)

`GET /health`, `GET /search?q&type=songs|albums|artists&limit`,
`GET /albums/{id}`, `GET /artists/{id}`, `GET /tracks/{id}`. Same JSON as below.

## Gateway: catalogue

All routes use the member's existing sign-in. Keys are capitalised like the
rest of the gateway.

- `GET /music/search?q=&type=songs|albums|artists&limit=20` (max 40)
  -> `{Items: Music[], More: bool}`. Ask again with a larger limit for more.
  `type=indie` searches Audius, or lists what is popular there when `q` is empty.
- `GET /music/albums/{id}` -> `{ID, Title, Artists, Artwork, Year, Tracks: Music[]}`
- `GET /music/artists/{id}` -> `{ID, Name, Artwork, About, Songs: Music[],
Albums: Music[], Singles: Music[], Partial: bool}`. Partial is true when the
  provider gave only some releases.

`Music = {ID, Type: "song"|"album"|"artist", Title, Artists: [{ID, Name}],
Album: {ID, Name}|null, Artwork, Duration (seconds, 0 if unknown), Year,
Explicit, Disc, Number, Playable: bool, Version: ""|"live"|"remix"|"cover"|...,
Source: ""|"audius", Link, BPM: beats a minute, 0 if unknown}`

A song's ID is its YouTube video ID, or `audius:` and its Audius ID.
`Playable: false` items are shown but cannot be queued. 502 means the provider failed, 429 means slow down.

## Gateway: rooms

- `GET /rooms` -> `Room[]` that the member is in or invited to and still active.
- `POST /rooms {Peer, Track?, Album?, Nonce}` -> `Room`. Peer must be a friend.
  Creates the room with the caller as host and invites Peer. It also writes one
  chat event of kind `listen` with `Room` set and `Body` = first title or "".
- `GET /rooms/{id}` -> `Room`. Also marks the caller as present.
- `POST /rooms/{id}/join`, `POST /rooms/{id}/leave` -> `Room`.
- `POST /rooms/{id}/invite {Peer}` -> `Room`. Host only. At most 10 members.
- `POST /rooms/{id}/commands {Command, Version, Nonce, Entry?, Position?,
Track?, Album?, To?}` -> `Room`.
  - Host: `play`, `pause`, `seek {Position}`, `next`, `previous`,
    `select {Entry}`, `add {Track | Album}`, `remove {Entry}`,
    `move {Entry, To}`.
  - Any member: `ended {Entry}`, a hint only. It advances the room only if the
    server's own clock is within 3 s of the end of that entry.
  - A wrong `Version` gets 409 and changes nothing: refetch and decide again.
    `ended` skips this check, because every phone sends it at about once.
    A repeated `Nonce` returns the current room without acting twice.
  - `add` and creation take IDs only. The gateway looks the track up itself.
- `POST /rooms/{id}/moments {Entry, Position, Body, Nonce}` -> `Room`. Any
  member. Pins a remark of up to 120 characters to a second of a queued song. It
  does not change `Version`. The newest 200 are kept, and go with the song or
  the room.

`Room = {ID, Host, Members: [{Person: Profile, State: "invited"|"here"|"away"}],
Queue: [{ID, By, Track: Music}], Current: entry ID or "", Status:
"playing"|"paused"|"ended", Position: seconds, At: ms, Now: ms, Version: int,
Moments: [{ID, By, Entry, Body, At: seconds}]}`

- `At` is the server time when `Position` was true. `Now` is the server time of
  this reply. While playing: `position = Position + (serverNow - At) / 1000`.
- The app estimates `offset = Now - (sent + received) / 2` and trusts the sample
  with the shortest round trip.
- Only the server advances a track, by its own clock and the track's duration.
- Host unseen for 30 s: hosting passes to the longest-present member who is
  here. A returning host is an ordinary member. A room with nobody here for
  10 min is closed and answers 404.
- Not a member, or blocked by the host: 404, like the rest of the gateway.
