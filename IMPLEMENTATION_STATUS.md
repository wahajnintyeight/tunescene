# Implementation status

## Implemented

- Light and dark semantic theme palettes and fixed artwork and media color values are configured in `src/theme.ts`; platform-brand colors remain independent of the main theme.
- The main interface and outgoing chat bubbles use a cream and olive palette with gold and sand accents; decorative artwork and provider branding retain their fixed colors.
- The profile header uses the olive theme gradient and selected tab icons use the theme text color for contrast against their highlight.

- Configurable native name, independent identifiers, themes, five destinations and gated Google and iOS Apple login with Secure Store restoration.
- Adult onboarding, local drafts between steps, profile editing, visibility controls, manual selections, private lists, shared interest explanations, regional filtering, swipe and button actions.
- The profile editor uses spaced, horizontally scrolling text tabs with an underline for the active section and full-size touch targets.
- Preferences on the Profile tab (src/Preferences.tsx): one preferred country from a searchable list (src/CountryPicker.tsx), picked automatically from the phone’s location at first. Discover starts with it and can switch to worldwide. The country on the profile uses the same list instead of free text. Location needs a new native build for expo-location, and location use declared in the store privacy forms. Needs the gateway with `Preferences`; older ones refuse to save it. Covered by tests/preferences.ui.test.js, not yet looked at on a phone.
- When two people have both said yes, the second to do so sees a match screen (src/Match.tsx) and the first gets a banner or push saying it is a match. Swipes past the gateway limit wait in line and are sent later. Tests use an in-memory gateway; animation and fast swiping were tried on a Pixel 4 and a Redmi 10C with swipe replies simulated in the app. A real match push between two phones is unverified.
- Discover shows the best matches first across all pages. Cursor and paging logic have unit tests; the MongoDB test (`TestDiscoverRanksEveryone`) has not been run yet.
- Profile setup marks required fields, shows each problem beside its field, and confirms the birth date before the first save, because it can’t be changed afterwards. There is no correction route yet. The birth date is picked by year, month and day in an in-app picker, and every question or notice uses the app’s own themed prompt instead of the system dialog.
- Screens outside the tabs share one pinned header (`Bar` in `src/ui.tsx`): a round back button always at top left, the title beside it, and a compact Save or Continue at top right. New screens should use it instead of their own back or save buttons. See DESIGN.md for the shared components, fonts and motion.
- While a live connection cannot open, the app asks for new messages and requests every five seconds.
- A new profile starts with the Google display name and a suggested username, both editable, and offers the Google photo as a button. Only blanks are filled. Birth date is always entered by hand. The app no longer asks for or shows city, the recommendation line or languages; the gateway still accepts them and keeps old answers.
- Up to six ordered profile photos from an in-app camera or the library, with a 4:5 cropper (drag, pinch, rotate, flip), upload progress, main photo, removal, retry and onboarding selection. Photos appear on discovery cards, people lists, chats and full profiles. Up to four editable profile widgets.
- Cover picker for artists, songs and albums in the “On repeat” profile step, using the listening room catalogue (ytmusicapi). It starts with similar artists to earlier picks and the artists popular in the member’s country, adds similar artists under each pick, and lists songs and albums by picked artists. Results mount in rows over successive frames to show the first rows sooner. Anything missing can be typed. Profiles show the covers, shared ones first.
- Movie search in the “On screen” profile step uses the same public catalog and adds selected titles to movie tags.
- Connect, update and disconnect Spotify from Settings when the build enables it. Top artists and songs appear on the full profile.
- Photos load from short-lived signed S3 links issued after the gateway's visibility and block checks, or inline from gateways without S3.
- Photo stories: a caption of up to 240 characters on each saved photo, edited from the photo screen and shown on the photo in the gallery.
- Blind swap in a session: each friend locks in one secret title, and both are revealed together once both are in. The gateway withholds a pick from the other member until they have made their own.
- Profile tab with photo strip, taste chips, widgets, a link to edit each part and a preview. Settings is a separate screen with privacy, music, notifications, data and account groups. Existing members can open any part of the editor and save from it.
- Mutual requests, persisted messaging, read events, discovery invitations, reactions, shared recommendations and live refresh on a single gateway.
- Reports, blocking, social profile deletion, export of profile and sent events, activity view, optional push queue and manual update UI.
- Push in the app: one-time opt-in, registration kept current, a Settings switch, and a tap opens the chat it is about, or the activity list for a request.
- News that arrives while the app is open shows as a floating banner (src/Banner.tsx): tap opens it, swipe up dismisses it, and none shows for the chat already on screen. It comes from comparing the chat and request lists each time the live connection refreshes them (src/liveNotices.ts), so it works with Activity alerts off. A push arriving in the open app is ignored, except for a hidden blind pick, which the lists leave out. Checked on 2026-12-31 between a Pixel 4 and a Redmi in both directions with alerts off, and once with them on, where the push added no second banner. Connection request banners are only covered by tests.
- Message hold actions provide reactions, replies, copy, confirmed deletion for everyone and reporting. Replies retain their target on retry; attachments are shown as text placeholders.
- Messages appear at once and send in the background, in order, with a retry that cannot send twice. Unsent messages and drafts survive leaving a chat but not closing the app.
- Chat attachments open in a bottom drawer with library, camera and PDF icons. The composer and message bubbles show a tappable card for the first HTTP(S) link, derived locally without fetching site metadata; link cards and the drawer have not yet been checked on a device.
- Inbox sorted by newest message with times, unread counts and a tab badge. Chats show day headings, one Sent or Read tick (src/Chat.tsx's `Meta`) and a box that grows. Starting a session takes a deliberate choice.
- A session invitation or listening-room invite in a chat shows as its own card (src/SessionCard.tsx) — an icon, the room or category, and its one action — instead of the plain text and button it used to be.
- Starting a session from chat now introduces the music listening room and song picker. The former secret-pick invitation options are no longer offered there; existing invitations remain readable.
- Profiles open with what both people like. Report and block open a bottom sheet (src/Safety.tsx on the reusable src/Sheet.tsx) with one step at a time: the choice, a report with a reason list and optional details, or a block that lists what happens before it asks. Back steps to the choice, and nothing is sent until the last button. Covered by tests/safety.ui.test.js and the social journey; the layout, keyboard behaviour and safe-area padding have not been looked at on a phone. Blocks can be lifted in Settings. There is no mute or remove friend yet.
- There is no people search. Members meet in Discover, or add someone from Messages (the add button in its header) by their whole username (src/FindByUsername.tsx). The gateway enforces this too, and the app drops anyone else an older gateway returns. Messages has every friend at the top, online ones first, and conversations below (src/Friends.tsx). Requests, received and sent, share a page with adding by username. Who is online arrives over the live connection as it happens (src/live.ts); without any connection for 10 seconds no status is shown. Production’s nginx does not pass WebSocket upgrades to /live, so the app uses /changes and /away there: about 0.15 s on the server side and 0.3 to 0.5 s between two phones (2 January 2027). The Messages badge counts requests and unread messages. Profile photos open whole, without pinch zoom.

- Discover cards and requests show shared picks, and a request can be declined from its row. A new chat offers first lines, and a session shows its question before the invitation is sent. Report and block open from a chat too.
- Swipes in Discover count at once and are sent in the background, in order (src/Discover.tsx). A failed one brings the card back. The next card is already drawn behind the front one, the photos after it are downloaded ahead, dragging runs on the UI thread (src/Deck.tsx), and a reload never changes the card in front.
- Opening Messages loads the history of the three newest chats.
- A hidden text field keeps the Android back gesture working after typing (src/Rest.tsx). Moving between parts of the profile editor closes the keyboard through it.
- Music searches have a button that empties them (src/ClearBtn.tsx), and the listening room search opens with the keyboard up. The bar for a held message covers the whole chat header. Checked on a Pixel 4 on 2027-01-02.

## Verified locally

- Expo SDK 58 dependency check, TypeScript, Android and iOS JS/Hermes exports and Node tests for naming, dates, selections, search and session isolation.
- Go gateway compilation and disposable MongoDB replica-set tests with simulated authentication. Includes privacy, age gate, pagination, access before mutual consent, duplicate events, live signal, room membership, block enforcement, deletion and simulated Expo tickets.

- Android and iOS Jest presets ran React Native flows with 37 local profiles per run over HTTP and WebSockets. Tests cover profile edits, discovery, privacy, search, undo, acceptance, chat, recommendations, reports, blocking, account deletion and return sign-in. Native controls, storage and identity providers are simulated.
- The music picker, its similar artists, same-titled songs, typed picks, errors and saving to an older gateway are covered with canned catalogue responses.
- Connect Spotify is covered with a stand-in Spotify in gateway and UI tests, and on a Pixel 4 through Expo Go. It has not run against the real Spotify.

- Photo and widget UI tests on both Jest presets against an in-memory stand-in with a simulated picker and image encoder.

- Pixel 4 on Android 13, Expo Go 58, isolated Go and MongoDB gateway with 37 profiles. Verified system picker multi-select with two synthetic JPEGs, six-slot limit, main photo change, confirmed removal, saved song widget and a second account viewing the updated match avatar, gallery and widget. Camera capture and personal media were excluded.
- The production gateway returned 204 with MongoDB and profile feature headers after deployment of 2c42589. Unauthenticated photo access returned 401. Authenticated photo writes were tested locally only.

- Photo stories and blind swap: gateway tests on disposable MongoDB cover ownership, trimming, reorder and removal, hidden picks before reveal, duplicates, outsiders, export and deletion, and the Jest flows cover both on Android and iOS presets. Not yet run on a physical device.

## Required before release

- Rebuild native binaries for expo-camera, expo-image-picker and expo-image-manipulator. Verify camera capture and permission refusal, and repeat library and upload tests on signed builds. Profile export currently contains photo IDs only.
- Configure and verify Firebase, Google and Apple credentials, policy URLs, final identifiers, staging proxy, EAS, physical push delivery, OTA rollback and signed Android and iOS builds. Run end-to-end multi-device tests, failure scenarios, accessibility, load and security reviews.
- Add photo moderation, section ordering, provider search, media detail and playback where licensed, collections and ratings, complementary discovery, community search, explicit account linking and full data portability.
- Add a setting to hide being online, typing indicators, cross-instance invalidation, durable client retries, background notification receipts and device cleanup on expiry, quiet hours, category controls, deep links, moderation tooling and abuse review. Reports currently require manual database review.
- Improve large-list performance, offline cache, read synchronization and room history beyond loaded pages. Searches currently cover only loaded profiles. Push retries can duplicate alerts. Account deletion removes social data only. Deleting a social profile also removes related reports. The backend deploys separately from the local mobile project.

Chat room socket support provides typing presence and change notifications when configured.

Chat attachments: members can send one photo or PDF with an optional caption and reply. Photos are prepared as JPEG before upload; JPEG, PNG and PDF uploads are limited to 10 MiB. Uploads use the existing outbox and can be retried. A new native build is required for expo-document-picker and expo-clipboard. Real S3 uploads and phone testing remain unverified.

Listening rooms: friends hear the same song together, with a shared queue, search, albums, artists, invitations and a new host when the old one goes. Members can pin remarks to a second of a song, and the music carries on in chats and other pages. Measured between two Android phones on one network, both stayed within about a second of the room. iPhone and the listen push notification are unverified. ytmusicapi is unofficial, so search can break when YouTube changes. Songs already queued keep playing.

Listening controls, queue additions and reactions update locally on tap and reconcile with the gateway. Tests exercise successful replies, refusals and version conflicts. Android animation cadence has been reduced in code. The resulting frame rate and feel on a phone are unmeasured.

Email sign-up and sign-in use the API's own accounts and work in Expo Go, where Google and Apple cannot. Addresses are not confirmed and there is no password reset, because the API cannot send email yet.

In a room, songs tapped in a row are all queued, invited friends keep their place on the invite page, the host can set a song to play next, and the app stays upright. Tried on one phone with four scripted guests on the live server. The fixes from that run are covered by tests and not yet repeated on a phone.

The room's YouTube player no longer takes touches (`pointerEvents="none"` on its frame), so the progress bar and playback buttons are the only way to move a song. It accepts a tap only while the phone reports autoplay as blocked, so such a phone can still start. Covered by a test with the WebView mocked. Not yet tried on a phone, where it is still unknown whether any device refuses to autoplay without a tap on the video.

Pass, Connect, Undo and the tab bar are icons with spoken labels. Members can undo two passes in any 24 hours, counted by the gateway in `social_undos`. The app shows how many are left and when the next one returns. The counting has unit tests; the gateway flow has a test that needs a local MongoDB and has not been run. Gateways without GET /undos do not limit undo.
