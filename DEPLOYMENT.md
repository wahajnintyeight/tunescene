# Staging and rollback

Use the existing MONGO_URI, MONGO_DB_NAME and FIREBASE_AUTH_KEY_PATH on the Phoenix gateway. Writes require MongoDB transactions on a replica set or sharded cluster. The first authorized write initializes indexes on social_profiles, social_actions, social_events, social_devices, social_reports and social_push_jobs, plus a sequence in social_counters. No SQL migration is needed. Use a separate staging database. SOCIAL_WEIGHTS is an optional JSON array in music, screen, discovery, intentions and language order.

The main branch builds Docker images via the self-hosted deployment workflow. If the standard Firebase JSON file exists under /var/www/project-phoenix-v2/internal/service-configs/api-gateway, the workflow mounts it read-only at the matching path under /app. No key is shipped in the repository. Verify /v2/api/social/ready returns 204 with X-Social-Storage mongo, then verify /me rejects a missing bearer token with 401. Verify Google and Apple exchanges separately on configured devices.

For integration tests set SOCIAL_TEST_MONGO to a disposable loopback replica set URI starting with mongodb://127.0.0.1: and SOCIAL_UI_ROOT to the absolute path to social-mobile. Run go test -count=1 -v ./internal/taste ./pkg/service/apigateway in Phoenix. Tests use randomly named temporary databases and remove them afterwards. The gateway uses existing port 8881 internally. Forward HTTPS and WebSocket upgrades through the proxy, preserve Authorization and redact it from logs.

For Connect Spotify set SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET and SPOTIFY_REDIRECT_URI=socialmobile://spotify on the gateway, EXPO_PUBLIC_SPOTIFY=true in the app build, and add the same address under Redirect URIs in the Spotify dashboard. The app needs a new native build for its socialmobile scheme and expo-web-browser. In Expo Go, use exp://HOST:PORT/--/spotify for both. The button is hidden unless EXPO_PUBLIC_SPOTIFY is true. A connected member can always disconnect.

For push configure EAS_PROJECT_ID, Android GOOGLE_SERVICES_JSON and EAS push credentials, set EXPO_PUBLIC_PUSH=true in the build and SOCIAL_PUSH=true on the gateway. Provide EXPO_ACCESS_TOKEN only on the server if Expo push security is enabled. Use a separate staging project and test devices. Never send real messages to test delivery.

Use EAS CLI with the development, preview or production profiles in eas.json. Build each platform with eas build --platform all --profile development after setting up signing. Use preview for internal releases. Test an EAS Update on the preview channel and verify the runtime fingerprint matches. The Settings screen checks and downloads on request and restarts only after confirmation. Rebuild after native changes. Republish the previous compatible update to roll back.

For server rollback set SOCIAL_ENABLED=false and restart the gateway or restore its previous image. Preserve the collections. Production deployments and migrations require approval.
