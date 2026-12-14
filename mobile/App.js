import { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, StatusBar as RNStatusBar } from "react-native";
import { StatusBar } from "expo-status-bar";
import TodayScreen from "./screens/TodayScreen";
import { colors } from "./theme";

const TABS = [
  { key: "today", label: "Today", icon: "📅" },
  { key: "inbox", label: "Inbox", icon: "📥" },
  { key: "add", label: "Add", icon: "➕" },
];

// Temporary screen until Part 7
function ComingSoon({ title }) {
  return (
    <View style={styles.soon}>
      <Text style={styles.soonText}>{title} screen comes in Part 7</Text>
    </View>
  );
}

export default function App() {
  const [tab, setTab] = useState("today");
  const [dayOffset, setDayOffset] = useState(0);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>KGP Secretary</Text>
        <Text style={styles.headerSub}>Your AI planner</Text>
      </View>

      <View style={styles.body}>
        {tab === "today" ? <TodayScreen dayOffset={dayOffset} onChangeDay={setDayOffset} /> : null}
        {tab === "inbox" ? <ComingSoon title="Inbox" /> : null}
        {tab === "add" ? <ComingSoon title="Add" /> : null}
      </View>

      <View style={styles.tabBar}>
        {TABS.map((t) => (
          <TouchableOpacity key={t.key} style={styles.tab} onPress={() => setTab(t.key)}>
            <Text style={styles.tabIcon}>{t.icon}</Text>
            <Text style={[styles.tabLabel, tab === t.key && styles.tabLabelActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingTop: RNStatusBar.currentHeight || 24 },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  headerTitle: { fontSize: 20, fontWeight: "bold", color: colors.primary },
  headerSub: { fontSize: 12, color: colors.sub },
  body: { flex: 1 },
  soon: { flex: 1, alignItems: "center", justifyContent: "center" },
  soonText: { color: colors.sub },
  tabBar: { flexDirection: "row", backgroundColor: colors.card, paddingTop: 8, paddingBottom: 16, borderTopWidth: 1, borderTopColor: "#E5E7EB" },
  tab: { flex: 1, alignItems: "center" },
  tabIcon: { fontSize: 20 },
  tabLabel: { fontSize: 12, color: colors.sub, marginTop: 2 },
  tabLabelActive: { color: colors.primary, fontWeight: "bold" },
});
