# Provider scope

Native Google and Apple credentials are exchanged through Firebase Identity Toolkit. The app requires a configured provider account and appropriate redirect registrations. It never merges users by email.

Manual music, movie and TV selection is available without a provider account. Spotify artist, track and album search uses the server-side Client Credentials flow for public catalog data. Search results are not cached, and selected profile taste is stored as the member's own preference. Spotify links open the selected item in Spotify. This integration does not read private Spotify account data or play audio. Explore continues to filter loaded member profiles.

Expo push and EAS Update require owner-provisioned projects. Both are opt-in. No advertising SDK is bundled.
