import React from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { arrive } from "./motion";
import { useColors } from "./ui";

// A panel that rises from the bottom over a dimmed screen. A tap outside closes
// it. The back button steps back when there is a step to go back to.
export function Sheet({
  children,
  onClose,
  onBack,
}: {
  children: React.ReactNode;
  onClose: () => void;
  // Android's back button. Without it, back closes the sheet.
  onBack?: () => void;
}) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  return (
    <Modal
      transparent
      visible
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onBack ?? onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1, justifyContent: "flex-end" }}
      >
        <Pressable
          accessibilityLabel="Dismiss"
          onPress={onClose}
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "rgba(0,0,0,0.6)" },
          ]}
        />
        <Animated.View
          entering={arrive.rise}
          accessibilityViewIsModal
          style={{
            maxHeight: "90%",
            backgroundColor: c.bg,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            overflow: "hidden",
          }}
        >
          <View
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={{
              alignSelf: "center",
              width: 40,
              height: 4,
              borderRadius: 2,
              marginTop: 10,
              backgroundColor: c.line,
            }}
          />
          <ScrollView
            // A tap on a button must work while the keyboard is up.
            keyboardShouldPersistTaps="handled"
            bounces={false}
            contentContainerStyle={{
              padding: 20,
              paddingBottom: 20 + inset.bottom,
              gap: 16,
            }}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
