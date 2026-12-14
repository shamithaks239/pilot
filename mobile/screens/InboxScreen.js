import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from "react-native";
import { getInbox, syncMessages } from "../api";
import { prettyISO } from "../dates";
import { colors, sourceStyle } from "../theme";

function dots(n) {
  return "●".repeat(n) + "○".repeat(5 - n);
}

// What the AI understood from one message
function AiResult({ item }) {
  if (item.status === "extracted") {
    const c = item.commitment;
    const when =
      c.kind === "event"
        ? `${prettyISO(c.date)}, ${c.start} - ${c.end}`
        : `due ${prettyISO(c.date)} at ${c.due_time}, needs ${c.duration_min} min of work`;
    return (
      <View style={[styles.result, { backgroundColor: "#EEF2FF" }]}>
        <Text style={[styles.resultLabel, { color: colors.primary }]}>AI UNDERSTOOD</Text>
        <Text style={styles.resultTitle}>{c.title}</Text>
        <Text style={styles.resultLine}>
          {c.kind === "event" ? "Event" : "Task"} · {c.type} · {when}
        </Text>
        <Text style={styles.resultLine}>Importance {dots(c.importance)}</Text>
      </View>
    );
  }
  if (item.status === "ignored") {
    return (
      <View style={[styles.result, { backgroundColor: "#F3F4F6" }]}>
        <Text style={[styles.resultLabel, { color: colors.sub }]}>IGNORED BY AI</Text>
        <Text style={styles.resultLine}>{item.reason}</Text>
      </View>
    );
  }
  if (item.status === "error") {
    return (
      <View style={[styles.result, { backgroundColor: colors.errBg }]}>
        <Text style={[styles.resultLabel, { color: colors.errBar }]}>COULD NOT READ</Text>
        <Text style={styles.resultLine}>{item.reason}</Text>
      </View>
    );
  }
  return (
    <View style={[styles.result, { backgroundColor: "#F3F4F6" }]}>
      <Text style={styles.resultLine}>Not read yet. Tap the button above.</Text>
    </View>
  );
}

function MessageCard({ item }) {
  const m = item.message;
  const s = sourceStyle[m.source] || sourceStyle.manual;
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={[styles.badge, { backgroundColor: s.bg }]}>
          <Text style={[styles.badgeText, { color: s.fg }]}>{s.label}</Text>
        </View>
        <Text style={styles.sender}>{m.sender}</Text>
      </View>
      <Text style={styles.message}>{m.text}</Text>
      <AiResult item={item} />
    </View>
  );
}

export default function InboxScreen() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await getInbox());
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function runSync() {
    setSyncing(true);
    setError("");
    try {
      setData(await syncMessages());
    } catch (e) {
      setError(e.message);
    }
    setSyncing(false);
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Text style={styles.heading}>Inbox</Text>
      <Text style={styles.sub}>Messages from your apps, and what the AI understood from each one.</Text>

      {data ? (
        <View style={styles.summaryRow}>
          <Text style={styles.summaryChip}>{data.summary.messages} messages</Text>
          <Text style={styles.summaryChip}>{data.summary.extracted} understood</Text>
          <Text style={styles.summaryChip}>{data.summary.ignored} ignored</Text>
          {data.summary.errors > 0 ? (
            <Text style={[styles.summaryChip, { color: colors.errBar }]}>{data.summary.errors} failed</Text>
          ) : null}
        </View>
      ) : null}

      <TouchableOpacity style={[styles.button, syncing && { opacity: 0.6 }]} onPress={runSync} disabled={syncing}>
        {syncing ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>{data && data.synced ? "Read messages again" : "Read my messages with AI"}</Text>
        )}
      </TouchableOpacity>
      {syncing ? <Text style={styles.hint}>The AI is reading each message. The first time can take about a minute.</Text> : null}

      {error ? (
        <View style={[styles.errorBox]}>
          <Text style={styles.errorTitle}>Something went wrong</Text>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {loading && !data ? <ActivityIndicator style={{ marginTop: 30 }} color={colors.primary} size="large" /> : null}

      {data ? data.items.map((item) => <MessageCard key={`${item.message.source}-${item.message.id}`} item={item} />) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 40 },
  heading: { fontSize: 24, fontWeight: "bold", color: colors.text },
  sub: { fontSize: 13, color: colors.sub, marginBottom: 12 },

  summaryRow: { flexDirection: "row", flexWrap: "wrap", marginBottom: 6 },
  summaryChip: { backgroundColor: colors.card, fontSize: 12, color: colors.text, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, marginRight: 8, marginBottom: 8, overflow: "hidden" },

  button: { backgroundColor: colors.primary, borderRadius: 10, paddingVertical: 12, alignItems: "center", marginVertical: 8 },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 15 },
  hint: { fontSize: 12, color: colors.sub, marginBottom: 8 },

  errorBox: { backgroundColor: colors.errBg, borderLeftWidth: 5, borderLeftColor: colors.errBar, borderRadius: 10, padding: 12, marginVertical: 8 },
  errorTitle: { fontWeight: "bold", color: colors.text },
  errorText: { color: colors.sub, fontSize: 13, marginTop: 2 },

  card: { backgroundColor: colors.card, borderRadius: 12, padding: 12, marginTop: 10 },
  cardTop: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, marginRight: 8 },
  badgeText: { fontSize: 10, fontWeight: "bold" },
  sender: { fontSize: 13, color: colors.sub, flex: 1 },
  message: { fontSize: 14, color: colors.text, lineHeight: 20 },

  result: { borderRadius: 8, padding: 10, marginTop: 10 },
  resultLabel: { fontSize: 10, fontWeight: "bold", marginBottom: 3 },
  resultTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  resultLine: { fontSize: 12, color: colors.sub, marginTop: 2 },
});
