# Staging and rollback

Use the existing MONGO_URI, MONGO_DB_NAME and FIREBASE_AUTH_KEY_PATH on the Phoenix gateway. Writes require MongoDB transactions on a replica set or sharded cluster. The first authorized write initializes indexes on social_profiles, social_actions, social_events, social_devices, social_reports and social_push_jobs, plus a sequence in social_counters. No SQL migration is needed. Use a separate staging database. SOCIAL_WEIGHTS is an optional JSON array in music, screen, discovery, intentions and language order. Only the first three affect matching; the last two are accepted but unused.

The main branch builds Docker images via the self-hosted deployment workflow. If the standard Firebase JSON file exists under /var/www/project-phoenix-v2/internal/service-configs/api-gateway, the workflow mounts it read-only at the matching path under /app. No key is shipped in the repository. Verify /v2/api/social/ready returns 204 with X-Social-Storage mongo, then verify /me rejects a missing bearer token with 401. Verify Google and Apple exchanges separately on configured devices.

For integration tests set SOCIAL_TEST_MONGO to a disposable loopback replica set URI starting with mongodb://127.0.0.1:, SOCIAL_TEST_REDIS to a disposable local Redis such as 127.0.0.1:6379 (sessions are always kept in Redis) and SOCIAL_UI_ROOT to the absolute path to tunescene. Run go test -count=1 -v ./internal/taste ./pkg/service/apigateway in Phoenix. Tests use randomly named temporary databases and remove them afterwards. The gateway uses existing port 8881 internally. Forward HTTPS and WebSocket upgrades through the proxy, preserve Authorization and redact it from logs.

For Connect Spotify set SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET and SPOTIFY_REDIRECT_URI=tunescene://spotify on the gateway, EXPO_PUBLIC_SPOTIFY=true in the app build, and add the same address under Redirect URIs in the Spotify dashboard. The app needs a new native build for its tunescene scheme and expo-web-browser. In Expo Go, use exp://HOST:PORT/--/spotify for both. The button is hidden unless EXPO_PUBLIC_SPOTIFY is true. A connected member can always disconnect.

Push goes from the gateway through Expo to Firebase. Four things must be in place:

1. An Expo project. Put its ID in the repository variable EAS_PROJECT_ID.
2. The app's google-services.json, base64 encoded, in the repository secret GOOGLE_SERVICES_BASE64. Locally, point GOOGLE_SERVICES_JSON at the file, which git ignores.
3. A Google service account key with the Firebase Cloud Messaging API Admin role, uploaded in the Expo project under Credentials, Android, FCM V1. It is never committed.
4. EXPO_ACCESS_TOKEN on the gateway, only if Expo push security is on. The gateway always sends.

Then set the repository variable EXPO_PUBLIC_PUSH=true and make a new build. Setting EAS_PROJECT_ID also turns on EAS Update, which only checks when asked from Settings. The app offers alerts once for each account and Settings turns them on or off. Alerts name the sender and show message text. A tap opens the sender’s chat, or the activity list for a connection request, and no banner shows while the app is open. Expo Go on Android cannot receive push. Never send real messages to test delivery.

Use EAS CLI with the development, preview or production profiles in eas.json. Build each platform with eas build --platform all --profile development after setting up signing. Use preview for internal releases. Test an EAS Update on the preview channel and verify the runtime fingerprint matches. The Settings screen checks and downloads on request and restarts only after confirmation. Rebuild after native changes. Republish the previous compatible update to roll back.

For server rollback set SOCIAL_ENABLED=false and restart the gateway or restore its previous image. Preserve the collections. Production deployments and migrations require approval.

The optional `EXPO_PUBLIC_SOCKET` must be a `wss://` address routed by nginx to the socket service on port 8884, with WebSocket upgrade headers and long timeouts. Set `client_max_body_size 11m` on the gateway for attachments.

Chat attachments: members can send one photo or PDF with an optional caption and reply. Photos are prepared as JPEG before upload; JPEG, PNG and PDF uploads are limited to 10 MiB. Uploads use the existing outbox and can be retried. A new native build is required for expo-document-picker and expo-clipboard. Real S3 uploads and phone testing remain unverified.
