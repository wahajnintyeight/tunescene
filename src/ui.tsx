import React from "react";
import {
  View,
  Pressable,
  TextInput,
  useColorScheme,
  Modal,
  StyleSheet,
  ScrollView,
  Switch,
  FlatList,
  RefreshControl,
  BackHandler,
  KeyboardAvoidingView,
  type TextInputProps,
} from "react-native";
import {
  ArrowLeft,
  ChevronRight,
  type LucideIcon,
  Pencil,
} from "lucide-react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { ask } from "./ask";
import { useLift } from "./lift";
import { Text } from "./text";
import { Press, arrive, useGlide } from "./motion";
import { theme } from "./theme";
import { ClearBtn, clearRoom } from "./ClearBtn";
export function useColors() {
  return theme[useColorScheme() === "light" ? "light" : "dark"];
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
const Gap = () => <View style={{ height: 8 }} />;
// A round icon button.
export function IconBtn({
  Icon,
  emoji,
  label,
  on,
}: {
  Icon: LucideIcon;
  // Shown in place of the icon, such as a flag.
  emoji?: string;
  label: string;
  on: () => void;
}) {
  const c = useColors();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={on}
      style={{
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 19,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.panel,
        }}
      >
        {emoji ? (
          <Text style={{ fontSize: 19 }}>{emoji}</Text>
        ) : (
          <Icon size={19} color={c.ink} />
        )}
      </View>
    </Press>
  );
}
// A large round button that is only an icon. label is read aloud.
export function RoundBtn({
  Icon,
  label,
  hint,
  count,
  small,
  primary,
  dim,
  disabled,
  on,
}: {
  Icon: LucideIcon;
  label: string;
  hint?: string;
  // A small number in the corner. Nothing is drawn for zero.
  count?: number;
  small?: boolean;
  primary?: boolean;
  // Looks off, but still answers.
  dim?: boolean;
  disabled?: boolean;
  on: () => void;
}) {
  const c = useColors();
  const size = small ? 48 : 64;
  return (
    <Press
      disabled={disabled}
      dim={disabled || dim ? 0.45 : 1}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={on}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: primary ? c.accent : c.soft,
      }}
    >
      <Icon size={small ? 20 : 28} color={primary ? c.on : c.ink} />
      {!!count && !disabled && (
        <View style={{ position: "absolute", top: -4, right: -4 }}>
          <Count n={count} />
        </View>
      )}
    </Press>
  );
}
// A short handwritten aside. Use one per screen at most, never for anything
// people need to read.
export function Note({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text
      style={{
        fontFamily: "Caveat",
        fontSize: 24,
        lineHeight: 32,
        color: c.accent,
        // Its last letter leans past the measured width.
        paddingRight: 10,
        alignSelf: "flex-start",
        transform: [{ rotate: "-3deg" }],
      }}
    >
      {children}
    </Text>
  );
}
// Joined options with one filled. The fill slides to the choice.
export function Segment({
  options,
  at,
  on,
}: {
  options: { text: string; label?: string }[];
  at: number;
  on: (i: number) => void;
}) {
  const c = useColors();
  const [width, measure] = React.useState(0);
  const each = Math.max(0, width - 8) / options.length;
  const place = useGlide(at);
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: place.value * each }],
  }));
  return (
    <View
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
      style={{
        flexDirection: "row",
        padding: 4,
        borderRadius: 24,
        backgroundColor: c.panel,
      }}
    >
      <Animated.View
        style={[
          {
            position: "absolute",
            top: 4,
            bottom: 4,
            left: 4,
            width: each,
            borderRadius: 20,
            backgroundColor: c.accent,
          },
          thumb,
        ]}
      />
      {options.map(({ text, label }, i) => (
        <Pressable
          key={i}
          accessibilityRole="button"
          accessibilityLabel={label ?? text}
          accessibilityState={{ selected: i === at }}
          hitSlop={{ top: 4, bottom: 4 }}
          onPress={() => on(i)}
          style={{
            flex: 1,
            minHeight: 40,
            paddingHorizontal: 6,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              fontSize: 15,
              fontWeight: "600",
              // Until it is measured there is no fill to sit on.
              color: i === at && width ? c.on : c.ink,
            }}
          >
            {text}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
// How many are unread.
export function Count({ n }: { n: number }) {
  const c = useColors();
  return (
    <View
      style={{
        minWidth: 18,
        height: 18,
        paddingHorizontal: 5,
        borderRadius: 9,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.accent,
      }}
    >
      <Text style={{ fontSize: 11, fontWeight: "700", color: c.on }}>
        {n > 99 ? "99+" : n}
      </Text>
    </View>
  );
}
// The floating bar at the bottom. Only icons: the open page shows its title.
export function TabBar({
  tabs,
  at,
  on,
}: {
  // A count draws a badge. Unit names what it counts to screen readers.
  tabs: { title: string; Icon: LucideIcon; count?: number; unit?: string }[];
  at: number;
  on: (i: number) => void;
}) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        marginHorizontal: 20,
        marginTop: 4,
        marginBottom: 10,
        borderRadius: 30,
        backgroundColor: c.panel,
        boxShadow: "0 4 16 0 rgba(20, 14, 40, 0.12)",
      }}
    >
      {tabs.map(({ title, Icon, count, unit = "unread" }, i) => (
        <Press
          key={title}
          accessibilityRole="tab"
          accessibilityLabel={count ? `${title}, ${count} ${unit}` : title}
          accessibilityState={{ selected: at === i }}
          onPress={() => on(i)}
          style={{
            flex: 1,
            minHeight: 60,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              paddingHorizontal: 18,
              paddingVertical: 8,
            }}
          >
            {/* A shape as well as a color marks the open tab. Drawn afresh,
                because Android squares the corners when only the fill changes. */}
            {at === i && (
              <View
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: 0,
                  right: 0,
                  borderRadius: 20,
                  backgroundColor: c.soft,
                }}
              />
            )}
            <Icon size={24} color={at === i ? c.ink : c.muted} />
            {!!count && (
              <View style={{ position: "absolute", top: 1, left: 32 }}>
                <Count n={count} />
              </View>
            )}
          </View>
        </Press>
      ))}
    </View>
  );
}
// How far through a set of steps this is.
export function Steps({ at, of }: { at: number; of: number }) {
  const c = useColors();
  return (
    <View
      accessible
      accessibilityLabel={`Step ${at + 1} of ${of}`}
      style={{ flexDirection: "row", gap: 6 }}
    >
      {Array.from({ length: of }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: 4,
            borderRadius: 2,
            backgroundColor: i <= at ? c.accent : c.soft,
          }}
        />
      ))}
    </View>
  );
}
// The one place for going back and for saving: back sits top left, a compact
// action top right. Give it to PageView as bar so it stays put while scrolling.
export function Bar({
  title,
  note,
  back,
  lead,
  action,
  menu,
  open,
}: {
  title: string;
  // A quiet line under the title.
  note?: string;
  back?: () => void;
  lead?: React.ReactNode;
  // Makes the title and what leads it a button.
  open?: { label: string; on: () => void };
  menu?: { Icon: LucideIcon; label: string; on: () => void };
  action?: {
    text: string;
    Icon?: LucideIcon;
    label?: string;
    disabled?: boolean;
    on: () => void;
  };
}) {
  const c = useColors();
  const heading = {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  } as const;
  const text = (
    <View style={{ flex: 1 }}>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={{ fontSize: 20, fontWeight: "700", color: c.ink }}
      >
        {title}
      </Text>
      {!!note && (
        <Text numberOfLines={1} style={{ fontSize: 13, color: c.muted }}>
          {note}
        </Text>
      )}
    </View>
  );
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: 56,
        paddingTop: 24,
        paddingLeft: back ? 10 : 20,
        paddingRight: 16,
      }}
    >
      {back && <IconBtn Icon={ArrowLeft} label="Back" on={back} />}
      {open ? (
        <Press
          accessibilityRole="button"
          accessibilityLabel={open.label}
          onPress={open.on}
          style={heading}
        >
          {lead}
          {text}
        </Press>
      ) : (
        <View style={heading}>
          {lead}
          {text}
        </View>
      )}
      {action && (
        <Btn
          primary
          small
          Icon={action.Icon}
          label={action.label}
          disabled={action.disabled}
          on={action.on}
        >
          {action.text}
        </Btn>
      )}
      {menu && <IconBtn {...menu} />}
    </View>
  );
}
// What an empty page says, and the way out of it.
export function Empty({
  Icon,
  title,
  detail,
  action,
}: {
  Icon: LucideIcon;
  title: string;
  detail?: string;
  action?: { text: string; on: () => void };
}) {
  const c = useColors();
  return (
    <View
      style={{
        flexGrow: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 48,
        paddingHorizontal: 24,
        gap: 10,
      }}
    >
      <View
        style={{
          width: 72,
          height: 72,
          marginBottom: 6,
          borderRadius: 36,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.accent + "26",
        }}
      >
        <Icon size={30} color={c.accent} />
      </View>
      <Text
        style={{
          fontSize: 20,
          fontWeight: "700",
          textAlign: "center",
          color: c.ink,
        }}
      >
        {title}
      </Text>
      {!!detail && (
        <Text
          style={{
            fontSize: 15,
            lineHeight: 21,
            textAlign: "center",
            color: c.muted,
          }}
        >
          {detail}
        </Text>
      )}
      {action && (
        <View style={{ marginTop: 8 }}>
          <Btn primary on={action.on}>
            {action.text}
          </Btn>
        </View>
      )}
    </View>
  );
}
// Pass rows to virtualize a long list below the page content. Rows must be
// supplied (even empty) from the first render so inputs above keep their focus.
export function PageView<R extends { ID: string }>({
  children,
  rows,
  row,
  footer,
  bar,
  refresh,
  more,
}: Kids & {
  bar?: React.ReactElement;
  // Pulling the page down runs this.
  refresh?: () => Promise<unknown>;
  // Reaching the end of the rows runs this.
  more?: () => void;
  rows?: R[];
  row?: (item: R) => React.ReactElement;
  footer?: React.ReactElement;
}) {
  const c = useColors();
  // Only a pull shows the spinner, not a refresh in the background.
  const [pulled, pull] = React.useState(false);
  const control = refresh && (
    <RefreshControl
      refreshing={pulled}
      onRefresh={() => {
        pull(true);
        void refresh()
          .catch(() => {})
          .finally(() => pull(false));
      }}
      tintColor={c.accent}
      colors={[c.accent]}
      progressBackgroundColor={c.panel}
    />
  );
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior="padding"
      keyboardVerticalOffset={useLift()}
    >
      <Animated.View
        style={{ flex: 1 }}
        entering={bar ? arrive.push : arrive.fade}
      >
        {bar}
        {rows && row ? (
          <FlatList
            refreshControl={control}
            onEndReached={more}
            onEndReachedThreshold={0.6}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 20, flexGrow: 1 }}
            ItemSeparatorComponent={Gap}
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
            refreshControl={control}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: 20,
              paddingTop: bar ? 8 : 20,
              gap: 16,
              flexGrow: 1,
            }}
          >
            {children}
            {footer}
          </ScrollView>
        )}
      </Animated.View>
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
  small,
  label,
  disabled,
  Icon,
}: Omit<Kids, "children"> & {
  children: string;
  on: () => void;
  // Drawn instead of the text, which is then only read aloud. For actions whose
  // picture is plain. Anything costly to get wrong keeps its words.
  Icon?: LucideIcon;
  // Drawn shorter, but still 48 points to the touch.
  small?: boolean;
  // Read aloud when the text alone is too brief.
  label?: string;
  primary?: boolean;
  grow?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  const tone = danger ? "rose" : primary ? "on" : "ink";
  return (
    <Press
      disabled={disabled}
      dim={disabled ? 0.45 : 1}
      accessibilityRole="button"
      accessibilityLabel={label ?? (Icon && children)}
      hitSlop={small ? 6 : 2}
      onPress={on}
      style={{
        flexGrow: grow ? 1 : 0,
        backgroundColor: primary ? c.accent : c.soft,
        paddingHorizontal: Icon ? 0 : small ? 14 : 18,
        paddingVertical: small ? 6 : 10,
        minHeight: small ? 36 : 44,
        minWidth: small ? 36 : 44,
        justifyContent: "center",
        alignItems: "center",
        borderRadius: 22,
      }}
    >
      {Icon ? (
        <Icon size={small ? 18 : 20} color={c[tone]} />
      ) : (
        <T bold size={small ? 14 : 15} tone={tone}>
          {children}
        </T>
      )}
    </Press>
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
  const c = useColors();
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
          <Pencil size={18} color={c.accent} />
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
          borderRadius: 22,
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
// A label above a control, with its problem or hint below.
export function Labelled({
  label,
  hint,
  error,
  children,
}: Kids & { label: string; hint?: string; error?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {!!label && (
        <T size={14} tone="muted">
          {label}
        </T>
      )}
      {children}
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
export function Field({
  label,
  hint,
  error,
  bare,
  clear,
  tall,
  ...props
}: TextInputProps & {
  label: string;
  // Offers to empty the field once something is typed.
  clear?: () => void;
  // Room for a few lines from the start. It grows with what is written.
  tall?: boolean;
  // Leaves the label to screen readers, when the placeholder already says it.
  bare?: boolean;
  hint?: string;
  error?: string;
  ref?: React.Ref<React.ComponentRef<typeof TextInput>>;
}) {
  const c = useColors();
  return (
    <Labelled label={bare ? "" : label} hint={hint} error={error}>
      <View>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.muted}
          multiline={tall}
          style={{
            backgroundColor: c.panel,
            borderRadius: 16,
            padding: 14,
            paddingRight: clear ? clearRoom : 14,
            minHeight: tall ? 120 : 50,
            textAlignVertical: tall ? "top" : "auto",
            fontFamily: "Figtree",
            color: c.ink,
            fontSize: 16,
            borderWidth: 1,
            borderColor: error ? c.rose : c.panel,
          }}
          {...props}
        />
        {clear && !!props.value && <ClearBtn color={c.muted} on={clear} />}
      </View>
    </Labelled>
  );
}
// The row of answers that closes a dialog, main one last.
export const actions = {
  flexDirection: "row",
  flexWrap: "wrap",
  justifyContent: "flex-end",
  gap: 10,
  marginTop: 4,
} as const;
// A card over a dimmed screen. Back and a tap outside both close it.
export function Dialog({ children, onClose }: Kids & { onClose: () => void }) {
  const c = useColors();
  return (
    <Modal
      transparent
      visible
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          padding: 20,
          backgroundColor: "rgba(0,0,0,0.65)",
        }}
      >
        <Pressable
          accessibilityLabel="Dismiss"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          entering={arrive.rise}
          accessibilityViewIsModal
          style={{
            backgroundColor: c.bg,
            borderRadius: 28,
            padding: 20,
            gap: 12,
          }}
        >
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}
export function failure(e: any) {
  if (e?.code !== "ERR_REQUEST_CANCELED")
    ask(
      "Something went wrong",
      e?.message?.length < 100
        ? e.message
        : "Please check your connection and try again.",
    );
}
export function confirm(
  title: string,
  fn: () => void,
  detail?: string,
  // Name the action where it is not a loss.
  verb?: string,
) {
  ask(title, detail, [
    { text: "Cancel", style: "cancel" },
    {
      text: verb ?? "Confirm",
      style: verb ? undefined : "destructive",
      onPress: fn,
    },
  ]);
}
export function useBack(callback: () => boolean) {
  // Registered once, so the screen opened last is always asked first.
  const latest = React.useRef(callback);
  latest.current = callback;
  React.useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () =>
      latest.current(),
    );
    return () => subscription.remove();
  }, []);
}
