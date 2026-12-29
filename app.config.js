const { withGradleProperties } = require("expo/config-plugins");
const env = process.env;
const id = env.APP_ID?.trim() || "com.tunescene";
const projectId = env.EAS_PROJECT_ID;
// expo-updates holds back app start by default, and Expo drops a notification
// tap that arrives while it waits. Updates are only checked by hand here.
const withPromptStart = (config) =>
  withGradleProperties(config, (gradle) => {
    gradle.modResults.push({
      type: "property",
      key: "EX_UPDATES_ANDROID_DELAY_LOAD_APP",
      value: "false",
    });
    return gradle;
  });
module.exports = {
  name: env.APP_NAME?.trim() || "Tunescene",
  slug: env.APP_SLUG?.trim() || "tunescene",
  version: require("./package.json").version,
  // Spotify returns to tunescene://spotify after consent.
  scheme: "tunescene",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  android: {
    package: id,
    versionCode: Number(env.ANDROID_VERSION_CODE) || 1,
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-foreground.png",
      backgroundImage: "./assets/adaptive-background.png",
      monochromeImage: "./assets/adaptive-foreground.png",
    },
    ...(env.GOOGLE_SERVICES_JSON && {
      googleServicesFile: env.GOOGLE_SERVICES_JSON,
    }),
  },
  ios: { bundleIdentifier: id, usesAppleSignIn: true },
  plugins: [
    withPromptStart,
    "expo-secure-store",
    "expo-apple-authentication",
    [
      "expo-notifications",
      {
        icon: "./assets/notification-icon.png",
        color: "#6442AF",
        defaultChannel: "activity",
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission: "Choose photos for your profile or messages.",
        cameraPermission: "Take photos for your profile or messages.",
        microphonePermission: false,
      },
    ],
    // Playback only. The app never records.
    [
      "expo-audio",
      {
        microphonePermission: false,
        recordAudioAndroid: false,
        enableBackgroundPlayback: true,
      },
    ],
    [
      "expo-camera",
      {
        cameraPermission: "Take photos for your profile or messages.",
        microphonePermission: false,
        recordAudioAndroid: false,
        barcodeScannerEnabled: false,
      },
    ],
    ...(env.GOOGLE_IOS_SCHEME
      ? [
          [
            "@react-native-google-signin/google-signin",
            { iosUrlScheme: env.GOOGLE_IOS_SCHEME },
          ],
        ]
      : []),
  ],
  ...(projectId && {
    extra: { eas: { projectId } },
    runtimeVersion: { policy: "fingerprint" },
    updates: {
      url: "https://u.expo.dev/" + projectId,
      checkAutomatically: "NEVER",
    },
  }),
};
