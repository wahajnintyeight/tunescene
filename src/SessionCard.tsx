import { View } from "react-native";
import { Music2, type LucideIcon } from "lucide-react-native";
import { Btn, T, useColors } from "./ui";

const icon: Record<"invite" | "listen", LucideIcon> = {
  invite: Music2,
  listen: Music2,
};
// A richer card for a session or listening-room invite, in a chat bubble,
// matching Banner.tsx's flat icon-circle card so both feel like one design.
export function SessionCard({
  kind,
  title,
  subtitle,
  status,
  action,
}: {
  kind: "invite" | "listen";
  title: string;
  subtitle?: string;
  status?: string;
  action?: {
    label: string;
    Icon: LucideIcon;
    on: () => void;
    disabled?: boolean;
  };
}) {
  const c = useColors();
  const Icon = icon[kind];
  return (
    <View
      style={{
        width: 240,
        gap: 14,
        backgroundColor: c.panel,
        borderColor: c.line,
        borderWidth: 1,
        borderRadius: 22,
        padding: 14,
      }}
    >
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.soft,
          }}
        >
          <Icon size={18} color={c.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T bold>{title}</T>
          {!!subtitle && (
            <T tone="muted" size={13}>
              {subtitle}
            </T>
          )}
        </View>
      </View>
      {action ? (
        <Btn
          grow
          primary
          Icon={action.Icon}
          disabled={action.disabled}
          on={action.on}
        >
          {action.label}
        </Btn>
      ) : (
        !!status && (
          <T tone="muted" size={13}>
            {status}
          </T>
        )
      )}
    </View>
  );
}
