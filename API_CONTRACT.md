# Social API

All paths are relative to HTTPS /v2/api/social. Use Authorization Bearer followed by a Firebase ID token, including on WebSocket upgrade. Send JSON with Content-Type application/json. These are new routes. Legacy /createSession, login, Google controller and clipboard rooms are unchanged and unused by the app.

All social responses carry X-Social-API 1. GET /ready is an unauthenticated MongoDB ping returning 204 or 503. It does not verify sign-in, writes or notification delivery. Other successful calls return HTTP 200 and JSON. Errors have empty bodies. 400 indicates invalid fields, 401 invalid credentials, 403 denied access or stale deletion authentication, 404 missing resource, 409 duplicate handle or conflicting nonce, 429 rate limit and 503 service failure. Each authenticated UID has 150 requests per minute per process. Bodies are limited to 32 KiB, except photo uploads.

| Method and path | Input | Output |
| --- | --- | --- |
| GET /me | none | Profile or null |
| PUT /me | Profile | Saved Profile |
| DELETE /me | Authentication within five minutes | true. Removes social records and preserves the shared Firebase identity |
| POST /photos | JPEG, raw base64, at most 1 MiB decoded and 2048 px a side | Updated Profile with the new photo last |
| PUT /photos | Photos, the ordered IDs to keep | Updated Profile. Omitted photos are deleted |
| GET /photos/{id} | none | JPEG as base64 |
| GET /people | Optional after UUID and country | Page of visible profiles sorted by score within that page |
| GET /connections | Optional after UUID | Page of incoming, sent and mutual connections |
| POST /action | Action | true after commit |
| GET /events | Optional peer UUID and before sequence | Latest 100 authorized events, descending |
| GET /export | Same pagination | Own sent events only |
| PUT or DELETE /device | Token string in a JSON object | true |
| GET /live | WSS upgrade with authorization | JSON string "sync" signals clients to refetch |

Profile contains Name, Handle, DOB (YYYY-MM-DD, immutable, minimum age 18), Bio, City, Country, Prompt, Visible (boolean), Hidden (array of section names) and Tags (map of string arrays). Handle is unique and lowercased with 3–24 alphanumeric or underscore characters. ID, Score and Shared are server-managed. Photos holds up to six ordered opaque IDs and the first is the main photo. PUT /me ignores Photos. Widgets holds up to four items with Kind (song, film, show, playlist, quote or prompt), Title (80 characters) and Body (240 characters). Each needs a title or body. PUT /me replaces Widgets, so send the full profile. Tag names are artists, songs, albums, genres, movies, shows, directors, actors, film genres, curious about, intentions, languages, watched and watchlist. Each accepts up to 60 entries of 120 bytes. The final two are always private. Page contains People (up to 30 Profiles with Relation new, sent, incoming or friends) and Next (opaque UUID or empty). Pass Next as after.

GET /catalog/music/search accepts q (2–100 characters) and market (ISO 3166-1 alpha-2 code). It searches Spotify artists, tracks and albums and returns at most six of each with id, type, name, subtitle and spotifyUrl. The mobile app sends the device locale's region as market. Spotify client credentials belong on the social gateway as SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET. Search results are transient. Opening spotifyUrl links back to Spotify. Spotify search requires both credentials and returns 503 until they are configured. Spotify rate limits are returned as 429 with Retry-After when supplied.

Action has Peer UUID, Kind and optional Body, Nonce and Room strings. connect, pass, undo, block and report operate on profiles. A report needs a reason in Body. Messages and room actions require mutual consent and a unique UUID Nonce. Reuse the same nonce on retries. message takes text and read takes the received sequence in Body. invite uses Music, Movies or Mixed and Room equal to Nonce. The recipient sends join before either member sends recommend, react or finish with the same Room. Body is limited to 2000 bytes.

Event contains Seq, Sender, Peer, Kind, Body, Nonce, Room and Created (RFC 3339). Use the smallest Seq as before to load older events. Reconnect and fetch current state after network loss. No client socket writes are required.
