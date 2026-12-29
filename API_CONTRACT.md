# Social API

All paths are relative to HTTPS /v2/api/social. Use Authorization Bearer followed by a Firebase ID token, including on WebSocket upgrade. Send JSON with Content-Type application/json. These are new routes. Legacy /createSession, login, Google controller and clipboard rooms are unchanged and unused by the app.

All social responses carry X-Social-API 1. GET /ready is an unauthenticated MongoDB ping returning 204 or 503. It does not verify sign-in, writes or notification delivery. Other successful calls return HTTP 200 and JSON. Errors have empty bodies. 400 indicates invalid fields, 401 invalid credentials, 403 denied access or stale deletion authentication, 404 missing resource, 409 duplicate handle or conflicting nonce, 429 rate limit and 503 service failure. Each authenticated UID has 150 requests per minute per process. Bodies are limited to 32 KiB, except photo uploads.

| Method and path | Input | Output |
| --- | --- | --- |
| GET /me | none | Profile or null |
| PUT /me | Profile | Saved Profile |
| DELETE /me | Authentication within five minutes | true. Removes social records and preserves the shared Firebase identity |
| POST /photos | JPEG, raw base64, at most 1 MiB decoded and 2048 px a side | Updated Profile with the new photo last |
| PUT /photos | Photos, the ordered IDs to keep, and optional Captions | Updated Profile. Omitted photos and their stories are deleted. Captions, when sent, replaces every story: a map of photo ID to text of at most 240 characters, blanks removed, 400 for an ID not in Photos |
| GET /photos/{id} | link=1 when the client accepts a link | URL, a signed link that works for 15 minutes, when the photo is in S3. Otherwise JPEG as base64 |
| GET /spotify?state= | 16–64 letters, digits or hyphens made by the app | URL of the Spotify consent page and the Redirect address it returns to |
| POST /spotify | Code from the redirect | Updated Profile with Spotify set. 400 used or expired code, 403 refused by Spotify, 503 not configured |
| DELETE /spotify | none | Updated Profile with Spotify removed |
| GET /people | Optional after UUID, country and q (up to 80 characters) | Page of visible profiles sorted by score within that page. q matches part of a name, username or any taste its owner shares, and then includes friends and people already asked or passed |
| GET /connections | Optional after UUID | Page of incoming, sent and mutual connections |
| GET /requests | none | Up to 100 Profiles waiting for this member to accept |
| GET /blocked | none | Up to 100 people this member blocked, with ID, Name, Handle and Relation blocked only |
| POST /action | Action | true after commit |
| GET /events | Optional peer UUID and before sequence | Latest 100 authorized events, descending |
| GET /export | Same pagination | Own sent events only |
| PUT or DELETE /device | Token string in a JSON object | true |
| GET /live | WSS upgrade with authorization | JSON string "sync" signals clients to refetch |

Profile contains Name, Handle, DOB (YYYY-MM-DD, immutable, minimum age 18), Bio, City, Country, Prompt, Visible (boolean), Hidden (array of section names) and Tags (map of string arrays). Handle is unique and lowercased with 3–24 alphanumeric or underscore characters. ID, Score and Shared are server-managed. Score (0–100) and Shared compare music, screen and curious about picks only. A genre or curious about pick counts a third of an artist or title. Languages and intentions never count. Photos holds up to six ordered opaque IDs and the first is the main photo. PUT /me ignores Photos, Captions and Spotify. Captions maps a photo ID to its story, at most 240 characters, visible wherever the photo is. Spotify is null or holds Artists and Songs (up to five picks each with Name, By and URL) and Updated. It is visible with the profile and never affects Score. Widgets holds up to four items with Kind (song, film, show, playlist, quote or prompt), Title (80 characters) and Body (240 characters). Each needs a title or body. PUT /me replaces Widgets, so send the full profile. Tag names are artists, songs, albums, genres, movies, shows, directors, actors, film genres, curious about, intentions, languages, watched and watchlist. Each accepts up to 60 entries of 120 bytes. The final two are always private. Page contains People (up to 30 Profiles with Relation new, sent, incoming or friends) and Next (opaque UUID or empty). Pass Next as after.

Action has Peer UUID, Kind and optional Body, Nonce and Room strings. connect, pass, undo, block, unblock and report operate on profiles. unblock lifts only the caller’s own block and does not restore the connection. A report needs a reason in Body. Messages and room actions require mutual consent and a unique UUID Nonce. Reuse the same nonce on retries. message takes text and read takes the received sequence in Body. invite uses Music, Movies or Mixed and Room equal to Nonce. The recipient sends join before either member sends recommend, react, pick or finish with the same Room. pick is the blind swap: one secret title of 1–100 characters per member per room (409 for a second one). GET /events leaves out a friend's pick until the reader has made their own in that room, and read is refused for a pick still hidden. The push notification is titled with the sender’s name and says what happened: message text up to 180 characters, the recommended title, the session type, or up to two shared tastes on a request. It never contains a blind pick. Its data carries kind and peer, the sender’s UUID, so a tap can open that chat.

GET /chats lists every friend as Person, Last and Unread, newest conversation first and silent ones last by name. Last is an event or null and is never a read. Unread counts up to 100 of the friend’s events since the reader last read or wrote. A pick still hidden from the reader is in neither. Body is limited to 2000 bytes.

Event contains Seq, Sender, Peer, Kind, Body, Nonce, Room and Created (RFC 3339). Use the smallest Seq as before to load older events. Reconnect and fetch current state after network loss. No client socket writes are required.
