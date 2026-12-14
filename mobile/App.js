import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar as RNStatusBar,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import TodayScreen from "./screens/TodayScreen";
import InboxScreen from "./screens/InboxScreen";
import AddScreen from "./screens/AddScreen";
import { getHealth, getBaseUrl, setBaseUrl } from "./api";
import { colors } from "./theme";

const TABS = [
  { key: "today", label: "Today", icon: "📅" },
  { key: "inbox", label: "Inbox", icon: "📥" },
  { key: "add", label: "Add", icon: "➕" },
];

export default function App() {
  const [tab, setTab] = useState("today");
  const [dayOffset, setDayOffset] = useState(0);
  const [online, setOnline] = useState(null); // null = still checking
  const [showServer, setShowServer] = useState(false);
  const [serverText, setServerText] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  async function ping() {
    try {
      await getHealth();
      setOnline(true);
    } catch (e) {
      setOnline(false);
    }
  }

  // Check the server now, and again every 15 seconds
  useEffect(() => {
    ping();
    const id = setInterval(ping, 15000);
    return () => clearInterval(id);
  }, []);

  function togglePanel() {
    setServerText(getBaseUrl());
    setShowServer(!showServer);
  }

  function saveServer() {
    setBaseUrl(serverText);
    setShowServer(false);
    setOnline(null);
    ping();
    setReloadKey((k) => k + 1); // remounts the screens so they reload from the new address
  }

  // Used by the Add screen: jump to the day that changed
  function showPlanFor(offset) {
    setDayOffset(offset);
    setTab("today");
  }

  const pillColor = online === null ? colors.sub : online ? "#16A34A" : colors.errBar;
  const pillText = online === null ? "Checking" : online ? "Connected" : "Offline";

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Pilot</Text>
          <Text style={styles.headerSub}>Your AI planner</Text>
        </View>
        <TouchableOpacity style={styles.pill} onPress={togglePanel}>
          <Text style={[styles.pillText, { color: pillColor }]}>● {pillText}</Text>
        </TouchableOpacity>
      </View>

      {showServer ? (
        <View style={styles.serverBox}>
          <Text style={styles.serverLabel}>Server address (your laptop's IPv4 address)</Text>
          <TextInput
            style={styles.serverInput}
            value={serverText}
            onChangeText={setServerText}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          <TouchableOpacity style={styles.serverBtn} onPress={saveServer}>
            <Text style={styles.serverBtnText}>Save and reconnect</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View key={reloadKey} style={styles.body}>
        {tab === "today" ? <TodayScreen dayOffset={dayOffset} onChangeDay={setDayOffset} /> : null}
        {tab === "inbox" ? <InboxScreen /> : null}
        {tab === "add" ? <AddScreen onViewPlan={showPlanFor} /> : null}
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
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  headerTitle: { fontSize: 20, fontWeight: "bold", color: colors.primary },
  headerSub: { fontSize: 12, color: colors.sub },
  pill: { backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  pillText: { fontSize: 12, fontWeight: "600" },

  serverBox: { backgroundColor: colors.card, marginHorizontal: 16, marginTop: 6, borderRadius: 12, padding: 12 },
  serverLabel: { fontSize: 12, color: colors.sub, marginBottom: 6 },
  serverInput: { borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 10, fontSize: 15, color: colors.text },
  serverBtn: { backgroundColor: colors.primary, borderRadius: 8, paddingVertical: 10, alignItems: "center", marginTop: 8 },
  serverBtnText: { color: "#fff", fontWeight: "600" },

  body: { flex: 1 },
  tabBar: { flexDirection: "row", backgroundColor: colors.card, paddingTop: 8, paddingBottom: 16, borderTopWidth: 1, borderTopColor: "#E5E7EB" },
  tab: { flex: 1, alignItems: "center" },
  tabIcon: { fontSize: 20 },
  tabLabel: { fontSize: 12, color: colors.sub, marginTop: 2 },
  tabLabelActive: { color: colors.primary, fontWeight: "bold" },
});
