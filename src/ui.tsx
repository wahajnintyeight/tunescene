import React from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  useColorScheme,
  Alert,
  ScrollView,
  FlatList,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  type TextInputProps,
} from "react-native";
export function useColors() {
  return useColorScheme() === "light"
    ? {
        bg: "#F8F7FC",
        panel: "#EEEAF6",
        ink: "#191729",
        muted: "#565369",
        accent: "#6442AF",
        mint: "#006957",
        rose: "#AE2944",
        on: "#FFFFFF",
        line: "#DAD5E6",
      }
    : {
        bg: "#0B0D12",
        panel: "#191C27",
        ink: "#F5F5F7",
        muted: "#ABB1C1",
        accent: "#B9A1FF",
        mint: "#5EEAD4",
        rose: "#FB8798",
        on: "#130E22",
        line: "#303544",
      };
}
type Kids = { children: React.ReactNode };
export function T({
  children,
  size = 16,
  tone = "ink",
  bold = false,
}: Kids & {
  size?: number;
  tone?: keyof ReturnType<typeof useColors>;
  bold?: boolean;
}) {
  const c = useColors();
  return (
    <Text
      style={{
        fontSize: size,
        color: c[tone],
        fontWeight: bold || size >= 20 ? "700" : "400",
        lineHeight: size * 1.35,
        letterSpacing: size >= 24 ? -0.8 : 0,
      }}
    >
      {children}
    </Text>
  );
}
// Pass rows to virtualize a long list below the page content. Rows must be
// supplied (even empty) from the first render so inputs above keep their focus.
export function PageView<R extends { ID: string }>({
  children,
  rows,
  row,
  footer,
}: Kids & {
  rows?: R[];
  row?: (item: R) => React.ReactElement;
  footer?: React.ReactElement;
}) {
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {rows && row ? (
        <FlatList
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, flexGrow: 1 }}
          data={rows}
          keyExtractor={(item) => item.ID}
          renderItem={({ item }) => row(item)}
          initialNumToRender={12}
          windowSize={5}
          ListHeaderComponent={
            <View style={{ gap: 16, marginBottom: 16 }}>{children}</View>
          }
          ListFooterComponent={
            <View style={{ gap: 16, marginTop: 16 }}>{footer}</View>
          }
        />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, gap: 16, flexGrow: 1 }}
        >
          {children}
          {footer}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
export function Row({ children }: Kids) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 10,
      }}
    >
      {children}
    </View>
  );
}
export function Btn({
  children,
  on,
  primary,
  danger,
  grow,
  disabled,
}: Kids & {
  on: () => void;
  primary?: boolean;
  grow?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      onPress={on}
      style={({ pressed }) => ({
        flexGrow: grow ? 1 : 0,
        backgroundColor: primary ? c.accent : c.panel,
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        paddingHorizontal: 16,
        paddingVertical: 12,
        minHeight: 48,
        justifyContent: "center",
        alignItems: "center",
        borderRadius: 14,
      })}
    >
      <T bold tone={danger ? "rose" : primary ? "on" : "ink"}>
        {children}
      </T>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <T size={14} tone="muted">
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        style={{
          backgroundColor: c.panel,
          borderRadius: 12,
          padding: 14,
          minHeight: 50,
          color: c.ink,
          fontSize: 16,
        }}
        {...props}
      />
    </View>
  );
}
export function failure(e: any) {
  if (e?.code !== "ERR_REQUEST_CANCELED")
    Alert.alert(
      "Something went wrong",
      e?.message?.length < 100
        ? e.message
        : "Please check your connection and try again.",
    );
}
export function confirm(title: string, fn: () => void) {
  Alert.alert(title, undefined, [
    { text: "Cancel", style: "cancel" },
    { text: "Confirm", style: "destructive", onPress: fn },
  ]);
}
export function useBack(callback: () => boolean) {
  React.useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      callback,
    );
    return () => subscription.remove();
  }, [callback]);
}
