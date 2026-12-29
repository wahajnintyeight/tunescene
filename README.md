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
> This is an early release. Sign-in needs your own Firebase and Google configuration, and there is no iOS build yet. See [implementation status](IMPLEMENTATION_STATUS.md).

## Features

- **Profiles:** up to six ordered photos, with an in-app camera and a cropper that supports drag, pinch, rotate and flip.
- **Music taste:** search artists, songs and albums while editing the “On repeat” profile section. Add picks directly to your profile and open them in Apple Music.
- **Movie taste:** search the Apple movie catalog in the “On screen” profile section and add films to your profile.
- **Spotify:** optionally connect an account from Settings to show top artists and songs. See [PROVIDERS.md](PROVIDERS.md) for Spotify's limits.
- **Widgets:** up to four cards for a song, film, show, playlist, quote or question.
- **Discovery:** swipe or tap through people, ranked by the interests you share.
- **Chat and sessions:** message mutual connections and swap recommendations in music or movie sessions.
- **Privacy:** hide sections or your whole profile, block and report people, export your data and delete your account.

## Install

Download the latest `.apk` from [Releases](https://github.com/wahajnintyeight/tunescene/releases) and open it on an Android phone. You may need to allow installs from your browser.

## Develop

You need Node 24 and npm 11.

```sh
cp .env.example .env
npm ci --legacy-peer-deps
npx expo start --dev-client
```

The camera, photo picker and Google sign-in need a development build. They do not run in Expo Go.

Music and movie search call the public [iTunes Search API](https://performance-partners.apple.com/search-api) from the app. It needs no account or key. Apple limits it to about 20 calls a minute.

| Command                | What it checks                              |
| ---------------------- | ------------------------------------------- |
| `npm test`             | App logic and crop geometry                 |
| `npm run test:ui`      | Photo and widget screens, on both platforms |
| `npm run typecheck`    | Types                                       |
| `npm run format:check` | Formatting                                  |

The full app flow in `tests/social.ui.test.js` runs against the Go gateway. See [deployment](DEPLOYMENT.md) for how to start it.

To try the app with company, `tests/people.json` holds 20 invented members. With the QA gateway from `tests/device_test.go` running, draw their pictures with `python tests/draw-people.py FOLDER` and add them with `node tests/seed-people.mjs FOLDER`. Start Expo with `EXPO_PUBLIC_DEVICE_QA=1` and `EXPO_PUBLIC_GATEWAY=http://127.0.0.1:56975` to sign in as any of them.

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
