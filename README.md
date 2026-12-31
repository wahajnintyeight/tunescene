<p align="center">
  <img src="docs/banner.png" alt="Tunescene: make friends over the songs, films and shows you love" width="100%">
</p>

<p align="center">
  <a href="https://github.com/wahajnintyeight/tunescene/actions/workflows/ci.yml"><img src="https://github.com/wahajnintyeight/tunescene/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="https://github.com/wahajnintyeight/tunescene/actions/workflows/release.yml"><img src="https://github.com/wahajnintyeight/tunescene/actions/workflows/release.yml/badge.svg" alt="Release status"></a>
  <a href="https://github.com/wahajnintyeight/tunescene/releases"><img src="https://img.shields.io/badge/download-Android%20APK-3DDC84?logo=android&logoColor=white" alt="Download the Android APK"></a>
  <br>
  <img src="https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white" alt="Expo SDK 58">
  <img src="https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=black" alt="React Native 0.88">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" alt="Strict TypeScript">
</p>

Tunescene is an Android and iOS app for meeting people through shared taste in music, films and TV. It is built with Expo and React Native and uses the social gateway in [project-phoenix-v2](https://github.com/wahajnintyeight/project-phoenix-v2).

> [!NOTE]
> This is a pre-release. There is no iOS build yet, and no password reset. See [implementation status](IMPLEMENTATION_STATUS.md).

## Features

- **Sign-in:** email and password, Google, or Apple on iOS.
- **Profiles:** up to six photos with captions, an in-app camera and cropper, and up to four cards for a song, film, show, playlist, quote or question.
- **Music and film taste:** search Apple's catalog and add picks to your profile. You can also connect Spotify to show your top artists and songs ([limits](PROVIDERS.md)).
- **Discovery:** swipe through people ranked by the interests you share, or add someone by their exact username.
- **Listening rooms:** up to ten friends hear the same song in YouTube's player, with a shared queue of songs and albums. The host controls playback, and anyone can pin a remark to a second of a song.
- **Chat and sessions:** message mutual connections, send a photo or PDF, reply and react. Sessions swap music or movie picks, including a blind swap where both picks are revealed together.
- **Notifications:** messages and connection requests reach you on Android when the app is closed, and as a floating banner while it's open.
- **Privacy:** hide sections or your whole profile, block and report people, export your data and delete your account.

## Install

Download the latest `.apk` from [Releases](https://github.com/wahajnintyeight/tunescene/releases) and open it on an Android phone. You may need to allow installs from your browser.

## Develop

You need Node 24 and npm 11.

```sh
cp .env.example .env
npm ci --legacy-peer-deps
npx expo start
```

Expo Go is enough for most work, and email sign-in works there. Google and Apple sign-in and push notifications need a development build (`npx expo start --dev-client`).

Profile search for music and films calls the public [iTunes Search API](https://performance-partners.apple.com/search-api) from the app. It needs no account or key. Apple limits it to about 20 calls a minute.

| Command                | What it checks                              |
| ---------------------- | ------------------------------------------- |
| `npm test`             | App logic and crop geometry                 |
| `npm run test:ui`      | Photo and widget screens, on both platforms |
| `npm run typecheck`    | Types                                       |
| `npm run format:check` | Formatting                                  |

The full app flows in `tests/social.ui.test.js` and `tests/listening-journey.ui.test.js` run against the Go gateway. See [deployment](DEPLOYMENT.md) for how to start it.

To try the app with company, `tests/people.json` holds 20 invented members. With the QA gateway from `tests/device_test.go` running, draw their pictures with `python tests/draw-people.py FOLDER` and add them with `node tests/seed-people.mjs FOLDER`. Start Expo with `EXPO_PUBLIC_DEVICE_QA=1` and `EXPO_PUBLIC_GATEWAY=http://127.0.0.1:56975` to sign in as any of them.

Listening rooms get song details from the gateway, which asks a small [ytmusicapi](https://pypi.org/project/ytmusicapi/) service in project-phoenix-v2. ytmusicapi is unofficial, so room search can break when YouTube changes. Audio only ever plays in YouTube's own player.

### Configuration

Set these in `.env` locally. For release builds, set them as GitHub Actions repository variables. They are embedded in the app, so never put secrets in them.

| Variable                    | Purpose                                                    |
| --------------------------- | ---------------------------------------------------------- |
| `APP_NAME`                  | Name shown in the app and launcher                         |
| `APP_ID`                    | Android package and iOS bundle ID. Choose it before launch |
| `EXPO_PUBLIC_GATEWAY`       | HTTPS address ending in `/v2/api/social`                   |
| `EXPO_PUBLIC_FIREBASE_KEY`  | Firebase web API key                                       |
| `EXPO_PUBLIC_GOOGLE_WEB_ID` | Google web client ID                                       |
| `EXPO_PUBLIC_TERMS_URL`     | Terms of service                                           |
| `EXPO_PUBLIC_PRIVACY_URL`   | Privacy policy                                             |

See [`.env.example`](.env.example) for the iOS, push and EAS settings.

## Release

1. Update `version` in `package.json` and add notes in `docs/releases/`.
2. Commit, then push a matching tag such as `v0.2.0`.

GitHub Actions builds and signs the APK and Play bundle, checks the signature and publishes them with checksums. Signing uses the `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD` repository secrets.

## Documentation

- [Architecture](ARCHITECTURE.md)
- [API contract](API_CONTRACT.md)
- [Design](DESIGN.md)
- [Deployment and rollback](DEPLOYMENT.md)
- [Sign-in and content providers](PROVIDERS.md)
- [Implementation status](IMPLEMENTATION_STATUS.md)

Email sign-up asks for password confirmation, a username and a birth date (18 or older). The username and birth date are carried into the profile setup draft; the profile is saved after onboarding is completed.
