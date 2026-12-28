import React from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  useColorScheme,
  Alert,
  ScrollView,
  Switch,
  FlatList,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  type TextInputProps,
} from "react-native";
import { ChevronRight, type LucideIcon } from "lucide-react-native";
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
// A titled block on the profile page with one link to edit it.
export function Section({
  title,
  note,
  action,
  on,
  children,
}: Kids & { title: string; note?: string; action: string; on: () => void }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <T size={20}>{title}</T>
        <View style={{ flex: 1 }}>
          {!!note && (
            <T size={14} tone="muted">
              {note}
            </T>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action}
          onPress={on}
          style={({ pressed }) => ({
            minHeight: 48,
            minWidth: 48,
            alignItems: "flex-end",
            justifyContent: "center",
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <T bold tone="accent">
            {action.split(" ")[0]}
          </T>
        </Pressable>
      </View>
      {children}
    </View>
  );
}
// Settings rows in one rounded panel. The gap shows as a divider line.
export function Group({ title, children }: Kids & { title: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 8 }}>
      <T size={14} tone="muted" bold>
        {title}
      </T>
      <View
        style={{
          borderRadius: 18,
          overflow: "hidden",
          gap: 1,
          backgroundColor: c.line,
        }}
      >
        {children}
      </View>
    </View>
  );
}
// Pass value to draw a switch instead of an arrow.
export function Item({
  Icon,
  title,
  detail,
  value,
  danger,
  disabled,
  on,
}: {
  Icon: LucideIcon;
  title: string;
  detail?: string;
  value?: boolean;
  danger?: boolean;
  disabled?: boolean;
  on: () => void;
}) {
  const c = useColors();
  const toggle = value !== undefined;
  return (
    <Pressable
      accessibilityRole={toggle ? "switch" : "button"}
      accessibilityLabel={title}
      accessibilityHint={detail}
      accessibilityState={{ disabled, ...(toggle && { checked: value }) }}
      disabled={disabled}
      onPress={on}
      style={({ pressed }) => ({
        backgroundColor: c.panel,
        minHeight: 60,
        paddingHorizontal: 16,
        paddingVertical: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        opacity: disabled ? 0.6 : pressed ? 0.8 : 1,
      })}
    >
      <Icon size={20} color={danger ? c.rose : c.accent} />
      <View style={{ flex: 1, gap: 2 }}>
        <T tone={danger ? "rose" : "ink"}>{title}</T>
        {!!detail && (
          <T tone="muted" size={13}>
            {detail}
          </T>
        )}
      </View>
      {toggle ? (
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Switch
            value={value}
            trackColor={{ false: c.line, true: c.accent }}
            thumbColor={value ? c.on : c.muted}
          />
        </View>
      ) : (
        !danger && <ChevronRight size={18} color={c.muted} />
      )}
    </Pressable>
  );
}
export function Field({
  label,
  hint,
  error,
  ...props
}: TextInputProps & {
  label: string;
  hint?: string;
  error?: string;
  ref?: React.Ref<React.ComponentRef<typeof TextInput>>;
}) {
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
          borderWidth: 1,
          borderColor: error ? c.rose : c.panel,
        }}
        {...props}
      />
      {!!error && (
        <View accessibilityLiveRegion="polite">
          <T size={13} tone="rose">
            {error}
          </T>
        </View>
      )}
      {!!hint && !error && (
        <T size={13} tone="muted">
          {hint}
        </T>
      )}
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
