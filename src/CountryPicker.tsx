import React, { useState } from "react";
import { Modal, View } from "react-native";
import { Check } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ask } from "./ask";
import { countryNamed, flag, searchCountries } from "./countries";
import { findCountry } from "./location";
import { Press } from "./motion";
import { Bar, Btn, Field, PageView, Row, T, useColors } from "./ui";

// Every country in one searchable list. A tap chooses one, and a tap on the
// chosen one clears it.
export function CountryPicker({
  title,
  chosen,
  pick,
  close,
}: {
  title: string;
  chosen: string;
  // Gets "" when the choice is cleared.
  pick: (name: string) => void;
  close: () => void;
}) {
  const c = useColors(),
    inset = useSafeAreaInsets();
  const [text, type] = useState(""),
    [looking, look] = useState(false);
  // What was typed before there was a list counts as the country it names.
  const current = countryNamed(chosen)?.Name;
  const found = searchCountries(text);
  // The list may be closed before the phone answers.
  const open = React.useRef(true);
  React.useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  async function locate() {
    look(true);
    const here = await findCountry();
    if (!open.current) return;
    look(false);
    if (typeof here === "object") return pick(here.name);
    ask(
      "Couldn’t find your country",
      here === "denied"
        ? "Allow location for this app in your phone’s settings, or choose from the list."
        : "Check that location is on, or choose from the list.",
    );
  }
  return (
    <Modal
      visible
      statusBarTranslucent
      navigationBarTranslucent
      animationType="slide"
      onRequestClose={close}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: c.bg,
          paddingTop: inset.top,
          paddingBottom: inset.bottom,
        }}
      >
        <PageView
          bar={
            <>
              <Bar title={title} back={close} />
              <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
                <Field
                  bare
                  label="Search countries"
                  placeholder="Search countries"
                  value={text}
                  onChangeText={type}
                  autoCorrect={false}
                  returnKeyType="search"
                  maxLength={60}
                />
              </View>
            </>
          }
          rows={found}
          row={(x) => {
            const on = x.Name === current;
            return (
              <Press
                accessibilityRole="radio"
                accessibilityLabel={x.Name}
                accessibilityState={{ checked: on }}
                onPress={() => pick(on ? "" : x.Name)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 14,
                  minHeight: 52,
                  paddingHorizontal: 16,
                  borderRadius: 18,
                  backgroundColor: on ? c.soft : c.panel,
                }}
              >
                <T size={20}>{flag(x.ID)}</T>
                <View style={{ flex: 1 }}>
                  <T bold={on}>{x.Name}</T>
                </View>
                {on && <Check size={20} color={c.accent} />}
              </Press>
            );
          }}
        >
          {!text && (
            <Row>
              <Btn small disabled={looking} on={locate}>
                {looking ? "Finding your country…" : "Use my location"}
              </Btn>
              {!!chosen && (
                <Btn small on={() => pick("")}>
                  Clear
                </Btn>
              )}
            </Row>
          )}
          {!found.length && (
            <T tone="muted">No country matches “{text.trim()}”.</T>
          )}
        </PageView>
      </View>
    </Modal>
  );
}
