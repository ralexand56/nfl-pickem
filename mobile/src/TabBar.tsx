import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { AppTab } from "./bridge";
import { useColors } from "./theme";

const ICONS: Record<AppTab["key"], [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  weeks: ["calendar-outline", "calendar"],
  picks: ["checkbox-outline", "checkbox"],
  leaderboard: ["trophy-outline", "trophy"],
  squares: ["grid-outline", "grid"],
  admin: ["settings-outline", "settings"],
};

// Which tab the current page belongs to.
export function activeTab(tabs: AppTab[], url: string): AppTab["key"] | null {
  let path: string;
  try {
    path = new URL(url).pathname.replace(/\/$/, "");
  } catch {
    return null;
  }
  const find = (k: AppTab["key"]) => tabs.find((t) => t.key === k);
  const squares = find("squares");
  const admin = find("admin");
  if (admin && path.startsWith(admin.href)) return "admin";
  if (squares && path.startsWith(squares.href)) return "squares";
  if (path.endsWith("/leaderboard")) return find("leaderboard") ? "leaderboard" : null;
  const picks = find("picks");
  if (picks && path === picks.href) return "picks";
  if (path.includes("/week/")) return null; // another week's picks
  const weeks = find("weeks");
  return weeks && path.startsWith(weeks.href) ? "weeks" : null;
}

export default function TabBar({
  tabs,
  active,
  bottomInset,
  onPress,
}: {
  tabs: AppTab[];
  active: AppTab["key"] | null;
  bottomInset: number;
  onPress: (tab: AppTab) => void;
}) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: Math.max(bottomInset, 6), backgroundColor: colors.surface, borderTopColor: colors.border },
      ]}
    >
      {tabs.map((tab) => {
        const on = tab.key === active;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={tab.label}
            style={styles.tab}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onPress(tab);
            }}
          >
            <Ionicons name={ICONS[tab.key][on ? 1 : 0]} size={22} color={on ? colors.active : colors.muted} />
            <Text style={[styles.label, { color: on ? colors.active : colors.muted }]} numberOfLines={1}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
  },
  tab: { flex: 1, alignItems: "center", gap: 2, paddingVertical: 2 },
  label: { fontSize: 11, fontWeight: "500" },
});
