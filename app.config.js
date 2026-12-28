const env = process.env;
const id = env.APP_ID?.trim() || "com.tunescene";
const projectId = env.EAS_PROJECT_ID;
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
        photosPermission: "Choose photos to show on your profile.",
        cameraPermission: "Take photos to show on your profile.",
        microphonePermission: false,
      },
    ],
    [
      "expo-camera",
      {
        cameraPermission: "Take photos to show on your profile.",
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
