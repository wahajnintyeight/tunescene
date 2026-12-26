# Provider scope

Native Google and Apple credentials are exchanged through Firebase Identity Toolkit. The app requires a configured provider account and appropriate redirect registrations. It never merges users by email.

Manual music, movie and TV selection is available without a provider account. Artist, song and album search calls Apple's public iTunes Search API from the device, without credentials, so search terms go to Apple. Apple limits it to about 20 calls a minute. The last 50 searches are kept in memory, and selected taste is stored as the member's own preference. Links open the item in Apple Music. The app does not play previews or show artwork. Explore continues to filter loaded member profiles.

Connect Spotify is opt-in from Settings and hidden unless EXPO_PUBLIC_SPOTIFY is true. The app opens Spotify's consent page (scope user-top-read), checks the returned state and sends the code to the gateway with the member's own sign-in. The gateway exchanges it, stores a snapshot of the top five artists and songs, and discards the tokens. Updating repeats the consent. Disconnecting or deleting the account removes the snapshot at once. Spotify data must not feed taste matching, because Spotify's terms forbid building user profiles from it. Links open the item in Spotify. Spotify's official logo is not included yet.

In development mode the Spotify app owner needs Premium, and only accounts added under User Management (up to five besides the owner) can connect, for non-commercial use. Wider access needs Spotify's approval of a registered business.

Last.fm is not used. Its [API terms](https://www.last.fm/api/tos), read on 2026-12-26, require a paid Pro account for anything other than scrobbling, non-commercial use and written approval before showing its data publicly.

Expo push and EAS Update require owner-provisioned projects. Both are opt-in. No advertising SDK is bundled.
